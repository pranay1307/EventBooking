import { Club } from '../models/Club.js';
import { ClubMembership } from '../models/ClubMembership.js';
import { User } from '../models/User.js';
import { Event } from '../models/Event.js';
import { Notification } from '../models/Notification.js';
import { recordAuditLog } from '../models/AuditLog.js';
import { EmailDeliveryLog } from '../models/EmailDeliveryLog.js';
import { dispatchClubHeadAppointmentEmail } from '../services/emailService.js';
import {
  isClubActiveAndUnexpired,
  isMembershipActiveAndUnexpired,
  authorizeClubManagement,
  validateScopedRoleRequirements,
  getEffectivePermissions
} from '../services/authorizationService.js';
import { verifyAndAttachMediaAssets, safeCleanupReplacedMedia } from './mediaController.js';
import { ROLES, EVENT_STATUS } from '../config/constants.js';
import { escapeRegex } from '../utils/regex.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

const generateSlug = (name) => {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
};

/**
 * Public listing of clubs with optional type/department filters (GC-004: public metadata only)
 */
export const getClubs = catchAsync(async (req, res) => {
  const { type, department, search, includeInactive } = req.query;

  const query = {};
  if (!includeInactive || req.user?.role !== ROLES.ADMIN) {
    query.status = 'ACTIVE';
  }

  if (type) query.organizationType = type;
  if (department) query.department = department;
  if (search && String(search).trim()) {
    const safeSearch = escapeRegex(String(search).trim().slice(0, 100));
    query.$or = [
      { name: { $regex: safeSearch, $options: 'i' } },
      { description: { $regex: safeSearch, $options: 'i' } }
    ];
  }

  const headSelect = req.user?.role === ROLES.ADMIN ? 'fullName email department phoneNumber' : 'fullName department';

  const clubs = await Club.find(query)
    .populate('heads', headSelect)
    .sort({ organizationType: 1, name: 1 });

  res.status(200).json({
    success: true,
    count: clubs.length,
    data: clubs
  });
});

/**
 * Get single club public details by ID or slug (GC-004: no private member rosters leaked)
 */
export const getClubByIdOrSlug = catchAsync(async (req, res, next) => {
  const { idOrSlug } = req.params;
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(idOrSlug);

  const club = await Club.findOne(isObjectId ? { _id: idOrSlug } : { slug: idOrSlug.toLowerCase() })
    .populate('heads', 'fullName department');

  if (!club) {
    return next(new AppError('Club or organizing society not found.', 404));
  }

  const [upcomingEvents, upcomingEventCount] = await Promise.all([
    Event.find({
      clubRef: club._id,
      status: { $in: [EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING] },
      endDate: { $gte: new Date() }
    })
      .select('title slug category startDate endDate posterUrl bannerUrl venueRef')
      .populate('venueRef', 'name block')
      .sort({ startDate: 1 })
      .limit(6),
    Event.countDocuments({
      clubRef: club._id,
      status: { $in: [EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING] },
      endDate: { $gte: new Date() }
    })
  ]);

  res.status(200).json({
    success: true,
    data: {
      _id: club._id,
      name: club.name,
      slug: club.slug,
      description: club.description,
      organizationType: club.organizationType,
      scope: club.scope,
      department: club.department,
      logoUrl: club.logoUrl,
      facultyCoordinator: club.facultyCoordinator?.name
        ? { name: club.facultyCoordinator.name }
        : undefined,
      heads: club.heads,
      status: club.status,
      validUntil: club.validUntil,
      upcomingEvents,
      stats: {
        upcomingEventCount
      }
    }
  });
});

/**
 * Admin: Create a new Club, Society, or Temporary Team (EN-F001, EN-F010)
 */
