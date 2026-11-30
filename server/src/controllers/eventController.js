import { Event } from '../models/Event.js';
import { Venue } from '../models/Venue.js';
import { Registration } from '../models/Registration.js';
import { Notification } from '../models/Notification.js';
import { Feedback } from '../models/Feedback.js';
import { EVENT_STATUS, ROLES } from '../config/constants.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

const generateSlug = (title) => {
  return `${title.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
};

const validateImageUrl = (url) => {
  if (!url || !String(url).trim()) return '';
  const trimmed = String(url).trim();
  if (!/^https?:\/\/.+/.test(trimmed)) {
    throw new AppError('Poster image URL must be a valid HTTP or HTTPS link.', 400);
  }
  return trimmed;
};

const validateScheduleAndCapacity = ({ startDate, endDate, registrationDeadline, maxCapacity, venue }) => {
  if (!startDate || !endDate || !registrationDeadline || !maxCapacity) {
    throw new AppError('Start date, end date, registration deadline, and max capacity are required.', 400);
  }

  const start = new Date(startDate);
  const end = new Date(endDate);
  const deadline = new Date(registrationDeadline);
  const cap = Number(maxCapacity);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || Number.isNaN(deadline.getTime())) {
    throw new AppError('Invalid event date or registration deadline format.', 400);
  }

  if (end <= start) {
    throw new AppError('Event end date and time must be strictly after start date and time.', 400);
  }

  if (deadline > start) {
    throw new AppError('Registration deadline must be before or equal to the event start time.', 400);
  }

  if (!Number.isInteger(cap) || cap < 1) {
    throw new AppError('Max capacity must be a positive integer.', 400);
  }

  if (venue && cap > venue.capacity) {
    throw new AppError(
      `Event capacity (${cap}) exceeds ${venue.name} seating capacity (${venue.capacity}).`,
      400
    );
  }
};

/**
 * Public discovery endpoint: Only returns published/approved events
 */
export const getEvents = catchAsync(async (req, res) => {
  const { category, search, department, upcoming, dateFrom, dateTo, page = 1, limit = 9 } = req.query;

  const query = {
    status: { $in: [EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING, EVENT_STATUS.COMPLETED] }
  };

  if (category && category !== 'All') {
    query.category = category;
  }

  if (department && department !== 'All') {
    query.department = department;
  }

  if (search && String(search).trim()) {
    const cleanSearch = String(search).trim();
    query.$or = [
      { title: { $regex: cleanSearch, $options: 'i' } },
      { description: { $regex: cleanSearch, $options: 'i' } },
      { tags: { $in: [new RegExp(cleanSearch, 'i')] } }
    ];
  }

  if (upcoming === 'true') {
    query.endDate = { $gte: new Date() };
  }

  if (dateFrom || dateTo) {
    query.startDate = {};
    if (dateFrom) query.startDate.$gte = new Date(dateFrom);
    if (dateTo) query.startDate.$lte = new Date(dateTo);
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 9));
  const skip = (pageNum - 1) * limitNum;

  const [events, total] = await Promise.all([
    Event.find(query)
      .populate('venueRef', 'name block capacity amenities')
      .populate('organizerRef', 'fullName email department')
      .populate('clubRef', 'name slug logoUrl organizationType')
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
    .populate('organizerRef', 'fullName email department phoneNumber')
    .populate('clubRef', 'name slug logoUrl organizationType description');

  if (!event) {
    return next(new AppError('Event not found.', 404));
  }

  // Proposal Visibility Guard: Non-approved proposals hidden from public/students
  const isPubliclyVisible = [EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING, EVENT_STATUS.COMPLETED].includes(event.status);

  if (!isPubliclyVisible) {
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
    clubId,
    venueId,
    bannerUrl,
    posterUrl,
    logoUrl,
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

  const validatedBannerUrl = validateImageUrl(bannerUrl);
  const initialStatus = isDraft ? EVENT_STATUS.DRAFT : EVENT_STATUS.PENDING_APPROVAL;

  if (!isDraft) {
    validateScheduleAndCapacity({ startDate, endDate, registrationDeadline, maxCapacity, venue });
  } else if (maxCapacity && Number(maxCapacity) > venue.capacity) {
    return next(
      new AppError(
        `Event capacity (${maxCapacity}) exceeds ${venue.name} seating capacity (${venue.capacity}).`,
        400
      )
    );
  }

  const slug = generateSlug(title);

  const event = await Event.create({
    title: title.trim(),
    slug,
    description: description.trim(),
    category,
    department: department || req.user.department,
    venueRef: venue._id,
    organizerRef: req.user._id,
    clubRef: clubId || undefined,
    bannerUrl: validatedBannerUrl || posterUrl,
    posterUrl: posterUrl || validatedBannerUrl,
    logoUrl: logoUrl || undefined,
    startDate: startDate || new Date(Date.now() + 7 * 24 * 3600000),
    endDate: endDate || new Date(Date.now() + 7 * 24 * 3600000 + 3600000),
    registrationDeadline: registrationDeadline || new Date(Date.now() + 6 * 24 * 3600000),
    maxCapacity: Number(maxCapacity) || Math.min(100, venue.capacity),
    tags: Array.isArray(tags) ? tags : [],
    eligibility: eligibility?.trim() || 'Open to all enrolled students',
    facultyCoordinatorName: facultyCoordinatorName?.trim() || 'TBD',
    facultyCoordinatorPhone: facultyCoordinatorPhone?.trim() || '0000000000',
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

  const targetVenueId = req.body.venueId || event.venueRef;
  const venue = await Venue.findById(targetVenueId);
  if (!venue || !venue.isAvailable) {
    return next(new AppError('Selected venue is invalid or unavailable.', 400));
  }

  if (req.body.bannerUrl !== undefined) {
    event.bannerUrl = validateImageUrl(req.body.bannerUrl);
  }

  const allowedFields = [
    'title', 'description', 'category', 'department',
    'startDate', 'endDate', 'registrationDeadline', 'maxCapacity',
    'tags', 'eligibility', 'facultyCoordinatorName', 'facultyCoordinatorPhone'
  ];

  allowedFields.forEach((field) => {
    if (req.body[field] !== undefined) {
      event[field] = req.body[field];
    }
  });
  event.venueRef = venue._id;

  validateScheduleAndCapacity({
    startDate: event.startDate,
    endDate: event.endDate,
    registrationDeadline: event.registrationDeadline,
    maxCapacity: event.maxCapacity,
    venue
  });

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

  const venue = await Venue.findById(event.venueRef);
  if (!venue || !venue.isAvailable) {
    return next(new AppError('Selected venue is currently unavailable.', 400));
  }

  validateScheduleAndCapacity({
    startDate: event.startDate,
    endDate: event.endDate,
    registrationDeadline: event.registrationDeadline,
    maxCapacity: event.maxCapacity,
    venue
  });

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

  const targetVenueId = req.body.venueId || event.venueRef;
  const venue = await Venue.findById(targetVenueId);
  if (!venue || !venue.isAvailable) {
    return next(new AppError('Selected venue is invalid or unavailable.', 400));
  }

  if (req.body.bannerUrl !== undefined) {
    event.bannerUrl = validateImageUrl(req.body.bannerUrl);
  }

  const allowedFields = [
    'title', 'description', 'category', 'department',
    'startDate', 'endDate', 'registrationDeadline', 'maxCapacity',
    'tags', 'eligibility', 'facultyCoordinatorName', 'facultyCoordinatorPhone'
  ];

  allowedFields.forEach((field) => {
    if (req.body[field] !== undefined) {
      event[field] = req.body[field];
    }
  });
  event.venueRef = venue._id;

  validateScheduleAndCapacity({
    startDate: event.startDate,
    endDate: event.endDate,
    registrationDeadline: event.registrationDeadline,
    maxCapacity: event.maxCapacity,
    venue
  });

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
 * Broadcast an announcement to all eligible registered attendees (EN-007)
 */
export const broadcastAnnouncement = catchAsync(async (req, res, next) => {
  const event = req.event;
  const { title, message } = req.body;

  if (!title || !message) {
    return next(new AppError('Announcement title and message are required.', 400));
  }

  // Include eligible REGISTERED and ATTENDED participants, exclude CANCELLED
  const registrations = await Registration.find({
    eventId: event._id,
    status: { $in: ['REGISTERED', 'ATTENDED'] }
  }).select('studentId');

  // De-duplicate recipient student IDs
  const recipientIds = [...new Set(registrations.map((r) => r.studentId.toString()))];

  if (recipientIds.length === 0) {
    return res.status(200).json({
      success: true,
      recipientCount: 0,
      message: 'No eligible participants (REGISTERED or ATTENDED) currently enrolled for this event.'
    });
  }

  const notifications = recipientIds.map((studentId) => ({
    recipientId: studentId,
    title: `Announcement: ${event.title} - ${title}`,
    message,
    type: 'ANNOUNCEMENT',
    redirectUrl: `/events/${event.slug || event._id}`
  }));

  await Notification.insertMany(notifications);

  // Persist announcement history on the Event document
  if (!Array.isArray(event.announcements)) {
    event.announcements = [];
  }
  event.announcements.push({
    title,
    message,
    sentBy: req.user._id,
    sentAt: new Date(),
    recipientCount: recipientIds.length
  });
  await event.save({ validateModifiedOnly: true });

  res.status(200).json({
    success: true,
    recipientCount: recipientIds.length,
    message: `Announcement broadcasted to ${recipientIds.length} eligible participants.`
  });
});

/**
 * Get previously sent announcements for an event (EN-007)
 */
export const getEventAnnouncements = catchAsync(async (req, res) => {
  const event = req.event;
  res.status(200).json({
    success: true,
    data: {
      announcements: event.announcements || []
    }
  });
});

/**
 * Event-specific attendance turnout and feedback analytics (EN-009)
 */
export const getEventAnalytics = catchAsync(async (req, res) => {
  const event = req.event;

  const [
    totalRegistered,
    totalAttended,
    totalCancelled,
    feedbackStats,
    departmentBreakdown
  ] = await Promise.all([
    Registration.countDocuments({ eventId: event._id, status: { $in: ['REGISTERED', 'ATTENDED'] } }),
    Registration.countDocuments({ eventId: event._id, status: 'ATTENDED' }),
    Registration.countDocuments({ eventId: event._id, status: 'CANCELLED' }),
    Feedback.aggregate([
      { $match: { eventId: event._id } },
      {
        $group: {
          _id: null,
          avgRating: { $avg: '$rating' },
          totalReviews: { $sum: 1 }
        }
      }
    ]),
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

  const turnoutPercentage = totalRegistered > 0 ? Number(((totalAttended / totalRegistered) * 100).toFixed(1)) : 0;
  const remainingSeats = Math.max(0, (event.maxCapacity || 0) - totalRegistered);
  const absentCount = event.status === EVENT_STATUS.COMPLETED ? Math.max(0, totalRegistered - totalAttended) : 0;
  const avgRating = feedbackStats[0] ? Number(feedbackStats[0].avgRating.toFixed(1)) : 0;
  const totalFeedback = feedbackStats[0] ? feedbackStats[0].totalReviews : 0;

  res.status(200).json({
    success: true,
    data: {
      eventId: event._id,
      title: event.title,
      maxCapacity: event.maxCapacity,
      registeredCount: totalRegistered,
      attendedCount: totalAttended,
      cancelledCount: totalCancelled,
      remainingSeats,
      absentCount,
      turnoutPercentage,
      attendanceRate: turnoutPercentage,
      averageRating: avgRating,
      totalFeedback,
      departmentBreakdown
    }
  });
});
