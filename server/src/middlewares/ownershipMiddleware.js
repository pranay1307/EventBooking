import { Event } from '../models/Event.js';
import { Club } from '../models/Club.js';
import { ClubMembership } from '../models/ClubMembership.js';
import { ROLES } from '../config/constants.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

export const checkEventOwnership = catchAsync(async (req, res, next) => {
  const eventId = req.params.id || req.params.eventId;
  if (!eventId) {
    return next(new AppError('Event ID is required.', 400));
  }

  const event = await Event.findById(eventId);
  if (!event) {
    return next(new AppError('Event not found.', 404));
  }

  // Institutional Admin has supervisory access over all campus events
  if (req.user.role === ROLES.ADMIN) {
    req.event = event;
    return next();
  }

  // Direct Event Organizer has full ownership
  if (event.organizerRef.toString() === req.user._id.toString()) {
    req.event = event;
    return next();
  }

  // Check Scoped Club Authorization (EN-F008): Appointed Club Heads can manage club events
  if (event.clubRef) {
    const isClubHead = await Club.exists({
      _id: event.clubRef,
      heads: req.user._id
    });

    if (isClubHead) {
      req.event = event;
      return next();
    }

    const hasActiveLeadMembership = await ClubMembership.exists({
      clubId: event.clubRef,
      userId: req.user._id,
      role: { $in: ['CLUB_HEAD', 'ORGANIZER'] },
      status: 'ACTIVE'
    });

    if (hasActiveLeadMembership) {
      req.event = event;
      return next();
    }
  }

  return next(new AppError('Forbidden: You do not have permission to manage this event.', 403));
});

/**
 * Validates check-in/gate scanning authority (supports Attendance Volunteers, EN-F007)
 */
export const checkAttendancePermission = catchAsync(async (req, res, next) => {
  const eventId = req.params.id || req.params.eventId || req.body?.eventId;
  if (!eventId) {
    return next(new AppError('Event ID is required for attendance verification.', 400));
  }

  const event = await Event.findById(eventId);
  if (!event) {
    return next(new AppError('Event not found.', 404));
  }

  // Admin or direct organizer
  if (req.user.role === ROLES.ADMIN || event.organizerRef.toString() === req.user._id.toString()) {
    req.event = event;
    return next();
  }

  // Club Head or Attendance Volunteer
  if (event.clubRef) {
    const isAuthorizedVolunteerOrLead = await ClubMembership.exists({
      clubId: event.clubRef,
      userId: req.user._id,
      status: 'ACTIVE'
    });

    if (isAuthorizedVolunteerOrLead) {
      req.event = event;
      return next();
    }
  }

  return next(new AppError('Forbidden: You are not authorized to record attendance for this event.', 403));
});