export const createClub = catchAsync(async (req, res, next) => {
  const {
    name,
    description,
    organizationType,
    scope,
    department,
    logoUrl,
    logoPublicId,
    facultyCoordinator,
    validUntil
  } = req.body;

  if (!name || !description) {
    return next(new AppError('Club name and description are required.', 400));
  }

  const slug = generateSlug(name);
  const existing = await Club.findOne({ $or: [{ name: name.trim() }, { slug }] });
  if (existing) {
    return next(new AppError('A club or society with this name or slug already exists.', 409));
  }

  if (logoPublicId) {
    await verifyAndAttachMediaAssets({
      user: req.user,
      entries: [{ publicId: logoPublicId, assetType: 'club-logo' }],
      resourceType: 'UNATTACHED'
    });
  }

  const resolvedOrgType = organizationType || 'CLUB';
  const allowedTypes = ['CLUB', 'SOCIETY', 'DEPARTMENT_CELL', 'TEMPORARY_TEAM'];
  if (!allowedTypes.includes(resolvedOrgType)) {
    return next(new AppError('Invalid organizationType. Must be CLUB, SOCIETY, DEPARTMENT_CELL, or TEMPORARY_TEAM.', 400));
  }

  let parsedValidUntil;
  if (validUntil) {
    parsedValidUntil = new Date(validUntil);
    if (Number.isNaN(parsedValidUntil.getTime())) {
      return next(new AppError('Invalid temporary team validity date.', 400));
    }
  }
  if (resolvedOrgType === 'TEMPORARY_TEAM' && (!parsedValidUntil || parsedValidUntil <= new Date())) {
    return next(new AppError('TEMPORARY_TEAM requires a valid future validUntil date.', 400));
  }

  const club = await Club.create({
    name: name.trim(),
    slug,
    description: description.trim(),
    organizationType: resolvedOrgType,
    scope: scope || 'CAMPUS',
    department: department ? department.trim() : undefined,
    logoUrl: logoUrl ? String(logoUrl).trim() : '',
    logoPublicId: logoPublicId ? String(logoPublicId).trim() : undefined,
    facultyCoordinator: facultyCoordinator || {},
    validUntil: parsedValidUntil,
    createdBy: req.user._id,
    status: 'ACTIVE'
  });

  if (logoPublicId) {
    await verifyAndAttachMediaAssets({
      user: req.user,
      entries: [{ publicId: logoPublicId, assetType: 'club-logo' }],
      resourceType: 'CLUB',
      resourceId: club._id,
      clubRef: club._id
    });
  }

  await recordAuditLog({
    actorId: req.user._id,
    targetClubId: club._id,
    category: 'CLUB',
    action: club.organizationType === 'TEMPORARY_TEAM' ? 'TEMP_TEAM_CREATED' : 'CLUB_CREATED',
    scope: `CLUB:${club._id}`,
    metadata: { name: club.name, organizationType: club.organizationType, validUntil: club.validUntil || null }
  });

  res.status(201).json({
    success: true,
    message: `${club.organizationType === 'TEMPORARY_TEAM' ? 'Temporary Team' : 'Club'} created successfully.`,
    data: club
  });
});

/**
 * Admin / Scoped Club Head: Update club details (GC-001, GC-010, GC-011)
 */
