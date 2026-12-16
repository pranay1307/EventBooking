import { Venue } from '../models/Venue.js';
import { Event } from '../models/Event.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

export const getVenues = catchAsync(async (req, res) => {
  const venues = await Venue.find().sort({ name: 1 });
  res.status(200).json({
    success: true,
    data: venues
  });
});

export const getVenueById = catchAsync(async (req, res, next) => {
  const venue = await Venue.findById(req.params.id);
  if (!venue) {
    return next(new AppError('Venue not found.', 404));
  }
  res.status(200).json({
    success: true,
    data: venue
  });
});

export const createVenue = catchAsync(async (req, res, next) => {
  const { name, block, capacity, amenities } = req.body;
  if (!name || !block || !capacity) {
    return next(new AppError('Name, block, and capacity are required.', 400));
  }

  const existing = await Venue.findOne({ name: name.trim() });
  if (existing) {
    return next(new AppError('A venue with this name already exists.', 409));
  }

  const venue = await Venue.create({
    name: name.trim(),
    block: block.trim(),
    capacity: Number(capacity),
    amenities: Array.isArray(amenities) ? amenities : []
  });

  res.status(201).json({
    success: true,
    message: 'Venue created successfully.',
    data: venue
  });
});

export const updateVenue = catchAsync(async (req, res, next) => {
  const { name, block, capacity, amenities, isAvailable } = req.body;
  const venue = await Venue.findById(req.params.id);
  if (!venue) {
    return next(new AppError('Venue not found.', 404));
  }

  if (name) venue.name = name.trim();
  if (block) venue.block = block.trim();
  if (capacity) venue.capacity = Number(capacity);
  if (amenities) venue.amenities = Array.isArray(amenities) ? amenities : venue.amenities;
  if (typeof isAvailable === 'boolean') venue.isAvailable = isAvailable;

  await venue.save();

  res.status(200).json({
    success: true,
    message: 'Venue updated successfully.',
    data: venue
  });
});

/**
 * Checks if a venue has conflicting approved/ongoing bookings in the requested time interval
 * Mathematical Condition: existingStart < requestedEnd AND existingEnd > requestedStart
 */
export const checkVenueAvailability = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { startDate, endDate, excludeEventId } = req.query;

  if (!startDate || !endDate) {
    return next(new AppError('startDate and endDate query parameters are required.', 400));
  }

  const reqStart = new Date(startDate);
  const reqEnd = new Date(endDate);

  if (isNaN(reqStart.getTime()) || isNaN(reqEnd.getTime()) || reqEnd <= reqStart) {
    return next(new AppError('Invalid date range. End date must be after start date.', 400));
  }

  const query = {
    venueRef: id,
    status: { $in: ['APPROVED', 'ONGOING'] },
    startDate: { $lt: reqEnd },
    endDate: { $gt: reqStart }
  };

  if (excludeEventId) {
    query._id = { $ne: excludeEventId };
  }

  const conflictingEvent = await Event.findOne(query).select('title startDate endDate category');

  res.status(200).json({
    success: true,
    data: {
      isAvailable: !conflictingEvent,
      conflictingEvent: conflictingEvent || null
    }
  });
});

/**
 * View upcoming & active bookings for a specific campus venue (Admin / Organizer schedule view)
 */
export const getVenueBookings = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const venue = await Venue.findById(id);
  if (!venue) {
    return next(new AppError('Venue not found.', 404));
  }

  const bookings = await Event.find({
    venueRef: id,
    status: { $in: ['APPROVED', 'ONGOING', 'PENDING_APPROVAL'] },
    endDate: { $gte: new Date() }
  })
    .populate('organizerRef', 'fullName department email')
    .select('title category status startDate endDate maxCapacity registeredCount organizerRef')
    .sort({ startDate: 1 });

  res.status(200).json({
    success: true,
    data: {
      venue,
      bookings
    }
  });
});
