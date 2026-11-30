import { Event } from '../models/Event.js';
import { Venue } from '../models/Venue.js';
import { Registration } from '../models/Registration.js';
import { Notification } from '../models/Notification.js';
import { EVENT_STATUS, ROLES } from '../config/constants.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

const generateSlug = (title) => {
  return `${title.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
};

/**
 * Public discovery endpoint: Only returns published/approved events
 */
export const getEvents = catchAsync(async (req, res) => {
  const { category, search, department, upcoming, page = 1, limit = 9 } = req.query;

  const query = {
    status: { $in: [EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING, EVENT_STATUS.COMPLETED] }
  };

  if (category && category !== 'All') {
    query.category = category;
  }

  if (department) {
    query.department = department;
  }

  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { tags: { $in: [new RegExp(search, 'i')] } }
    ];
  }

  if (upcoming === 'true') {
    query.endDate = { $gte: new Date() };
  }

  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10)));
  const skip = (pageNum - 1) * limitNum;

  const [events, total] = await Promise.all([
    Event.find(query)
      .populate('venueRef', 'name block capacity amenities')
      .populate('organizerRef', 'fullName email department')
      .sort({ startDate: 1 })
      .skip(skip)
      .limit(limitNum),
    Event.countDocuments(query)
  ]);

  res.status(200).json({
    success: true,
    data: events,
    pagination: {
      currentPage: pageNum,
      totalPages: Math.ceil(total / limitNum) || 1,
      totalItems: total,
      hasMore: skip + events.length < total
    }
  });
});

/**
 * Get event details by ID or Slug with Proposal Visibility Guard
 */
export const getEventById = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(id);

  const query = isObjectId ? { _id: id } : { slug: id };

  const event = await Event.findOne(query)
    .populate('venueRef', 'name block capacity amenities')
    .populate('organizerRef', 'fullName email department phoneNumber');

  if (!event) {
    return next(new AppError('Event not found.', 404));
  }

  // Proposal Visibility Guard: Non-approved proposals hidden from public/students
  const isPubliclyVisible = [EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING, EVENT_STATUS.COMPLETED].includes(event.status);

  if (!isPubliclyVisible) {
    // Check if requester is the creator or an Admin
    const isOwner = req.user && event.organizerRef._id.toString() === req.user._id.toString();
    const isAdmin = req.user && req.user.role === ROLES.ADMIN;

    if (!isOwner && !isAdmin) {
      return next(new AppError('Event not found.', 404));
    }
  }

  res.status(200).json({
    success: true,
    data: event
  });
});

/**
 * Create a new event proposal (Defaults to DRAFT or PENDING_APPROVAL)
 */
export const createProposal = catchAsync(async (req, res, next) => {
  const {
    title,
    description,
    category,
    department,
    venueId,
    bannerUrl,
    startDate,
    endDate,
    registrationDeadline,
    maxCapacity,
    tags,
    eligibility,
    facultyCoordinatorName,
    facultyCoordinatorPhone,
    isDraft
  } = req.body;

  if (!title || !description || !category || !venueId) {
    return next(new AppError('Title, description, category, and venue are required.', 400));
  }

  const venue = await Venue.findById(venueId);
  if (!venue || !venue.isAvailable) {
    return next(new AppError('Selected venue is invalid or unavailable.', 400));
  }

  const initialStatus = isDraft ? EVENT_STATUS.DRAFT : EVENT_STATUS.PENDING_APPROVAL;

  // If not saving as draft, validate complete date and capacity fields
  if (!isDraft) {
    if (!startDate || !endDate || !registrationDeadline || !maxCapacity) {
      return next(new AppError('Start date, end date, deadline, and capacity are required to submit for review.', 400));
    }
    if (new Date(endDate) <= new Date(startDate)) {
      return next(new AppError('End date must be after start date.', 400));
    }
    if (new Date(registrationDeadline) > new Date(startDate)) {
      return next(new AppError('Registration deadline must be prior to event start.', 400));
    }
  }

  const slug = generateSlug(title);

  const event = await Event.create({
    title: title.trim(),
    slug,
    description,
    category,
    department: department || req.user.department,
    venueRef: venue._id,
    organizerRef: req.user._id,
    bannerUrl: bannerUrl || undefined,
    startDate: startDate || new Date(),
    endDate: endDate || new Date(Date.now() + 3600000),
    registrationDeadline: registrationDeadline || new Date(),
    maxCapacity: Number(maxCapacity) || venue.capacity,
    tags: Array.isArray(tags) ? tags : [],
    eligibility: eligibility || 'Open to all students',
    facultyCoordinatorName: facultyCoordinatorName || 'TBD',
    facultyCoordinatorPhone: facultyCoordinatorPhone || '0000000000',
    status: initialStatus
  });

  res.status(201).json({
    success: true,
    message: isDraft
      ? 'Event saved as DRAFT. You can edit and submit it for approval whenever ready.'
      : 'Event proposal submitted for College Admin approval.',
    data: event
  });
});

/**
 * Update an existing proposal (Allowed in DRAFT or PENDING_APPROVAL)
 */
export const updateProposal = catchAsync(async (req, res, next) => {
  const event = req.event;

  if (![EVENT_STATUS.DRAFT, EVENT_STATUS.PENDING_APPROVAL].includes(event.status)) {
    return next(new AppError(`Cannot edit event with current status "${event.status}".`, 400));
  }

  const allowedFields = [
    'title', 'description', 'category', 'department', 'bannerUrl',
    'startDate', 'endDate', 'registrationDeadline', 'maxCapacity',
    'tags', 'eligibility', 'facultyCoordinatorName', 'facultyCoordinatorPhone'
  ];

  allowedFields.forEach((field) => {
    if (req.body[field] !== undefined) {
      event[field] = req.body[field];
    }
  });

  if (req.body.venueId) {
    const venue = await Venue.findById(req.body.venueId);
    if (!venue) return next(new AppError('Invalid venue selected.', 400));
    event.venueRef = venue._id;
  }

  await event.save();

  res.status(200).json({
    success: true,
    message: 'Proposal updated successfully.',
    data: event
  });
});

/**
 * Dedicated endpoint to transition DRAFT -> PENDING_APPROVAL
 */
export const submitDraft = catchAsync(async (req, res, next) => {
  const event = req.event;

  if (event.status !== EVENT_STATUS.DRAFT) {
    return next(new AppError(`Only DRAFT events can be submitted for approval. Current status: ${event.status}`, 400));
  }

  // Verify all essential fields before moving to review
  if (!event.startDate || !event.endDate || !event.venueRef || !event.maxCapacity) {
    return next(new AppError('Please complete date, venue, and capacity information before submitting.', 400));
  }

  event.status = EVENT_STATUS.PENDING_APPROVAL;
  await event.save();

  res.status(200).json({
    success: true,
    message: 'Draft proposal submitted for College Admin approval.',
    data: event
  });
});

/**
 * Resubmit a REJECTED proposal after revision
 */
export const resubmitProposal = catchAsync(async (req, res, next) => {
  const event = req.event;

  if (event.status !== EVENT_STATUS.REJECTED) {
    return next(new AppError(`Only REJECTED proposals can be resubmitted. Current status: ${event.status}`, 400));
  }

  const allowedFields = [
    'title', 'description', 'category', 'department', 'bannerUrl',
    'startDate', 'endDate', 'registrationDeadline', 'maxCapacity',
    'tags', 'eligibility', 'facultyCoordinatorName', 'facultyCoordinatorPhone'
  ];

  allowedFields.forEach((field) => {
    if (req.body[field] !== undefined) {
      event[field] = req.body[field];
    }
  });

  if (req.body.venueId) {
    const venue = await Venue.findById(req.body.venueId);
    if (!venue) return next(new AppError('Invalid venue selected.', 400));
    event.venueRef = venue._id;
  }

  event.status = EVENT_STATUS.PENDING_APPROVAL;
  event.resubmissionCount += 1;
  event.rejectionRemarks = undefined;
  await event.save();

  res.status(200).json({
    success: true,
    message: 'Proposal revised and resubmitted for Admin review.',
    data: event
  });
});

/**
 * Cancel an event (Owner or Admin only)
 */
export const cancelEvent = catchAsync(async (req, res, next) => {
  const event = req.event;

  if (event.status === EVENT_STATUS.COMPLETED || event.status === EVENT_STATUS.CANCELLED) {
    return next(new AppError(`Cannot cancel event in "${event.status}" status.`, 400));
  }

  event.status = EVENT_STATUS.CANCELLED;
  await event.save();

  // Notify registered participants
  const registrations = await Registration.find({ eventId: event._id, status: 'REGISTERED' });
  const notifications = registrations.map((r) => ({
    recipientId: r.studentId,
    title: `Event Cancelled: ${event.title}`,
    message: `The event "${event.title}" scheduled for ${new Date(event.startDate).toLocaleDateString()} has been cancelled.`,
    type: 'ANNOUNCEMENT'
  }));

  if (notifications.length > 0) {
    await Notification.insertMany(notifications);
  }

  res.status(200).json({
    success: true,
    message: 'Event has been cancelled. Registered participants have been notified.',
    data: event
  });
});

/**
 * Get all events organized by the current user
 */
export const getMyEvents = catchAsync(async (req, res) => {
  const { status } = req.query;
  const query = { organizerRef: req.user._id };

  if (status && status !== 'ALL') {
    query.status = status;
  }

  const events = await Event.find(query)
    .populate('venueRef', 'name block capacity')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    data: events
  });
});

/**
 * Broadcast an announcement to all registered attendees
 */
export const broadcastAnnouncement = catchAsync(async (req, res, next) => {
  const event = req.event;
  const { title, message } = req.body;

  if (!title || !message) {
    return next(new AppError('Announcement title and message are required.', 400));
  }

  const registrations = await Registration.find({ eventId: event._id, status: 'REGISTERED' });

  const notifications = registrations.map((r) => ({
    recipientId: r.studentId,
    title: `Announcement: ${event.title} - ${title}`,
    message,
    type: 'ANNOUNCEMENT',
    redirectUrl: `/events/${event.slug || event._id}`
  }));

  if (notifications.length > 0) {
    await Notification.insertMany(notifications);
  }

  res.status(200).json({
    success: true,
    message: `Announcement broadcasted to ${registrations.length} registered students.`
  });
});

/**
 * Event-specific attendance turnout analytics for the organizer
 */
export const getEventAnalytics = catchAsync(async (req, res) => {
  const event = req.event;

  const [totalRegistered, totalAttended, departmentBreakdown] = await Promise.all([
    Registration.countDocuments({ eventId: event._id, status: { $in: ['REGISTERED', 'ATTENDED'] } }),
    Registration.countDocuments({ eventId: event._id, status: 'ATTENDED' }),
    Registration.aggregate([
      { $match: { eventId: event._id, status: { $in: ['REGISTERED', 'ATTENDED'] } } },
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
          count: { $sum: 1 },
          attendedCount: {
            $sum: { $cond: [{ $eq: ['$status', 'ATTENDED'] }, 1, 0] }
          }
        }
      },
      { $project: { department: '$_id', count: 1, attendedCount: 1, _id: 0 } }
    ])
  ]);

  const turnoutPercentage = totalRegistered > 0 ? ((totalAttended / totalRegistered) * 100).toFixed(1) : 0;

  res.status(200).json({
    success: true,
    data: {
      eventId: event._id,
      title: event.title,
      maxCapacity: event.maxCapacity,
      registeredCount: totalRegistered,
      attendedCount: totalAttended,
      turnoutPercentage: Number(turnoutPercentage),
      departmentBreakdown
    }
  });
});
