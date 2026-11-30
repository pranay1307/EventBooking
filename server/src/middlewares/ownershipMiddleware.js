import { Event } from '../models/Event.js';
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

  // College Admin has supervisory access over all campus events
  if (req.user.role === ROLES.ADMIN) {
    req.event = event;
    return next();
  }

  // Organizers can only manage their own events
  if (event.organizerRef.toString() !== req.user._id.toString()) {
    return next(new AppError('Forbidden: You do not have permission to manage this event.', 403));
  }

  req.event = event;
  next();
});