export const updateClub = catchAsync(async (req, res, next) => {
  const club = req.club || (await authorizeClubManagement(req.user, req.params.id));

  const {
    name,
    description,
    logoUrl,
    logoPublicId,
    facultyCoordinator,
    organizationType,
    department,
    scope,
    validUntil
  } = req.body;

  const oldPublicIds = [];
  if (logoPublicId !== undefined || logoUrl !== undefined) {
    const incomingUrl = logoUrl !== undefined ? String(logoUrl || '').trim() : club.logoUrl;
    const incomingPublicId =
      logoPublicId !== undefined
        ? (logoPublicId ? String(logoPublicId).trim() : '')
        : (!incomingUrl ? '' : club.logoPublicId || '');

    if (club.logoPublicId && club.logoPublicId !== incomingPublicId) {
      oldPublicIds.push(club.logoPublicId);
    }

    if (incomingPublicId) {
      await verifyAndAttachMediaAssets({
        user: req.user,
        entries: [{ publicId: incomingPublicId, assetType: 'club-logo' }],
        resourceType: 'CLUB',
        resourceId: club._id,
        clubRef: club._id
      });
    }

    club.logoUrl = incomingUrl || '';
    club.logoPublicId = incomingPublicId || undefined;
  }

  if (description !== undefined && String(description).trim()) {
    club.description = String(description).trim();
  }
  if (facultyCoordinator) club.facultyCoordinator = facultyCoordinator;

  // Only Admin can rename club or change scope, department or validity
  if (req.user.role === ROLES.ADMIN) {
    if (name !== undefined && String(name).trim() && String(name).trim() !== club.name) {
      const cleanName = String(name).trim();
      const newSlug = generateSlug(cleanName);
      const conflict = await Club.findOne({ _id: { $ne: club._id }, $or: [{ name: cleanName }, { slug: newSlug }] });
      if (conflict) {
        return next(new AppError('Another organization already uses this name or slug.', 409));
      }
      club.name = cleanName;
      club.slug = newSlug;
    }
    if (organizationType !== undefined) {
      const allowedTypes = ['CLUB', 'SOCIETY', 'DEPARTMENT_CELL', 'TEMPORARY_TEAM'];
      if (!allowedTypes.includes(organizationType)) {
        return next(new AppError('Invalid organizationType. Must be CLUB, SOCIETY, DEPARTMENT_CELL, or TEMPORARY_TEAM.', 400));
      }
      if (organizationType === 'TEMPORARY_TEAM') {
        const nextValidUntil = validUntil !== undefined ? (validUntil ? new Date(validUntil) : null) : club.validUntil;
        if (!nextValidUntil || Number.isNaN(nextValidUntil.getTime()) || nextValidUntil <= new Date()) {
          return next(new AppError('TEMPORARY_TEAM requires a valid future validUntil date.', 400));
        }
      }
      club.organizationType = organizationType;
    }
    if (department !== undefined) club.department = department;
    if (scope !== undefined) club.scope = scope;
    if (validUntil !== undefined) club.validUntil = validUntil ? new Date(validUntil) : null;
  }

  await club.save();

  if (oldPublicIds.length > 0) {
    await safeCleanupReplacedMedia(oldPublicIds);
  }

  await recordAuditLog({
    actorId: req.user._id,
    targetClubId: club._id,
    category: 'CLUB',
    action: 'CLUB_UPDATED',
    scope: `CLUB:${club._id}`,
    metadata: { name: club.name }
  });

  res.status(200).json({
    success: true,
    message: 'Club details updated successfully.',
    data: club
  });
});

/**
 * Admin: Toggle active status (deactivation rather than destructive deletion)
 */
export const toggleClubStatus = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const club = await Club.findById(id);

  if (!club) {
    return next(new AppError('Club not found.', 404));
  }

  club.status = club.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
  await club.save();

  await recordAuditLog({
    actorId: req.user._id,
    targetClubId: club._id,
    category: 'CLUB',
    action: club.status === 'ACTIVE' ? 'CLUB_ACTIVATED' : 'CLUB_DEACTIVATED',
    scope: `CLUB:${club._id}`,
    metadata: { name: club.name, status: club.status }
  });

  res.status(200).json({
    success: true,
    message: `Club marked as ${club.status}.`,
    data: club
  });
});

/**
 * Admin: Appoint a verified user as Club Head without overwriting their institutional role (GC-006, EN-F002)
 */
