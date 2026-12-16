import mongoose from 'mongoose';
import { Event } from '../models/Event.js';
import { Venue } from '../models/Venue.js';
import { User } from '../models/User.js';
import { ClubMembership } from '../models/ClubMembership.js';
import { Registration } from '../models/Registration.js';
import { ApprovalLog } from '../models/ApprovalLog.js';
import { Notification } from '../models/Notification.js';
import { AuditLog, recordAuditLog } from '../models/AuditLog.js';
import { EmailDeliveryLog } from '../models/EmailDeliveryLog.js';
import { EVENT_STATUS, ROLES } from '../config/constants.js';
import { escapeRegex } from '../utils/regex.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';
import { revokeAllUserSessions } from '../services/authService.js';
import { sendAccountSuspensionEmail, sendAccountReactivationEmail } from '../services/emailService.js';
import { getOrCreateCampusConfig } from '../models/CampusConfig.js';

/**
 * List proposals for admin review with automated conflict detection
 */
export const getProposals = catchAsync(async (req, res) => {
  const { status = EVENT_STATUS.PENDING_APPROVAL, page = 1, limit = 10 } = req.query;

  const query = {};
  if (status && status !== 'ALL') {
    query.status = status;
  }

  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10)));
  const skip = (pageNum - 1) * limitNum;

  const [proposals, total] = await Promise.all([
    Event.find(query)
      .populate('venueRef', 'name block capacity amenities isAvailable bookingVersion')
      .populate('organizerRef', 'fullName email department phoneNumber')
      .populate('clubRef', 'name slug logoUrl organizationType')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    Event.countDocuments(query)
  ]);

  // Check for conflicts on pending proposals
  const proposalsWithConflicts = await Promise.all(
    proposals.map(async (p) => {
      const doc = p.toObject();
      if (p.status === EVENT_STATUS.PENDING_APPROVAL && p.venueRef) {
        const conflict = await Event.findOne({
          _id: { $ne: p._id },
          venueRef: p.venueRef._id,
          status: { $in: [EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING] },
          startDate: { $lt: p.endDate },
          endDate: { $gt: p.startDate }
        }).select('title startDate endDate');

        doc.hasConflict = !!conflict;
        doc.conflictingEvent = conflict || null;
      } else {
        doc.hasConflict = false;
        doc.conflictingEvent = null;
      }
      return doc;
    })
  );

  res.status(200).json({
    success: true,
    data: proposalsWithConflicts,
    pagination: {
      currentPage: pageNum,
      totalPages: Math.ceil(total / limitNum) || 1,
      totalItems: total,
      hasMore: skip + proposals.length < total
    }
  });
});

/**
 * Concurrency-Safe Proposal Approval / Rejection with Venue OCC
 */
