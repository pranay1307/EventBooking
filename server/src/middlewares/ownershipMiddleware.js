import { Event } from '../models/Event.js';
import {
  evaluateEventPermission,
  authorizeClubManagement
} from '../services/authorizationService.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

/**
 * Action-granular, scope-aware event authorization middleware (GC-002, GC-003, GC-005)
 */
export const checkEventAction = (action) =>
  catchAsync(async (req, res, next) => {
    const eventId = req.params.id || req.params.eventId || req.body?.eventId;
    if (!eventId) {
      return next(new AppError('Event ID is required.', 400));
    }

    const event = await Event.findById(eventId);
    if (!event) {
      return next(new AppError('Event not found.', 404));
    }

    const result = await evaluateEventPermission(req.user, event, action);
    if (!result.allowed) {
      return next(new AppError(result.reason || 'Forbidden: You do not have permission to manage this event.', 403));
    }

    req.event = event;
    next();
  });

export const checkEventOwnership = checkEventAction('EDIT_EVENT');

/**
 * Validates gate scanning / manual check-in authority (supports Attendance Volunteers with
 * strict event & expiration enforcement, GC-003)
 */
export const checkAttendancePermission = checkEventAction('SCAN_ATTENDANCE');

/**
 * Validates Admin or active unexpired Club Head ownership over a Club/Team
 */
export const checkClubOwnership = catchAsync(async (req, res, next) => {
  const clubId = req.params.id || req.params.clubId || req.body?.clubId;
  if (!clubId) {
    return next(new AppError('Club ID is required.', 400));
  }
  const club = await authorizeClubManagement(req.user, clubId);
  req.club = club;
  next();
});
