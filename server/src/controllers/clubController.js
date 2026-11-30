import { Club } from '../models/Club.js';
import { ClubMembership } from '../models/ClubMembership.js';
import { User } from '../models/User.js';
import { Event } from '../models/Event.js';
import { ROLES } from '../config/constants.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

const generateSlug = (name) => {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
};

/**
 * Public listing of clubs with optional type/department filters
 */
export const getClubs = catchAsync(async (req, res) => {
  const { type, department, search, includeInactive } = req.query;

  const query = {};
  if (!includeInactive || req.user?.role !== ROLES.ADMIN) {
    query.status = 'ACTIVE';
  }

  if (type) query.organizationType = type;
  if (department) query.department = department;
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } }
    ];
  }

  const clubs = await Club.find(query)
    .populate('heads', 'fullName email department phoneNumber')
    .sort({ organizationType: 1, name: 1 });

  res.status(200).json({
    success: true,
    count: clubs.length,
    data: clubs
  });
});

/**
 * Get single club by ID or slug
 */
export const getClubByIdOrSlug = catchAsync(async (req, res, next) => {
  const { idOrSlug } = req.params;
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(idOrSlug);

  const club = await Club.findOne(isObjectId ? { _id: idOrSlug } : { slug: idOrSlug.toLowerCase() })
    .populate('heads', 'fullName email department phoneNumber')
    .populate('createdBy', 'fullName email');

  if (!club) {
    return next(new AppError('Club or organizing society not found.', 404));
  }

  // Get active members count and upcoming events count
  const [memberCount, upcomingEventCount] = await Promise.all([
    ClubMembership.countDocuments({ clubId: club._id, status: 'ACTIVE' }),
    Event.countDocuments({
      clubRef: club._id,
      status: 'APPROVED',
      startDate: { $gte: new Date() }
    })
  ]);

  res.status(200).json({
    success: true,
    data: {
      ...club.toObject(),
      stats: {
        memberCount,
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

  const club = await Club.create({
    name: name.trim(),
    slug,
    description: description.trim(),
    organizationType: organizationType || 'CLUB',
    scope: scope || 'CAMPUS',
    department: department ? department.trim() : undefined,
    logoUrl,
    logoPublicId,
    facultyCoordinator: facultyCoordinator || {},
    validUntil: validUntil ? new Date(validUntil) : undefined,
    createdBy: req.user._id,
    status: 'ACTIVE'
  });

  res.status(201).json({
    success: true,
    message: `${club.organizationType === 'TEMPORARY_TEAM' ? 'Temporary Team' : 'Club'} created successfully.`,
    data: club
  });
});

/**
 * Admin / Club Head: Update club details
 */
export const updateClub = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const club = await Club.findById(id);

  if (!club) {
    return next(new AppError('Club not found.', 404));
  }

  // Scoped authorization: Admin or appointed Club Head of this club
  const isHead = club.heads.some((h) => h.toString() === req.user._id.toString());
  if (req.user.role !== ROLES.ADMIN && !isHead) {
    return next(new AppError('You do not have permission to manage this club.', 403));
  }

  const { description, logoUrl, logoPublicId, facultyCoordinator, department, scope, validUntil } = req.body;

  if (description) club.description = description.trim();
  if (logoUrl !== undefined) club.logoUrl = logoUrl;
  if (logoPublicId !== undefined) club.logoPublicId = logoPublicId;
  if (facultyCoordinator) club.facultyCoordinator = facultyCoordinator;

  // Only Admin can change scope, department or validity
  if (req.user.role === ROLES.ADMIN) {
    if (department !== undefined) club.department = department;
    if (scope !== undefined) club.scope = scope;
    if (validUntil !== undefined) club.validUntil = validUntil ? new Date(validUntil) : null;
  }

  await club.save();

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

  res.status(200).json({
    success: true,
    message: `Club marked as ${club.status}.`,
    data: club
  });
});

/**
 * Admin: Appoint a verified student as Club Head (EN-F002)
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

  // Add to heads array if not already present
  if (!club.heads.some((h) => h.toString() === userToAppoint._id.toString())) {
    club.heads.push(userToAppoint._id);
    await club.save();
  }

  // Upsert ClubMembership with role CLUB_HEAD
  await ClubMembership.findOneAndUpdate(
    { clubId: club._id, userId: userToAppoint._id },
    {
      role: 'CLUB_HEAD',
      designation: 'Club Head',
      status: 'ACTIVE',
      assignedBy: req.user._id
    },
    { upsert: true, new: true }
  );

  // If user is a Student, upgrade their global role to Organizer so standard organizer routes work
  if (userToAppoint.role === ROLES.STUDENT) {
    userToAppoint.role = ROLES.ORGANIZER;
    await userToAppoint.save({ validateModifiedOnly: true });
  }

  res.status(200).json({
    success: true,
    message: `${userToAppoint.fullName} appointed as Club Head for ${club.name}.`,
    data: club
  });
});

/**
 * Admin: Revoke Club Head privileges (EN-F002)
 */
export const revokeClubHead = catchAsync(async (req, res, next) => {
  const { id, userId } = req.params;

  const club = await Club.findById(id);
  if (!club) {
    return next(new AppError('Club not found.', 404));
  }

  club.heads = club.heads.filter((h) => h.toString() !== userId);
  await club.save();

  // Mark membership inactive
  await ClubMembership.findOneAndUpdate(
    { clubId: club._id, userId },
    { status: 'INACTIVE', role: 'ORGANIZER' }
  );

  // Check if user has other active club head or organizer memberships
  const otherActiveMemberships = await ClubMembership.countDocuments({
    userId,
    status: 'ACTIVE',
    role: { $in: ['CLUB_HEAD', 'ORGANIZER'] }
  });

  const user = await User.findById(userId);
  if (user && user.role !== ROLES.ADMIN && otherActiveMemberships === 0) {
    user.role = ROLES.STUDENT;
    await user.save({ validateModifiedOnly: true });
  }

  res.status(200).json({
    success: true,
    message: 'Club Head privileges revoked successfully.',
    data: club
  });
});

/**
 * Get clubs associated with the authenticated user (Head, Organizer, or Volunteer)
 */
export const getMyClubs = catchAsync(async (req, res) => {
  const memberships = await ClubMembership.find({
    userId: req.user._id,
    status: 'ACTIVE'
  }).populate('clubId');

  // Also include clubs where user is directly in the heads array
  const headedClubs = await Club.find({ heads: req.user._id, status: 'ACTIVE' });

  const clubMap = new Map();
  memberships.forEach((m) => {
    if (m.clubId) {
      clubMap.set(m.clubId._id.toString(), {
        club: m.clubId,
        role: m.role,
        designation: m.designation
      });
    }
  });

  headedClubs.forEach((c) => {
    if (!clubMap.has(c._id.toString())) {
      clubMap.set(c._id.toString(), {
        club: c,
        role: 'CLUB_HEAD',
        designation: 'Club Head'
      });
    }
  });

  res.status(200).json({
    success: true,
    data: Array.from(clubMap.values())
  });
});

/**
 * Get active members and organizing team for a club
 */
export const getClubMembers = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const members = await ClubMembership.find({ clubId: id, status: 'ACTIVE' })
    .populate('userId', 'fullName email department universityRollNo phoneNumber')
    .sort({ role: 1, createdAt: 1 });

  res.status(200).json({
    success: true,
    count: members.length,
    data: members
  });
});