export const reviewProposal = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { action, remarks } = req.body;

  if (!action || !['APPROVED', 'REJECTED'].includes(action)) {
    return next(new AppError('Action must be either APPROVED or REJECTED.', 400));
  }

  if (action === 'REJECTED' && (!remarks || !remarks.trim())) {
    return next(new AppError('Mandatory remarks are required when rejecting a proposal.', 400));
  }

  const session = await mongoose.startSession();
  let updatedEvent;

  try {
    await session.withTransaction(async () => {
      const event = await Event.findById(id).session(session);
      if (!event) throw new AppError('Event proposal not found.', 404);

      if (event.status !== EVENT_STATUS.PENDING_APPROVAL) {
        throw new AppError(`Cannot review proposal with current status "${event.status}".`, 400);
      }

      if (action === 'REJECTED') {
        event.status = EVENT_STATUS.REJECTED;
        event.rejectionRemarks = remarks.trim();
        await event.save({ session });

        await ApprovalLog.create(
          [
            {
              eventId: event._id,
              adminId: req.user._id,
              action: 'REJECTED',
              remarks: remarks.trim()
            }
          ],
          { session }
        );

        updatedEvent = event;
      } else {
        // APPROVAL FLOW: Verify Venue and Check Overlap
        const venue = await Venue.findById(event.venueRef).session(session);
        if (!venue || !venue.isAvailable) {
          throw new AppError('Selected venue is currently decommissioned or unavailable.', 400);
        }

        if (event.maxCapacity > venue.capacity) {
          throw new AppError(
            `Event capacity (${event.maxCapacity}) exceeds ${venue.name} maximum seating capacity (${venue.capacity}).`,
            400
          );
        }

        // Interval Overlap Condition: existingStart < requestedEnd AND existingEnd > requestedStart
        const conflictingBooking = await Event.findOne({
          _id: { $ne: event._id },
          venueRef: event.venueRef,
          status: { $in: [EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING] },
          startDate: { $lt: event.endDate },
          endDate: { $gt: event.startDate }
        }).session(session);

        if (conflictingBooking) {
          throw new AppError(
            `Venue collision: "${conflictingBooking.title}" is already approved for ${venue.name} during this time slot.`,
            409
          );
        }

        // Optimistic Concurrency Control (OCC) on Venue.bookingVersion
        const updatedVenue = await Venue.findOneAndUpdate(
          { _id: venue._id, bookingVersion: venue.bookingVersion },
          { $inc: { bookingVersion: 1 } },
          { session, returnDocument: 'after' }
        );

        if (!updatedVenue) {
          throw new AppError('Venue was concurrently updated or approved by another administrator. Please retry.', 409);
        }

        event.status = EVENT_STATUS.APPROVED;
        event.rejectionRemarks = undefined;
        await event.save({ session });

        await ApprovalLog.create(
          [
            {
              eventId: event._id,
              adminId: req.user._id,
              action: 'APPROVED',
              remarks: remarks ? remarks.trim() : 'Proposal approved.'
            }
          ],
          { session }
        );

        updatedEvent = event;
      }
    });
  } finally {
    await session.endSession();
  }

  // Idempotent side-effect: Notify organizer outside the transaction
  await Notification.create({
    recipientId: updatedEvent.organizerRef,
    title: `Proposal ${action}: ${updatedEvent.title}`,
    message: action === 'APPROVED'
      ? `Congratulations! Your event proposal "${updatedEvent.title}" has been approved and published.`
      : `Your proposal "${updatedEvent.title}" was rejected. Reason: ${remarks}`,
    type: action === 'APPROVED' ? 'APPROVAL' : 'REJECTION',
    redirectUrl: `/organizer/events/${updatedEvent._id}/edit`
  });

  res.status(200).json({
    success: true,
    message: `Event proposal successfully ${action}.`,
    data: updatedEvent
  });
});

/**
 * List users with search and role filters
 */
export const getUsers = catchAsync(async (req, res) => {
  const { search, role, effectiveRole, department, incompleteAcademic, page = 1, limit = 15 } = req.query;

  const query = {};
  if (role && role !== 'ALL') {
    query.role = role;
  }
  if (department && department !== 'ALL') {
    query.department = department;
  }
  if (incompleteAcademic === 'true') {
    query.role = { $ne: ROLES.ADMIN };
    query.$and = [
      ...(query.$and || []),
      {
        $or: [
          { course: { $exists: false } },
          { course: null },
          { course: '' },
          { department: { $exists: false } },
          { department: null },
          { department: '' },
          { year: { $exists: false } },
          { year: null },
          { section: { $exists: false } },
          { section: null },
          { section: '' },
          { universityRollNo: { $exists: false } },
          { universityRollNo: null },
          { universityRollNo: '' }
        ]
      }
    ];
  }
  if (search && String(search).trim()) {
    const safeSearch = escapeRegex(String(search).trim().slice(0, 100));
    query.$or = [
      { fullName: { $regex: safeSearch, $options: 'i' } },
      { email: { $regex: safeSearch, $options: 'i' } },
      { universityRollNo: { $regex: safeSearch, $options: 'i' } }
    ];
  }

  const now = new Date();
  if (effectiveRole && effectiveRole !== 'ALL') {
    if (['CLUB_HEAD', 'ORGANIZER', 'TEMP_ORGANIZER', 'VOLUNTEER'].includes(effectiveRole)) {
      const matchingMemberships = await ClubMembership.find({
        role: effectiveRole,
        status: 'ACTIVE',
        $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: now } }]
      }).distinct('userId');
      query._id = { $in: matchingMemberships };
    } else {
      query.role = effectiveRole;
    }
  }

  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10)));
  const skip = (pageNum - 1) * limitNum;

  const [users, total] = await Promise.all([
    User.find(query)
      .select('-refreshTokenHash -passwordResetToken -emailVerificationToken')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    User.countDocuments(query)
  ]);

  const userIds = users.map((u) => u._id);
  const memberships = userIds.length
    ? await ClubMembership.find({
        userId: { $in: userIds },
        status: 'ACTIVE',
        $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: now } }]
      })
        .populate('clubId', 'name slug organizationType status validUntil logoUrl')
        .lean()
    : [];

  const membershipByUser = new Map();
  for (const m of memberships) {
    if (!m.clubId || m.clubId.status !== 'ACTIVE') continue;
    if (m.clubId.validUntil && new Date(m.clubId.validUntil) <= now) continue;
    const key = String(m.userId);
    if (!membershipByUser.has(key)) membershipByUser.set(key, []);
    membershipByUser.get(key).push({
      clubId: m.clubId._id,
      clubName: m.clubId.name,
      organizationType: m.clubId.organizationType,
      logoUrl: m.clubId.logoUrl || '',
      role: m.role,
      designation: m.designation || '',
      expiresAt: m.expiresAt || null
    });
  }

  const enrichedUsers = users.map((u) => {
    const userMemberships = membershipByUser.get(String(u._id)) || [];
    const effectiveRoles = Array.from(new Set([u.role, ...userMemberships.map((m) => m.role)]));
    return {
      ...u,
      clubMemberships: userMemberships,
      effectiveRoles
    };
  });

  res.status(200).json({
    success: true,
    data: enrichedUsers,
    pagination: {
      currentPage: pageNum,
      totalPages: Math.ceil(total / limitNum) || 1,
      totalItems: total
    }
  });
});