export const appointClubHead = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { email, userId } = req.body;

  const club = await Club.findById(id);
  if (!club) {
    return next(new AppError('Club not found.', 404));
  }

  const query = userId ? { _id: userId } : { email: email?.trim().toLowerCase() };
  const userToAppoint = await User.findOne(query);

  if (!userToAppoint) {
    return next(new AppError('Target student account was not found.', 404));
  }

  if (!userToAppoint.isEmailVerified) {
    return next(new AppError('Only verified student accounts can be appointed as Club Heads.', 400));
  }

  if (!userToAppoint.isActive) {
    return next(new AppError('Suspended accounts cannot be appointed as Club Heads.', 400));
  }

  if (!club.heads.some((h) => h.toString() === userToAppoint._id.toString())) {
    club.heads.push(userToAppoint._id);
    await club.save();
  }

  await ClubMembership.findOneAndUpdate(
    { clubId: club._id, userId: userToAppoint._id },
    {
      $set: {
        role: 'CLUB_HEAD',
        designation: 'Club Head',
        status: 'ACTIVE',
        assignedBy: req.user._id,
        expiresAt: club.organizationType === 'TEMPORARY_TEAM' ? club.validUntil : undefined
      },
      $unset: { revokedAt: '', revokedBy: '' }
    },
    { upsert: true, returnDocument: 'after' }
  );

  await Notification.create({
    recipientId: userToAppoint._id,
    title: `Appointed as Club Head: ${club.name}`,
    message: `Campus administration appointed you as Club Head for ${club.name}. You can now manage team members and club events.`,
    type: 'ANNOUNCEMENT',
    redirectUrl: '/club-head/dashboard'
  });

  await recordAuditLog({
    actorId: req.user._id,
    targetUserId: userToAppoint._id,
    targetClubId: club._id,
    category: 'MEMBERSHIP',
    action: 'CLUB_HEAD_APPOINTED',
    scope: `CLUB:${club._id}`,
    metadata: { clubName: club.name, appointeeEmail: userToAppoint.email }
  });

  // QA-019: Tracked Club Head appointment email notification
  try {
    await dispatchClubHeadAppointmentEmail({
      email: userToAppoint.email,
      fullName: userToAppoint.fullName,
      clubName: club.name,
      appointerName: req.user.fullName
    });
    await EmailDeliveryLog.create({
      recipientEmail: userToAppoint.email,
      recipientUserId: userToAppoint._id,
      emailType: 'CLUB_HEAD_APPOINTMENT',
      status: 'SENT',
      attempts: 1,
      lastAttemptAt: new Date(),
      deliveredAt: new Date()
    });
  } catch (mailErr) {
    await EmailDeliveryLog.create({
      recipientEmail: userToAppoint.email,
      recipientUserId: userToAppoint._id,
      emailType: 'CLUB_HEAD_APPOINTMENT',
      status: 'FAILED',
      attempts: 1,
      lastAttemptAt: new Date(),
      errorMessage: mailErr?.message || 'Email delivery failed'
    });
  }

  const populated = await Club.findById(club._id).populate('heads', 'fullName email department');

  res.status(200).json({
    success: true,
    message: `${userToAppoint.fullName} appointed as Club Head for ${club.name}.`,
    data: populated
  });
});

/**
 * Admin: Revoke Club Head privileges immediately without altering Student role (GC-006, EN-F002)
 */
export const revokeClubHead = catchAsync(async (req, res, next) => {
  const { id, userId } = req.params;

  const club = await Club.findById(id);
  if (!club) {
    return next(new AppError('Club not found.', 404));
  }

  club.heads = club.heads.filter((h) => h.toString() !== userId);
  await club.save();

  await ClubMembership.findOneAndUpdate(
    { clubId: club._id, userId },
    {
      $set: {
        status: 'INACTIVE',
        revokedAt: new Date(),
        revokedBy: req.user._id
      }
    }
  );

  await Notification.create({
    recipientId: userId,
    title: `Leadership Update: ${club.name}`,
    message: `Your Club Head privileges for ${club.name} have been revoked by campus administration.`,
    type: 'ANNOUNCEMENT',
    redirectUrl: '/student/dashboard'
  });

  await recordAuditLog({
    actorId: req.user._id,
    targetUserId: userId,
    targetClubId: club._id,
    category: 'MEMBERSHIP',
    action: 'CLUB_HEAD_REVOKED',
    scope: `CLUB:${club._id}`,
    metadata: { clubName: club.name }
  });

  const populated = await Club.findById(club._id).populate('heads', 'fullName email department');

  res.status(200).json({
    success: true,
    message: 'Club Head privileges revoked successfully.',
    data: populated
  });
});

/**
 * Get active unexpired clubs associated with the authenticated user (Head, Organizer, or Volunteer)
 */
export const getMyClubs = catchAsync(async (req, res) => {
  const now = new Date();
  const memberships = await ClubMembership.find({
    userId: req.user._id,
    status: 'ACTIVE'
  }).populate('clubId');

  const headedClubs = await Club.find({ heads: req.user._id, status: 'ACTIVE' });

  const clubMap = new Map();
  memberships.forEach((m) => {
    if (m.clubId && isClubActiveAndUnexpired(m.clubId, now) && isMembershipActiveAndUnexpired(m, now)) {
      clubMap.set(m.clubId._id.toString(), {
        club: m.clubId,
        role: m.role,
        designation: m.designation,
        permissions: m.permissions,
        assignedEvents: m.assignedEvents || [],
        expiresAt: m.expiresAt || null
      });
    }
  });

  headedClubs.forEach((c) => {
    if (isClubActiveAndUnexpired(c, now) && !clubMap.has(c._id.toString())) {
      clubMap.set(c._id.toString(), {
        club: c,
        role: 'CLUB_HEAD',
        designation: 'Club Head',
        assignedEvents: [],
        expiresAt: c.validUntil || null
      });
    }
  });

  res.status(200).json({
    success: true,
    data: Array.from(clubMap.values())
  });
});

