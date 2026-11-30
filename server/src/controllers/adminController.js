import mongoose from 'mongoose';
import { Event } from '../models/Event.js';
import { Venue } from '../models/Venue.js';
import { User } from '../models/User.js';
import { Registration } from '../models/Registration.js';
import { ApprovalLog } from '../models/ApprovalLog.js';
import { Notification } from '../models/Notification.js';
import { EVENT_STATUS, ROLES } from '../config/constants.js';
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
          { session, new: true }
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
  const { search, role, department, page = 1, limit = 15 } = req.query;

  const query = {};
  if (role && role !== 'ALL') {
    query.role = role;
  }
  if (department && department !== 'ALL') {
    query.department = department;
  }
  if (search) {
    query.$or = [
      { fullName: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { universityRollNo: { $regex: search, $options: 'i' } }
    ];
  }

  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10)));
  const skip = (pageNum - 1) * limitNum;

  const [users, total] = await Promise.all([
    User.find(query)
      .select('-refreshTokenHash -passwordResetToken -emailVerificationToken')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    User.countDocuments(query)
  ]);

  res.status(200).json({
    success: true,
    data: users,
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

/**
 * Suspend or reactivate user accounts with session revocation
 */
export const toggleUserStatus = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { isActive, reason } = req.body;

  if (typeof isActive !== 'boolean') {
    return next(new AppError('isActive boolean status is required.', 400));
  }

  // Mandatory reason when suspending
  if (!isActive && (!reason || !String(reason).trim())) {
    return next(new AppError('A reason must be provided when suspending a user account.', 400));
  }

  const targetUser = await User.findById(id);
  if (!targetUser) {
    return next(new AppError('User not found.', 404));
  }

  // Prevent suspending an Admin if they are the last active admin
  if (targetUser.role === ROLES.ADMIN && !isActive) {
    const activeAdminsCount = await User.countDocuments({ role: ROLES.ADMIN, isActive: true });
    if (activeAdminsCount <= 1) {
      return next(new AppError('Cannot suspend the last active administrator account.', 400));
    }
  }

  const wasSuspended = !targetUser.isActive;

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
  await targetUser.save();

  if (!isActive) {
    // Revoke all active sessions immediately
    await revokeAllUserSessions(targetUser._id);

    // Send suspension notification email
    try {
      const campusConfig = await getOrCreateCampusConfig();
      await sendAccountSuspensionEmail({
        email: targetUser.email,
        fullName: targetUser.fullName,
        reason: String(reason).trim(),
        campusName: campusConfig.campusName,
        supportEmail: campusConfig.contactInfo?.supportEmail
      });
    } catch (emailErr) {
      console.error('[AdminController] Suspension email failed (non-fatal):', emailErr.message);
    }
  } else if (wasSuspended) {
    // Was suspended; now reactivated — send reactivation email
    try {
      const campusConfig = await getOrCreateCampusConfig();
      await sendAccountReactivationEmail({
        email: targetUser.email,
        fullName: targetUser.fullName,
        campusName: campusConfig.campusName,
        supportEmail: campusConfig.contactInfo?.supportEmail
      });
    } catch (emailErr) {
      console.error('[AdminController] Reactivation email failed (non-fatal):', emailErr.message);
    }
  }

  res.status(200).json({
    success: true,
    message: `User account has been ${isActive ? 'reactivated' : 'suspended'}.`,
    data: {
      userId: targetUser._id,
      isActive: targetUser.isActive,
      suspensionReason: targetUser.suspensionReason || undefined
    }
  });
});

/**
 * Institutional Analytics KPIs
 */
export const getAnalyticsOverview = catchAsync(async (req, res) => {
  const [
    totalUsers,
    totalEvents,
    activeEvents,
    pendingProposals,
    totalRegistrations,
    totalAttended,
    categoryDistribution,
    departmentTurnout
  ] = await Promise.all([
    User.countDocuments({ role: ROLES.STUDENT }),
    Event.countDocuments(),
    Event.countDocuments({ status: { $in: [EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING] } }),
    Event.countDocuments({ status: EVENT_STATUS.PENDING_APPROVAL }),
    Registration.countDocuments(),
    Registration.countDocuments({ status: 'ATTENDED' }),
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

  const averageAttendanceRate = totalRegistrations > 0
    ? Number(((totalAttended / totalRegistrations) * 100).toFixed(1))
    : 0;

  res.status(200).json({
    success: true,
    data: {
      totalUsers,
      totalEvents,
      activeEvents,
      pendingProposals,
      totalRegistrations,
      totalAttended,
      averageAttendanceRate,
      categoryDistribution,
      departmentTurnout
    }
  });
});

/**
 * Audit Logs
 */
export const getAuditLogs = catchAsync(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;

  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10)));
  const skip = (pageNum - 1) * limitNum;

  const [logs, total] = await Promise.all([
    ApprovalLog.find()
      .populate('eventId', 'title category status')
      .populate('adminId', 'fullName email')
      .sort({ reviewedAt: -1 })
      .skip(skip)
      .limit(limitNum),
    ApprovalLog.countDocuments()
  ]);

  res.status(200).json({
    success: true,
    data: logs,
    pagination: {
      currentPage: pageNum,
      totalPages: Math.ceil(total / limitNum) || 1,
      totalItems: total
    }
  });
});