/**
 * Update user role (Promote to Organizer or demote to Student)
 */
export const updateUserRole = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { role } = req.body;

  if (!role || ![ROLES.STUDENT, ROLES.ORGANIZER].includes(role)) {
    return next(new AppError('Role must be either Student or Organizer. Admins cannot be created via this endpoint.', 400));
  }

  const targetUser = await User.findById(id);
  if (!targetUser) {
    return next(new AppError('User not found.', 404));
  }

  // Prevent modifying an Admin or demoting the last admin
  if (targetUser.role === ROLES.ADMIN) {
    return next(new AppError('Administrative roles cannot be modified via role management.', 403));
  }

  if (role === ROLES.ORGANIZER && !targetUser.isEmailVerified) {
    return next(new AppError('Cannot promote user to Organizer until their college email is verified.', 400));
  }

  targetUser.role = role;
  await targetUser.save();

  res.status(200).json({
    success: true,
    message: `User ${targetUser.fullName} has been granted the "${role}" role.`,
    data: {
      userId: targetUser._id,
      fullName: targetUser.fullName,
      role: targetUser.role
    }
  });
});

export const updateUserAcademicProfile = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { course, department, year, section, universityRollNo, reason } = req.body;

  if (!reason || String(reason).trim().length < 3) {
    return next(new AppError('An administrative reason (min 3 characters) is required for academic record changes.', 400));
  }

  const user = await User.findById(id).select('-password');
  if (!user) {
    return next(new AppError('User not found.', 404));
  }

  if (user.role === ROLES.ADMIN) {
    return next(new AppError('Administrator accounts do not have student academic profiles.', 400));
  }

  const campusConfig = await getOrCreateCampusConfig();
  const nextCourse = course !== undefined ? String(course).trim() : user.course || '';
  const nextDept = department !== undefined ? String(department).trim() : user.department || '';
  const nextYear = year !== undefined && year !== '' ? Number(year) : user.year;
  const nextSection = section !== undefined ? String(section).trim().toUpperCase() : user.section || '';
  const nextRoll =
    universityRollNo !== undefined && String(universityRollNo).trim()
      ? String(universityRollNo).trim().toUpperCase()
      : user.universityRollNo || '';

  if (nextCourse && Array.isArray(campusConfig.courses) && campusConfig.courses.length > 0 && !campusConfig.courses.includes(nextCourse)) {
    return next(new AppError(`Invalid Program/Course "${nextCourse}".`, 400));
  }

  const courseRule =
    nextCourse && Array.isArray(campusConfig.academicStructure)
      ? campusConfig.academicStructure.find((r) => r.course === nextCourse)
      : null;

  const validDepts = courseRule?.departments?.length ? courseRule.departments : campusConfig.departments;
  const validYears = courseRule?.academicYears?.length ? courseRule.academicYears : campusConfig.academicYears;
  const validSections = courseRule?.sections?.length ? courseRule.sections : campusConfig.sections;

  if (nextDept && !validDepts.includes(nextDept)) {
    return next(new AppError(`Department "${nextDept}" is invalid for the selected program.`, 400));
  }
  if (nextYear && !validYears.includes(Number(nextYear))) {
    return next(new AppError(`Academic Year "${nextYear}" is invalid for the selected program.`, 400));
  }
  if (nextSection && !validSections.includes(nextSection)) {
    return next(new AppError(`Section "${nextSection}" is invalid for the selected program.`, 400));
  }
  if (nextRoll && !/^[A-Z0-9]{6,20}$/.test(nextRoll)) {
    return next(new AppError('University roll number must be 6-20 alphanumeric characters.', 400));
  }
  if (nextRoll && nextRoll !== user.universityRollNo) {
    const dup = await User.findOne({ universityRollNo: nextRoll, _id: { $ne: user._id } });
    if (dup) {
      return next(new AppError('This university roll number is already assigned to another user.', 409));
    }
  }

  const before = {
    course: user.course || '',
    department: user.department || '',
    year: user.year || null,
    section: user.section || '',
    universityRollNo: user.universityRollNo || ''
  };

  const changedFields = [];
  if (nextCourse !== before.course) { user.course = nextCourse; changedFields.push('course'); }
  if (nextDept !== before.department) { user.department = nextDept; changedFields.push('department'); }
  if (Number(nextYear || 0) !== Number(before.year || 0)) { user.year = nextYear; changedFields.push('year'); }
  if (nextSection !== before.section) { user.section = nextSection; changedFields.push('section'); }
  if (nextRoll !== before.universityRollNo) { user.universityRollNo = nextRoll; changedFields.push('universityRollNo'); }

  if (changedFields.length === 0) {
    return next(new AppError('No academic identity changes detected.', 400));
  }

  await user.save({ validateModifiedOnly: true });

  await recordAuditLog({
    actorId: req.user._id,
    targetUserId: user._id,
    category: 'ACCOUNT',
    action: 'ACADEMIC_PROFILE_UPDATED',
    scope: `USER:${user._id}`,
    metadata: {
      reason: String(reason).trim(),
      changedFields,
      before,
      after: {
        course: user.course || '',
        department: user.department || '',
        year: user.year || null,
        section: user.section || '',
        universityRollNo: user.universityRollNo || ''
      }
    }
  });

  res.status(200).json({
    success: true,
    message: `Academic identity updated for ${user.fullName}.`,
    data: user
  });
});