/**
 * Protected paginated club members listing (GC-004):
 * Requires authentication + Admin or active authorized Club Head / Organizer of this club.
 */
export const getClubMembers = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { search = '', status = 'ACTIVE', page = 1, limit = 20 } = req.query;

  const club = await Club.findById(id);
  if (!club) {
    return next(new AppError('Club not found.', 404));
  }

  const now = new Date();
  const isAdmin = req.user.role === ROLES.ADMIN;
  const isHead = club.heads.some((h) => h.toString() === req.user._id.toString());

  let isAuthorizedOrganizer = false;
  if (!isAdmin && !isHead) {
    const callerMembership = await ClubMembership.findOne({ clubId: club._id, userId: req.user._id });
    if (
      callerMembership &&
      isClubActiveAndUnexpired(club, now) &&
      isMembershipActiveAndUnexpired(callerMembership, now) &&
      ['CLUB_HEAD', 'ORGANIZER'].includes(callerMembership.role)
    ) {
      isAuthorizedOrganizer = true;
    }
  }

  if (!isAdmin && !isHead && !isAuthorizedOrganizer) {
    return next(new AppError('Forbidden: You are not authorized to view private membership rosters for this club.', 403));
  }

  const query = { clubId: club._id };
  if (status && status !== 'ALL') {
    query.status = status;
  }

  if (search && String(search).trim()) {
    const safeSearch = escapeRegex(String(search).trim().slice(0, 100));
    const matchingUsers = await User.find({
      $or: [
        { fullName: { $regex: safeSearch, $options: 'i' } },
        { email: { $regex: safeSearch, $options: 'i' } },
        { universityRollNo: { $regex: safeSearch, $options: 'i' } }
      ]
    }).select('_id');

    query.$or = [
      { userId: { $in: matchingUsers.map((u) => u._id) } },
      { designation: { $regex: safeSearch, $options: 'i' } }
    ];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
  const skip = (pageNum - 1) * limitNum;

  // Return strictly minimal fields — never passwordHash, OTP digests, sessions, or phone numbers
  const userFieldSelect = isAdmin || isHead
    ? 'fullName email department universityRollNo year section'
    : 'fullName department';

  const [members, total] = await Promise.all([
    ClubMembership.find(query)
      .populate('userId', userFieldSelect)
      .populate('assignedEvents', 'title startDate status')
      .sort({ role: 1, createdAt: 1 })
      .skip(skip)
      .limit(limitNum),
    ClubMembership.countDocuments(query)
  ]);

  res.status(200).json({
    success: true,
    count: members.length,
    data: members,
    pagination: {
      currentPage: pageNum,
      totalPages: Math.ceil(total / limitNum) || 1,
      totalItems: total
    }
  });
});

/**
 * Club Head / Admin: Update member role, designation, event scope, or expiry (GC-003, GC-011, GC-012)
 */