/**
 * Tracked email dispatch with bounded retry and persistent delivery log (GC-017)
 */
const dispatchTrackedAccountEmail = async ({ emailType, targetUser, sendFn }) => {
  const dedupeBucket = Math.floor(Date.now() / 5000);
  const dedupeKey = `${emailType}:${targetUser._id}:${dedupeBucket}`;

  let logDoc;
  try {
    logDoc = await EmailDeliveryLog.create({
      recipientEmail: targetUser.email,
      recipientUserId: targetUser._id,
      emailType,
      dedupeKey,
      status: 'PENDING',
      attempts: 0
    });
  } catch (err) {
    // Duplicate within 5-second dedupe window -> skip duplicate dispatch
    if (err.code === 11000) {
      return { status: 'SKIPPED_DUPLICATE' };
    }
    logDoc = null;
  }

  const maxAttempts = 2;
  let lastErrMsg = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await sendFn();
      if (logDoc) {
        logDoc.status = 'SENT';
        logDoc.attempts = attempt;
        logDoc.lastAttemptAt = new Date();
        logDoc.deliveredAt = new Date();
        logDoc.messageId = result?.messageId || undefined;
        await logDoc.save();
      }
      return { status: 'SENT', attempts: attempt };
    } catch (err) {
      lastErrMsg = err?.message || 'Email delivery failed';
      if (logDoc) {
        logDoc.attempts = attempt;
        logDoc.lastAttemptAt = new Date();
        logDoc.errorMessage = lastErrMsg;
        if (attempt === maxAttempts) {
          logDoc.status = 'FAILED';
        }
        await logDoc.save();
      }
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    }
  }

  return { status: 'FAILED', error: lastErrMsg };
};

/**
 * Suspend or reactivate user accounts with atomic last-admin protection, session revocation,
 * audit logging, and tracked email delivery (GC-017, EN-F012)
 */
export const toggleUserStatus = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { isActive, reason } = req.body;

  if (typeof isActive !== 'boolean') {
    return next(new AppError('isActive boolean status is required.', 400));
  }

  if (!isActive && (!reason || !String(reason).trim())) {
    return next(new AppError('A reason must be provided when suspending a user account.', 400));
  }

  const session = await mongoose.startSession();
  let targetUser;
  let wasSuspended = false;

  try {
    await session.withTransaction(async () => {
      targetUser = await User.findById(id).session(session);
      if (!targetUser) {
        throw new AppError('User not found.', 404);
      }

      if (targetUser.role === ROLES.ADMIN && !isActive) {
        const otherActiveAdmins = await User.countDocuments({
          role: ROLES.ADMIN,
          isActive: true,
          _id: { $ne: targetUser._id }
        }).session(session);
        if (otherActiveAdmins < 1) {
          throw new AppError('Cannot suspend the last active administrator account.', 400);
        }
      }

      wasSuspended = !targetUser.isActive;
      targetUser.isActive = isActive;

      if (!isActive) {
        targetUser.suspensionReason = String(reason).trim();
        targetUser.suspendedAt = new Date();
        targetUser.reactivatedAt = null;
      } else {
        targetUser.reactivatedAt = new Date();
        targetUser.suspensionReason = null;
        targetUser.suspendedAt = null;
      }

      await targetUser.save({ session, validateModifiedOnly: true });
    });
  } finally {
    await session.endSession();
  }

  let emailDelivery = { status: 'NOT_APPLICABLE' };

  if (!isActive) {
    await revokeAllUserSessions(targetUser._id);
    await recordAuditLog({
      actorId: req.user._id,
      targetUserId: targetUser._id,
      category: 'ACCOUNT',
      action: 'ACCOUNT_SUSPENDED',
      scope: 'CAMPUS',
      metadata: { reason: String(reason).trim(), email: targetUser.email }
    });

    const campusConfig = await getOrCreateCampusConfig();
    emailDelivery = await dispatchTrackedAccountEmail({
      emailType: 'ACCOUNT_SUSPENDED',
      targetUser,
      sendFn: () =>
        sendAccountSuspensionEmail({
          email: targetUser.email,
          fullName: targetUser.fullName,
          reason: String(reason).trim(),
          campusName: campusConfig.campusName,
          supportEmail: campusConfig.contactInfo?.supportEmail
        })
    });
  } else if (wasSuspended) {
    await recordAuditLog({
      actorId: req.user._id,
      targetUserId: targetUser._id,
      category: 'ACCOUNT',
      action: 'ACCOUNT_REACTIVATED',
      scope: 'CAMPUS',
      metadata: { email: targetUser.email }
    });

    const campusConfig = await getOrCreateCampusConfig();
    emailDelivery = await dispatchTrackedAccountEmail({
      emailType: 'ACCOUNT_REACTIVATED',
      targetUser,
      sendFn: () =>
        sendAccountReactivationEmail({
          email: targetUser.email,
          fullName: targetUser.fullName,
          campusName: campusConfig.campusName,
          supportEmail: campusConfig.contactInfo?.supportEmail
        })
    });
  }

  res.status(200).json({
    success: true,
    message: `User account has been ${isActive ? 'reactivated' : 'suspended'}.`,
    data: {
      userId: targetUser._id,
      isActive: targetUser.isActive,
      suspensionReason: targetUser.suspensionReason || undefined,
      emailDeliveryStatus: emailDelivery.status
    }
  });
});

/**
 * Institutional Analytics KPIs (GC-015, EN-009)
 */