export const updateClubMember = catchAsync(async (req, res, next) => {
  const club = req.club || (await authorizeClubManagement(req.user, req.params.id));
  const { userId } = req.params;
  const { role, designation, expiresAt, assignedEvents, permissions } = req.body;

  const membership = await ClubMembership.findOne({ clubId: club._id, userId });
  if (!membership) {
    return next(new AppError('Club membership record not found.', 404));
  }

  if (membership.role === 'CLUB_HEAD' && req.user.role !== ROLES.ADMIN) {
    return next(new AppError('Only campus administrators can alter a Club Head record.', 403));
  }

  const nextRole = role !== undefined ? role : membership.role;
  if (role !== undefined && !['ORGANIZER', 'TEMP_ORGANIZER', 'VOLUNTEER'].includes(role)) {
    return next(new AppError('Invalid member role. Must be ORGANIZER, TEMP_ORGANIZER, or VOLUNTEER.', 400));
  }

  const nextExpiry =
    expiresAt !== undefined
      ? (expiresAt === null || expiresAt === '' ? undefined : expiresAt)
      : membership.expiresAt;

  const nextAssignedEvents = Array.isArray(assignedEvents) ? assignedEvents : membership.assignedEvents;

  const { validatedEventIds, parsedExpiry } = await validateScopedRoleRequirements({
    role: nextRole,
    clubId: club._id,
    assignedEvents: nextAssignedEvents,
    membershipExpiresAt: nextExpiry
  });

  membership.role = nextRole;
  membership.expiresAt = parsedExpiry;
  membership.assignedEvents = validatedEventIds;

  if (designation !== undefined) {
    membership.designation = String(designation).trim();
  }

  if (Array.isArray(permissions)) {
    membership.permissions = Array.from(getEffectivePermissions(nextRole, permissions));
  }

  await membership.save();

  await recordAuditLog({
    actorId: req.user._id,
    targetUserId: userId,
    targetClubId: club._id,
    category: 'MEMBERSHIP',
    action: 'MEMBERSHIP_UPDATED',
    scope: `CLUB:${club._id}`,
    metadata: {
      role: membership.role,
      designation: membership.designation,
      assignedEventsCount: membership.assignedEvents?.length || 0,
      expiresAt: membership.expiresAt || null
    }
  });

  res.status(200).json({
    success: true,
    message: 'Club member assignment updated successfully.',
    data: membership
  });
});

/**
 * Club Head / Admin: Revoke a club member's organizing/volunteer permissions immediately (GC-011)
 */
export const revokeClubMember = catchAsync(async (req, res, next) => {
  const club = req.club || (await authorizeClubManagement(req.user, req.params.id));
  const { userId } = req.params;

  const membership = await ClubMembership.findOne({ clubId: club._id, userId });
  if (!membership) {
    return next(new AppError('Club membership not found.', 404));
  }

  if (membership.role === 'CLUB_HEAD' && req.user.role !== ROLES.ADMIN) {
    return next(new AppError('Only campus administrators can revoke an appointed Club Head.', 403));
  }

  membership.status = 'INACTIVE';
  membership.revokedAt = new Date();
  membership.revokedBy = req.user._id;
  await membership.save();

  await Notification.create({
    recipientId: userId,
    title: `Team Membership Ended: ${club.name}`,
    message: `Your organizing/volunteer access for ${club.name} has been revoked.`,
    type: 'ANNOUNCEMENT',
    redirectUrl: '/student/dashboard'
  });

  await recordAuditLog({
    actorId: req.user._id,
    targetUserId: userId,
    targetClubId: club._id,
    category: 'MEMBERSHIP',
    action: 'MEMBERSHIP_REVOKED',
    scope: `CLUB:${club._id}`,
    metadata: { clubName: club.name, previousRole: membership.role }
  });

  res.status(200).json({
    success: true,
    message: 'Member permissions revoked immediately.'
  });
});

/**
 * Get all events for a specific club (including pending/draft/rejected) for Club Head & team view (GC-011)
 */
export const getClubEvents = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const club = await Club.findById(id);
  if (!club) {
    return next(new AppError('Club not found.', 404));
  }

  const isAdmin = req.user.role === ROLES.ADMIN;
  const isHead = club.heads.some((h) => h.toString() === req.user._id.toString());
  const membership = await ClubMembership.findOne({ clubId: club._id, userId: req.user._id, status: 'ACTIVE' });
  const activeMembership = isMembershipActiveAndUnexpired(membership);

  if (!isAdmin && !isHead && !activeMembership) {
    return next(new AppError('Forbidden: You are not an active member of this club.', 403));
  }

  const eventQuery = { clubRef: club._id };
  if (!isAdmin && !isHead && membership) {
    if (membership.role === 'VOLUNTEER') {
      if (Array.isArray(membership.assignedEvents) && membership.assignedEvents.length > 0) {
        eventQuery._id = { $in: membership.assignedEvents };
      } else {
        eventQuery.status = { $in: [EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING, EVENT_STATUS.COMPLETED] };
      }
    } else if (Array.isArray(membership.assignedEvents) && membership.assignedEvents.length > 0) {
      eventQuery._id = { $in: membership.assignedEvents };
    }
  }

  const events = await Event.find(eventQuery)
    .populate('venueRef', 'name block capacity')
    .populate('organizerRef', 'fullName email department')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: events.length,
    data: events
  });
});