export const getAnalyticsOverview = catchAsync(async (req, res) => {
  const now = new Date();
  const [
    totalUsers,
    totalEvents,
    activeEvents,
    completedEventsList,
    pendingProposals,
    eligibleRegistrations,
    totalCancelled,
    totalAttended,
    uniqueRegisteredStudents,
    categoryDistribution,
    departmentTurnout
  ] = await Promise.all([
    User.countDocuments({ role: ROLES.STUDENT }),
    Event.countDocuments(),
    Event.countDocuments({ status: { $in: [EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING] } }),
    Event.find({
      $or: [
        { status: EVENT_STATUS.COMPLETED },
        { status: { $in: [EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING] }, endDate: { $lte: now } }
      ]
    }).select('_id'),
    Event.countDocuments({ status: EVENT_STATUS.PENDING_APPROVAL }),
    Registration.countDocuments({ status: { $in: ['REGISTERED', 'ATTENDED'] } }),
    Registration.countDocuments({ status: 'CANCELLED' }),
    Registration.countDocuments({ status: 'ATTENDED' }),
    Registration.distinct('studentId', { status: { $in: ['REGISTERED', 'ATTENDED'] } }),
    Event.aggregate([
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $project: { category: '$_id', count: 1, _id: 0 } },
      { $sort: { count: -1 } }
    ]),
    Registration.aggregate([
      { $match: { status: 'ATTENDED' } },
      {
        $lookup: {
          from: 'users',
          localField: 'studentId',
          foreignField: '_id',
          as: 'student'
        }
      },
      { $unwind: '$student' },
      {
        $group: {
          _id: '$student.department',
          attendedCount: { $sum: 1 }
        }
      },
      { $project: { department: '$_id', attendedCount: 1, _id: 0 } },
      { $sort: { attendedCount: -1 } }
    ])
  ]);

  const completedEventIds = completedEventsList.map((e) => e._id);
  let completedEligible = 0;
  let completedAttended = 0;
  if (completedEventIds.length > 0) {
    [completedEligible, completedAttended] = await Promise.all([
      Registration.countDocuments({
        eventId: { $in: completedEventIds },
        status: { $in: ['REGISTERED', 'ATTENDED'] }
      }),
      Registration.countDocuments({
        eventId: { $in: completedEventIds },
        status: 'ATTENDED'
      })
    ]);
  }

  const completedAttendanceRate =
    completedEligible > 0 ? Number(((completedAttended / completedEligible) * 100).toFixed(1)) : 0;
  const averageAttendanceRate =
    eligibleRegistrations > 0 ? Number(((totalAttended / eligibleRegistrations) * 100).toFixed(1)) : 0;

  res.status(200).json({
    success: true,
    data: {
      totalUsers,
      uniqueParticipants: uniqueRegisteredStudents.length,
      totalEvents,
      activeEvents,
      completedEvents: completedEventIds.length,
      pendingProposals,
      totalRegistrations: eligibleRegistrations,
      eligibleRegistrations,
      totalCancelled,
      totalAttended,
      averageAttendanceRate: completedEventIds.length > 0 ? completedAttendanceRate : averageAttendanceRate,
      overallCheckInProgress: averageAttendanceRate,
      completedAttendanceRate,
      categoryDistribution,
      departmentTurnout
    }
  });
});

/**
 * Audit Logs (Proposal Approvals + Team/Invitation/Account/Config Audit History + Email Delivery Logs)
 */
export const getAuditLogs = catchAsync(async (req, res) => {
  const { page = 1, limit = 20, category } = req.query;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 20));
  const skip = (pageNum - 1) * limitNum;

  const auditQuery = {};
  if (category && category !== 'ALL') {
    auditQuery.category = category;
  }

  const [logs, total, teamAuditLogs, emailDeliveryLogs] = await Promise.all([
    ApprovalLog.find()
      .populate('eventId', 'title category status')
      .populate('adminId', 'fullName email')
      .sort({ reviewedAt: -1 })
      .skip(skip)
      .limit(limitNum),
    ApprovalLog.countDocuments(),
    AuditLog.find(auditQuery)
      .populate('actorId', 'fullName email role')
      .populate('targetUserId', 'fullName email')
      .populate('targetClubId', 'name organizationType')
      .populate('targetEventId', 'title')
      .sort({ createdAt: -1 })
      .limit(50),
    EmailDeliveryLog.find()
      .populate('recipientUserId', 'fullName email')
      .sort({ createdAt: -1 })
      .limit(30)
  ]);

  res.status(200).json({
    success: true,
    data: logs,
    teamAuditLogs,
    emailDeliveryLogs,
    pagination: {
      currentPage: pageNum,
      totalPages: Math.ceil(total / limitNum) || 1,
      totalItems: total
    }
  });
});

/**
 * QA-033: List approved events with pending amendments for Admin review
 */
export const getPendingAmendments = catchAsync(async (req, res) => {
  const [events, venues] = await Promise.all([
    Event.find({ 'pendingAmendment.status': 'PENDING' })
      .populate('venueRef', 'name block capacity')
      .populate('clubRef', 'name logoUrl organizationType')
      .populate('organizerRef', 'fullName email department')
      .populate('pendingAmendment.submittedBy', 'fullName email')
      .sort({ 'pendingAmendment.submittedAt': -1 })
      .lean(),
    Venue.find({}).select('name block').lean()
  ]);

  const venueMap = new Map(venues.map((v) => [String(v._id), `${v.name}${v.block ? ` (${v.block})` : ''}`]));
  const enriched = events.map((evt) => {
    const proposedVenueId = evt.pendingAmendment?.data?.venueRef;
    return {
      ...evt,
      pendingAmendment: {
        ...evt.pendingAmendment,
        proposedVenueName: proposedVenueId ? (venueMap.get(String(proposedVenueId)) || String(proposedVenueId)) : undefined
      }
    };
  });

  res.status(200).json({
    success: true,
    data: enriched
  });
});

/**
 * QA-033: Approve or reject a pending event amendment with transactional venue OCC & capacity revalidation
 */
export const reviewAmendment = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { decision, remarks } = req.body;

  if (!['APPROVE', 'REJECT'].includes(decision)) {
    return next(new AppError('Invalid amendment decision. Must be APPROVE or REJECT.', 400));
  }

  if (decision === 'REJECT' && (!remarks || String(remarks).trim().length < 3)) {
    return next(new AppError('Rejection remarks are required when rejecting an amendment.', 400));
  }

  const session = await mongoose.startSession();
  let updatedEvent;

  try {
    await session.withTransaction(async () => {
      const event = await Event.findById(id).session(session);
      if (!event) throw new AppError('Event not found.', 404);
      if (event.pendingAmendment?.status !== 'PENDING' || !event.pendingAmendment?.data) {
        throw new AppError('No pending amendment found for this event.', 400);
      }

      const proposed = event.pendingAmendment.data;

      if (decision === 'REJECT') {
        event.pendingAmendment.status = 'REJECTED';
        event.pendingAmendment.adminRemarks = String(remarks).trim();
        const pendingEntry = [...(event.amendmentHistory || [])].reverse().find((h) => h.status === 'PENDING');
        if (pendingEntry) {
          pendingEntry.status = 'REJECTED';
          pendingEntry.reviewedBy = req.user._id;
          pendingEntry.reviewedAt = new Date();
          pendingEntry.adminRemarks = String(remarks).trim();
        } else {
          event.amendmentHistory = event.amendmentHistory || [];
          event.amendmentHistory.push({
            proposedChanges: proposed,
            status: 'REJECTED',
            submittedBy: event.pendingAmendment.submittedBy,
            submittedAt: event.pendingAmendment.submittedAt,
            reviewedBy: req.user._id,
            reviewedAt: new Date(),
            adminRemarks: String(remarks).trim()
          });
        }
        await event.save({ session });

        await ApprovalLog.create(
          [
            {
              eventId: event._id,
              adminId: req.user._id,
              action: 'REJECTED',
              remarks: `[Amendment Rejected] ${String(remarks).trim()}`
            }
          ],
          { session }
        );

        await Notification.create(
          [
            {
              recipientId: event.pendingAmendment.submittedBy || event.organizerRef,
              title: `Amendment Rejected: ${event.title}`,
              message: `Your proposed amendment for "${event.title}" was rejected: ${String(remarks).trim()}`,
              type: 'REJECTION',
              relatedEventId: event._id
            }
          ],
          { session }
        );

        updatedEvent = event;
        return;
      }

      // APPROVE path: revalidate venue, capacity, and schedule inside transaction
      const targetVenueId = proposed.venueRef || event.venueRef;
      const venue = await Venue.findById(targetVenueId).session(session);
      if (!venue || !venue.isAvailable) {
        throw new AppError('Target venue is unavailable or not found.', 400);
      }

      const nextStart = new Date(proposed.startDate || event.startDate);
      const nextEnd = new Date(proposed.endDate || event.endDate);
      const nextDeadline = new Date(proposed.registrationDeadline || event.registrationDeadline);
      const nextCap = Number(proposed.maxCapacity !== undefined ? proposed.maxCapacity : event.maxCapacity);

      if (nextCap > venue.capacity) {
        throw new AppError(`Amended capacity (${nextCap}) exceeds venue capacity (${venue.capacity}).`, 400);
      }
      if (nextCap < event.registeredCount) {
        throw new AppError(
          `Amended capacity (${nextCap}) cannot be lower than current registrations (${event.registeredCount}).`,
          400
        );
      }
      if (nextStart >= nextEnd) {
        throw new AppError('Event end date must be after start date.', 400);
      }
      if (nextDeadline >= nextStart) {
        throw new AppError('Registration deadline must be prior to event start date.', 400);
      }

      const conflict = await Event.findOne({
        _id: { $ne: event._id },
        venueRef: venue._id,
        status: { $in: [EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING] },
        startDate: { $lt: nextEnd },
        endDate: { $gt: nextStart }
      }).session(session);

      if (conflict) {
        throw new AppError(
          `Venue booking conflict detected with "${conflict.title}".`,
          409
        );
      }

      await Venue.findOneAndUpdate(
        { _id: venue._id, bookingVersion: venue.bookingVersion },
        { $inc: { bookingVersion: 1 } },
        { session }
      );

      for (const [k, v] of Object.entries(proposed)) {
        event[k] = v;
      }
      const pendingEntry = [...(event.amendmentHistory || [])].reverse().find((h) => h.status === 'PENDING');
      if (pendingEntry) {
        pendingEntry.status = 'APPROVED';
        pendingEntry.reviewedBy = req.user._id;
        pendingEntry.reviewedAt = new Date();
        pendingEntry.adminRemarks = remarks ? String(remarks).trim() : '';
      } else {
        event.amendmentHistory = event.amendmentHistory || [];
        event.amendmentHistory.push({
          proposedChanges: proposed,
          status: 'APPROVED',
          submittedBy: event.pendingAmendment.submittedBy,
          submittedAt: event.pendingAmendment.submittedAt,
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
          adminRemarks: remarks ? String(remarks).trim() : ''
        });
      }
      event.pendingAmendment = {
        status: 'NONE',
        data: null,
        submittedBy: undefined,
        submittedAt: undefined,
        adminRemarks: ''
      };

      await event.save({ session });

      await ApprovalLog.create(
        [
          {
            eventId: event._id,
            adminId: req.user._id,
            action: 'APPROVED',
            remarks: remarks ? `[Amendment Approved] ${String(remarks).trim()}` : '[Amendment Approved]'
          }
        ],
        { session }
      );

      const registrations = await Registration.find({
        eventId: event._id,
        status: 'REGISTERED'
      })
        .select('studentId')
        .session(session);

      if (registrations.length > 0) {
        await Notification.insertMany(
          registrations.map((r) => ({
            recipientId: r.studentId,
            title: `Event Schedule/Details Updated: ${event.title}`,
            message: `Important update for "${event.title}": event details have been updated and approved by administration. Please check the event page.`,
            type: 'ANNOUNCEMENT',
            relatedEventId: event._id,
            redirectUrl: `/events/${event._id}`
          })),
          { session }
        );
      }

      updatedEvent = event;
    });
  } finally {
    await session.endSession();
  }

  await recordAuditLog({
    actorId: req.user._id,
    targetEventId: updatedEvent._id,
    category: 'EVENT',
    action: decision === 'APPROVE' ? 'AMENDMENT_APPROVED' : 'AMENDMENT_REJECTED',
    scope: `EVENT:${updatedEvent._id}`,
    metadata: { remarks: remarks || '' }
  });

  res.status(200).json({
    success: true,
    message:
      decision === 'APPROVE'
        ? 'Event amendment approved and registered participants notified.'
        : 'Event amendment rejected.',
    data: updatedEvent
  });
});
