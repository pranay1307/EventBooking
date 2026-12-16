import { Event } from '../models/Event.js';
import { Venue } from '../models/Venue.js';
import { Registration } from '../models/Registration.js';
import { Notification } from '../models/Notification.js';
import { Feedback } from '../models/Feedback.js';
import { User } from '../models/User.js';
import { getOrCreateCampusConfig } from '../models/CampusConfig.js';
import { recordAuditLog } from '../models/AuditLog.js';
import { EmailDeliveryLog } from '../models/EmailDeliveryLog.js';
import { dispatchAnnouncementEmail } from '../services/emailService.js';
import { config } from '../config/environment.js';
import {
  validateClubEventCreationAuthority,
  evaluateEventPermission,
  getUserCapabilities
} from '../services/authorizationService.js';
import {
  verifyAndAttachMediaAssets,
  safeCleanupReplacedMedia
} from './mediaController.js';
import { EVENT_STATUS, ROLES } from '../config/constants.js';
import { escapeRegex } from '../utils/regex.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

const generateSlug = (title) => {
  return `${title.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
};

const validateImageUrl = (url, label = 'Image URL') => {
  if (!url || !String(url).trim()) return '';
  const trimmed = String(url).trim();
  if (!/^https?:\/\/.+/.test(trimmed)) {
    throw new AppError(`${label} must be a valid HTTP or HTTPS link.`, 400);
  }
  return trimmed;
};

const normalizeGallery = (gallery) => {
  if (!Array.isArray(gallery)) return [];
  if (gallery.length > 5) {
    throw new AppError('Event gallery cannot exceed 5 photographs.', 400);
  }
  return gallery
    .filter((item) => item && item.url && String(item.url).trim())
    .map((item) => ({
      url: validateImageUrl(item.url, 'Gallery image URL'),
      publicId: item.publicId ? String(item.publicId).trim() : undefined
    }));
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
  const { category, search, department, clubId, upcoming, dateFrom, dateTo, page = 1, limit = 9 } = req.query;

  const query = {
    status: { $in: [EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING, EVENT_STATUS.COMPLETED] }
  };

  if (category && category !== 'All') {
    query.category = category;
  }

  if (department && department !== 'All') {
    query.department = department;
  }

  if (clubId && /^[0-9a-fA-F]{24}$/.test(String(clubId))) {
    query.clubRef = clubId;
  }

  if (search && String(search).trim()) {
    const safeSearch = escapeRegex(String(search).trim().slice(0, 100));
    query.$or = [
      { title: { $regex: safeSearch, $options: 'i' } },
      { description: { $regex: safeSearch, $options: 'i' } },
      { tags: { $in: [new RegExp(safeSearch, 'i')] } }
    ];
  }

  if (upcoming === 'true') {
    query.endDate = { $gte: new Date() };
  }

  if (dateFrom || dateTo) {
    query.startDate = {};
    if (dateFrom) {
      const fromD = new Date(dateFrom);
      if (!Number.isNaN(fromD.getTime())) query.startDate.$gte = fromD;
    }
    if (dateTo) {
      const toD = new Date(dateTo);
      if (!Number.isNaN(toD.getTime())) query.startDate.$lte = toD;
    }
    if (Object.keys(query.startDate).length === 0) delete query.startDate;
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 9));
  const skip = (pageNum - 1) * limitNum;

  const [events, total] = await Promise.all([
    Event.find(query)
      .select('-teamAssignments')
      .populate('venueRef', 'name block capacity amenities')
      .populate('organizerRef', 'fullName email department')
      .populate('clubRef', 'name slug logoUrl organizationType status')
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

  const query = isObjectId ? { _id: id } : { slug: id.toLowerCase() };

  const event = await Event.findOne(query)
    .populate('venueRef', 'name block capacity amenities')
    .populate('organizerRef', 'fullName email department phoneNumber')
    .populate('clubRef', 'name slug logoUrl organizationType description heads status validUntil');

  if (!event) {
    return next(new AppError('Event not found.', 404));
  }

  // Proposal Visibility Guard: Non-approved proposals hidden from public/students/unauthorized users
  const isPubliclyVisible = [EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING, EVENT_STATUS.COMPLETED].includes(event.status);

  if (!isPubliclyVisible) {
    const perm = await evaluateEventPermission(req.user, event, 'VIEW_UNPUBLISHED');
    if (!perm.allowed) {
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
 * Strictly enforces club membership & active status (GC-002) and media ownership (GC-001).
 */
const normalizeAndValidateEligibilityCriteria = (rawCriteria, campusConfig) => {
  if (!rawCriteria || typeof rawCriteria !== 'object') {
    return { allowedCourses: [], allowedDepartments: [], allowedYears: [] };
  }

  const validCourses = new Set(campusConfig?.courses || []);
  const validDepts = new Set((campusConfig?.departments || []).filter((d) => d !== 'Administration'));
  const validYears = new Set((campusConfig?.academicYears || []).map(Number));

  const allowedCourses = Array.isArray(rawCriteria.allowedCourses)
    ? [...new Set(rawCriteria.allowedCourses.map((c) => String(c).trim()).filter(Boolean))]
    : [];
  const allowedDepartments = Array.isArray(rawCriteria.allowedDepartments)
    ? [...new Set(rawCriteria.allowedDepartments.map((d) => String(d).trim()).filter(Boolean))]
    : [];
  const allowedYears = Array.isArray(rawCriteria.allowedYears)
    ? [...new Set(rawCriteria.allowedYears.map(Number).filter((y) => Number.isInteger(y) && y > 0))].sort((a, b) => a - b)
    : [];

  for (const c of allowedCourses) {
    if (validCourses.size > 0 && !validCourses.has(c)) {
      throw new AppError(`Eligibility program/course "${c}" is not active in Campus Settings.`, 400);
    }
  }
  for (const d of allowedDepartments) {
    if (validDepts.size > 0 && !validDepts.has(d)) {
      throw new AppError(`Eligibility department "${d}" is not active in Campus Settings.`, 400);
    }
  }
  for (const y of allowedYears) {
    if (validYears.size > 0 && !validYears.has(y)) {
      throw new AppError(`Eligibility academic year "${y}" is not active in Campus Settings.`, 400);
    }
  }

  return { allowedCourses, allowedDepartments, allowedYears };
};

const deriveEligibilitySummary = (explicitSummary, criteria) => {
  const clean = typeof explicitSummary === 'string' ? explicitSummary.trim() : '';
  const hasRestrictions =
    criteria &&
    ((criteria.allowedCourses?.length || 0) > 0 ||
      (criteria.allowedDepartments?.length || 0) > 0 ||
      (criteria.allowedYears?.length || 0) > 0);

  if (clean && !/^open to all/i.test(clean)) {
    return clean;
  }

  if (hasRestrictions) {
    const parts = [];
    if (criteria.allowedCourses?.length) parts.push(`Programs: ${criteria.allowedCourses.join(', ')}`);
    if (criteria.allowedDepartments?.length) parts.push(`Departments: ${criteria.allowedDepartments.join(', ')}`);
    if (criteria.allowedYears?.length) parts.push(`Years: ${criteria.allowedYears.map((y) => `Year ${y}`).join(', ')}`);
    return `Restricted to ${parts.join(' · ')}`;
  }

  return clean || 'Open to all enrolled students';
};

export const createProposal = catchAsync(async (req, res, next) => {
  const {
    title,
    description,
    category,
    department,
    clubId,
    clubRef,
    venueId,
    bannerUrl,
    posterUrl,
    posterPublicId,
    logoUrl,
    logoPublicId,
    gallery,
    startDate,
    endDate,
    registrationDeadline,
    maxCapacity,
    tags,
    eligibility,
    eligibilityCriteria,
    facultyCoordinatorName,
    facultyCoordinatorPhone,
    isDraft
  } = req.body;

  if (!title || !description || !category || !venueId) {
    return next(new AppError('Title, description, category, and venue are required.', 400));
  }

  const targetClubId = clubId || clubRef || undefined;
  const validatedClub = await validateClubEventCreationAuthority(req.user, targetClubId);

  const campusConfig = await getOrCreateCampusConfig();
  if (
    Array.isArray(campusConfig.eventCategories) &&
    campusConfig.eventCategories.length > 0 &&
    !campusConfig.eventCategories.includes(String(category).trim())
  ) {
    return next(
      new AppError(`Category "${category}" is not active in Campus Settings.`, 400)
    );
  }

  const cleanDepartment = String(department || req.user.department || '').trim();
  if (
    department &&
    Array.isArray(campusConfig.departments) &&
    campusConfig.departments.length > 0 &&
    cleanDepartment !== 'Administration' &&
    !campusConfig.departments.includes(cleanDepartment)
  ) {
    return next(
      new AppError(`Department "${cleanDepartment}" is not active in Campus Settings.`, 400)
    );
  }

  const venue = await Venue.findById(venueId);
  if (!venue || !venue.isAvailable) {
    return next(new AppError('Selected venue is invalid or unavailable.', 400));
  }

  const validatedBannerUrl = validateImageUrl(bannerUrl, 'Banner URL');
  const validatedPosterUrl = validateImageUrl(posterUrl, 'Poster URL') || validatedBannerUrl;
  const validatedLogoUrl = validateImageUrl(logoUrl, 'Event logo URL');
  const normalizedGallery = normalizeGallery(gallery);

  const mediaEntriesToVerify = [];
  if (posterPublicId) mediaEntriesToVerify.push({ publicId: posterPublicId, assetType: 'poster' });
  if (logoPublicId) mediaEntriesToVerify.push({ publicId: logoPublicId, assetType: 'event-logo' });
  normalizedGallery.forEach((g) => {
    if (g.publicId) mediaEntriesToVerify.push({ publicId: g.publicId, assetType: 'gallery' });
  });

  if (mediaEntriesToVerify.length > 0) {
    await verifyAndAttachMediaAssets({
      user: req.user,
      entries: mediaEntriesToVerify,
      resourceType: 'UNATTACHED',
      clubRef: validatedClub?._id
    });
  }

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

  const normalizedCriteria = normalizeAndValidateEligibilityCriteria(eligibilityCriteria, campusConfig);
  const resolvedEligibilitySummary = deriveEligibilitySummary(eligibility, normalizedCriteria);

  const slug = generateSlug(title);

  // Never allow client payloads to arbitrarily assign organizerRef (GC-002)
  const event = await Event.create({
    title: title.trim(),
    slug,
    description: description.trim(),
    category: String(category).trim(),
    department: cleanDepartment,
    venueRef: venue._id,
    organizerRef: req.user._id,
    clubRef: validatedClub ? validatedClub._id : undefined,
    bannerUrl: validatedPosterUrl,
    posterUrl: validatedPosterUrl,
    posterPublicId: posterPublicId ? String(posterPublicId).trim() : undefined,
    logoUrl: validatedLogoUrl,
    logoPublicId: logoPublicId ? String(logoPublicId).trim() : undefined,
    gallery: normalizedGallery,
    startDate: startDate || new Date(Date.now() + 7 * 24 * 3600000),
    endDate: endDate || new Date(Date.now() + 7 * 24 * 3600000 + 3600000),
    registrationDeadline: registrationDeadline || new Date(Date.now() + 6 * 24 * 3600000),
    maxCapacity: Number(maxCapacity) || Math.min(100, venue.capacity),
    tags: Array.isArray(tags) ? tags : [],
    eligibility: resolvedEligibilitySummary,
    eligibilityCriteria: normalizedCriteria,
    facultyCoordinatorName: facultyCoordinatorName?.trim() || '',
    facultyCoordinatorPhone: facultyCoordinatorPhone?.trim() || '',
    status: initialStatus
  });

  if (mediaEntriesToVerify.length > 0) {
    await verifyAndAttachMediaAssets({
      user: req.user,
      entries: mediaEntriesToVerify,
      resourceType: 'EVENT',
      resourceId: event._id,
      clubRef: validatedClub?._id
    });
  }

  res.status(201).json({
    success: true,
    message: isDraft
      ? 'Event saved as DRAFT. You can edit and submit it for approval whenever ready.'
      : 'Event proposal submitted for College Admin approval.',
    data: event
  });
});

/**
 * Shared helper to apply proposal edits & media replacements safely (GC-001, GC-002, GC-010)
 */
const applyProposalUpdates = async ({ event, body, user }) => {
  const targetVenueId = body.venueId || event.venueRef;
  const venue = await Venue.findById(targetVenueId);
  if (!venue || !venue.isAvailable) {
    throw new AppError('Selected venue is invalid or unavailable.', 400);
  }

  // Guard against unauthorized club reassignment (GC-002)
  const requestedClubId = body.clubId !== undefined ? body.clubId : body.clubRef;
  if (requestedClubId !== undefined) {
    const cleanClubId = requestedClubId ? String(requestedClubId) : null;
    const currentClubId = event.clubRef ? event.clubRef.toString() : null;
    if (cleanClubId !== currentClubId) {
      const validatedNewClub = await validateClubEventCreationAuthority(user, cleanClubId);
      event.clubRef = validatedNewClub ? validatedNewClub._id : undefined;
    }
  }

  // Track old publicIds to clean up ONLY after save succeeds
  const oldPublicIds = [];
  const mediaEntriesToVerify = [];

  if (body.posterUrl !== undefined || body.bannerUrl !== undefined || body.posterPublicId !== undefined) {
    const incomingPoster =
      body.posterUrl !== undefined
        ? validateImageUrl(body.posterUrl, 'Poster URL')
        : body.bannerUrl !== undefined
        ? validateImageUrl(body.bannerUrl, 'Banner URL')
        : event.posterUrl || event.bannerUrl || '';

    const incomingPosterPublicId =
      body.posterPublicId !== undefined
        ? (body.posterPublicId ? String(body.posterPublicId).trim() : '')
        : (!incomingPoster ? '' : event.posterPublicId || '');

    if (event.posterPublicId && event.posterPublicId !== incomingPosterPublicId) {
      oldPublicIds.push(event.posterPublicId);
    }

    if (incomingPosterPublicId) {
      mediaEntriesToVerify.push({ publicId: incomingPosterPublicId, assetType: 'poster' });
    }

    event.bannerUrl = incomingPoster;
    event.posterUrl = incomingPoster;
    event.posterPublicId = incomingPosterPublicId || undefined;
  }

  if (body.logoUrl !== undefined || body.logoPublicId !== undefined) {
    const incomingLogo = body.logoUrl !== undefined ? validateImageUrl(body.logoUrl, 'Event logo URL') : (event.logoUrl || '');
    const incomingLogoPublicId =
      body.logoPublicId !== undefined
        ? (body.logoPublicId ? String(body.logoPublicId).trim() : '')
        : (!incomingLogo ? '' : event.logoPublicId || '');

    if (event.logoPublicId && event.logoPublicId !== incomingLogoPublicId) {
      oldPublicIds.push(event.logoPublicId);
    }

    if (incomingLogoPublicId) {
      mediaEntriesToVerify.push({ publicId: incomingLogoPublicId, assetType: 'event-logo' });
    }

    event.logoUrl = incomingLogo;
    event.logoPublicId = incomingLogoPublicId || undefined;
  }

  if (body.gallery !== undefined) {
    const nextGallery = normalizeGallery(body.gallery);
    const nextPublicIds = new Set(nextGallery.map((g) => g.publicId).filter(Boolean));
    (event.gallery || []).forEach((oldItem) => {
      if (oldItem.publicId && !nextPublicIds.has(oldItem.publicId)) {
        oldPublicIds.push(oldItem.publicId);
      }
    });
    nextGallery.forEach((g) => {
      if (g.publicId) mediaEntriesToVerify.push({ publicId: g.publicId, assetType: 'gallery' });
    });
    event.gallery = nextGallery;
  }

  if (mediaEntriesToVerify.length > 0) {
    await verifyAndAttachMediaAssets({
      user,
      entries: mediaEntriesToVerify,
      resourceType: 'EVENT',
      resourceId: event._id,
      clubRef: event.clubRef
    });
  }

  const campusConfig = await getOrCreateCampusConfig();
  if (
    body.category !== undefined &&
    body.category !== event.category &&
    Array.isArray(campusConfig.eventCategories) &&
    campusConfig.eventCategories.length > 0 &&
    !campusConfig.eventCategories.includes(String(body.category).trim())
  ) {
    throw new AppError(`Category "${body.category}" is not active in Campus Settings.`, 400);
  }

  const allowedFields = [
    'title', 'description', 'category', 'department',
    'startDate', 'endDate', 'registrationDeadline', 'maxCapacity',
    'tags', 'facultyCoordinatorName', 'facultyCoordinatorPhone'
  ];

  allowedFields.forEach((field) => {
    if (body[field] !== undefined) {
      event[field] = body[field];
    }
  });

  if (body.eligibilityCriteria !== undefined) {
    event.eligibilityCriteria = normalizeAndValidateEligibilityCriteria(body.eligibilityCriteria, campusConfig);
  }
  if (body.eligibility !== undefined || body.eligibilityCriteria !== undefined) {
    event.eligibility = deriveEligibilitySummary(
      body.eligibility !== undefined ? body.eligibility : event.eligibility,
      event.eligibilityCriteria
    );
  }
  event.venueRef = venue._id;

  validateScheduleAndCapacity({
    startDate: event.startDate,
    endDate: event.endDate,
    registrationDeadline: event.registrationDeadline,
    maxCapacity: event.maxCapacity,
    venue
  });

  await event.save();

  // Only delete old unreferenced media AFTER MongoDB save succeeded (GC-001)
  if (oldPublicIds.length > 0) {
    await safeCleanupReplacedMedia(oldPublicIds);
  }
};

/**
 * Update an existing proposal (Allowed in DRAFT or PENDING_APPROVAL)
 */
export const updateProposal = catchAsync(async (req, res, next) => {
  const event = req.event;

  if (![EVENT_STATUS.DRAFT, EVENT_STATUS.PENDING_APPROVAL].includes(event.status)) {
    return next(new AppError(`Cannot edit event parameters with current status "${event.status}".`, 400));
  }

  await applyProposalUpdates({ event, body: req.body, user: req.user });

  res.status(200).json({
    success: true,
    message: 'Proposal updated successfully.',
    data: event
  });
});

/**
 * Dedicated media update endpoint (poster, logo, gallery) supporting post-approval gallery updates (GC-010)
 */
export const updateEventMedia = catchAsync(async (req, res, next) => {
  const event = req.event;
  if (event.status === EVENT_STATUS.CANCELLED) {
    return next(new AppError('Cannot modify media for a cancelled event.', 400));
  }

  const isPostApproval = [EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING, EVENT_STATUS.COMPLETED].includes(event.status);
  const oldPublicIds = [];
  const mediaEntriesToVerify = [];

  if (req.body.posterUrl !== undefined || req.body.bannerUrl !== undefined || req.body.posterPublicId !== undefined) {
    if (isPostApproval && req.user.role !== ROLES.ADMIN) {
      // Allow gallery additions post-approval, or Admin/owner poster swap; log audit trail
    }
    const incomingPoster =
      req.body.posterUrl !== undefined
        ? validateImageUrl(req.body.posterUrl, 'Poster URL')
        : req.body.bannerUrl !== undefined
        ? validateImageUrl(req.body.bannerUrl, 'Banner URL')
        : event.posterUrl || event.bannerUrl || '';
    const incomingPublicId =
      req.body.posterPublicId !== undefined
        ? (req.body.posterPublicId ? String(req.body.posterPublicId).trim() : '')
        : (!incomingPoster ? '' : event.posterPublicId || '');

    if (event.posterPublicId && event.posterPublicId !== incomingPublicId) {
      oldPublicIds.push(event.posterPublicId);
    }
    if (incomingPublicId) mediaEntriesToVerify.push({ publicId: incomingPublicId, assetType: 'poster' });

    event.bannerUrl = incomingPoster;
    event.posterUrl = incomingPoster;
    event.posterPublicId = incomingPublicId || undefined;
  }

  if (req.body.logoUrl !== undefined || req.body.logoPublicId !== undefined) {
    const incomingLogo = req.body.logoUrl !== undefined ? validateImageUrl(req.body.logoUrl, 'Event logo URL') : (event.logoUrl || '');
    const incomingLogoPublicId =
      req.body.logoPublicId !== undefined
        ? (req.body.logoPublicId ? String(req.body.logoPublicId).trim() : '')
        : (!incomingLogo ? '' : event.logoPublicId || '');

    if (event.logoPublicId && event.logoPublicId !== incomingLogoPublicId) {
      oldPublicIds.push(event.logoPublicId);
    }
    if (incomingLogoPublicId) mediaEntriesToVerify.push({ publicId: incomingLogoPublicId, assetType: 'event-logo' });

    event.logoUrl = incomingLogo;
    event.logoPublicId = incomingLogoPublicId || undefined;
  }

  if (req.body.gallery !== undefined) {
    const nextGallery = normalizeGallery(req.body.gallery);
    const nextIds = new Set(nextGallery.map((g) => g.publicId).filter(Boolean));
    (event.gallery || []).forEach((oldItem) => {
      if (oldItem.publicId && !nextIds.has(oldItem.publicId)) oldPublicIds.push(oldItem.publicId);
    });
    nextGallery.forEach((g) => {
      if (g.publicId) mediaEntriesToVerify.push({ publicId: g.publicId, assetType: 'gallery' });
    });
    event.gallery = nextGallery;
  }

  if (mediaEntriesToVerify.length > 0) {
    await verifyAndAttachMediaAssets({
      user: req.user,
      entries: mediaEntriesToVerify,
      resourceType: 'EVENT',
      resourceId: event._id,
      clubRef: event.clubRef
    });
  }

  await event.save();

  if (oldPublicIds.length > 0) {
    await safeCleanupReplacedMedia(oldPublicIds);
  }

  await recordAuditLog({
    actorId: req.user._id,
    targetEventId: event._id,
    targetClubId: event.clubRef,
    category: 'MEDIA',
    action: isPostApproval ? 'EVENT_MEDIA_UPDATED_POST_APPROVAL' : 'EVENT_MEDIA_UPDATED',
    scope: `EVENT:${event._id}`,
    metadata: { eventTitle: event.title, galleryCount: event.gallery?.length || 0 }
  });

  res.status(200).json({
    success: true,
    message: 'Event media updated successfully.',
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

  // Keep target status inside transaction-like save cleanly
  event.status = EVENT_STATUS.PENDING_APPROVAL;
  event.resubmissionCount += 1;
  event.rejectionRemarks = undefined;
  await applyProposalUpdates({ event, body: req.body, user: req.user });

  res.status(200).json({
    success: true,
    message: 'Proposal revised and resubmitted for Admin review.',
    data: event
  });
});

/**
 * Cancel an event (Owner, authorized Club Head/Organizer, or Admin)
 */
export const cancelEvent = catchAsync(async (req, res, next) => {
  const event = req.event;
  const now = new Date();
  const isTimeCompleted =
    event.endDate &&
    new Date(event.endDate) < now &&
    [EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING].includes(event.status);

  if (event.status === EVENT_STATUS.COMPLETED || event.status === EVENT_STATUS.CANCELLED || isTimeCompleted) {
    return next(
      new AppError(
        isTimeCompleted
          ? 'Completed events cannot be cancelled.'
          : `Cannot cancel event in "${event.status}" status.`,
        400
      )
    );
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
 * Get all events organized by or scoped to the current user (personal + active clubs + temp event assignments)
 */
export const getMyEvents = catchAsync(async (req, res) => {
  const { status, scope = 'ALL' } = req.query;
  const caps = await getUserCapabilities(req.user);
  const now = new Date();

  const scopedClubIds = [...new Set([...caps.headedClubIds, ...caps.organizedClubIds])];
  const orConditions = [];

  if (scope === 'MY') {
    orConditions.push({ organizerRef: req.user._id });
  } else if (scope === 'CLUB') {
    if (scopedClubIds.length > 0) {
      orConditions.push({ clubRef: { $in: scopedClubIds } });
    }
  } else if (scope === 'ASSIGNED') {
    orConditions.push({
      teamAssignments: {
        $elemMatch: { userId: req.user._id, status: 'ACTIVE' }
      }
    });
    if (caps.eventAssignments?.length > 0) {
      orConditions.push({ _id: { $in: caps.eventAssignments.map((a) => a.eventId) } });
    }
  } else {
    orConditions.push({ organizerRef: req.user._id });
    orConditions.push({
      teamAssignments: {
        $elemMatch: { userId: req.user._id, status: 'ACTIVE' }
      }
    });
    if (scopedClubIds.length > 0) {
      orConditions.push({ clubRef: { $in: scopedClubIds } });
    }
  }

  if (orConditions.length === 0) {
    return res.status(200).json({ success: true, data: [] });
  }

  const query = { $or: orConditions };
  if (scope === 'HISTORICAL') {
    query.$and = [
      {
        $or: [
          { status: { $in: [EVENT_STATUS.COMPLETED, EVENT_STATUS.CANCELLED] } },
          { status: { $in: [EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING] }, endDate: { $lt: now } }
        ]
      }
    ];
  } else if (status && status !== 'ALL') {
    query.status = status;
  }

  const events = await Event.find(query)
    .populate('venueRef', 'name block capacity')
    .populate('clubRef', 'name slug logoUrl organizationType status validUntil')
    .sort({ createdAt: -1 })
    .lean();

  const enriched = events.map((ev) => {
    let effectiveStatus = ev.status;
    if ([EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING].includes(ev.status) && ev.endDate) {
      if (new Date(ev.endDate) < now) {
        effectiveStatus = EVENT_STATUS.COMPLETED;
      } else if (ev.startDate && new Date(ev.startDate) <= now) {
        effectiveStatus = EVENT_STATUS.ONGOING;
      }
    }
    return { ...ev, effectiveStatus };
  });

  res.status(200).json({
    success: true,
    data: enriched
  });
});

/**
 * Submit a controlled amendment for an APPROVED event (QA-033)
 * Keeps the live public event unchanged until Admin approves the amendment.
 */
export const submitAmendment = catchAsync(async (req, res, next) => {
  const event = req.event;

  if (event.status !== EVENT_STATUS.APPROVED) {
    return next(new AppError('Amendments can only be submitted for APPROVED upcoming events.', 400));
  }
  if (event.endDate && new Date(event.endDate) < new Date()) {
    return next(new AppError('Completed events cannot be amended.', 400));
  }
  if (event.pendingAmendment?.status === 'PENDING') {
    return next(new AppError('An amendment is already pending administrative review for this event.', 409));
  }

  const materialFields = [
    'title',
    'description',
    'category',
    'startDate',
    'endDate',
    'registrationDeadline',
    'venueRef',
    'maxCapacity',
    'eligibility',
    'eligibilityCriteria',
    'tags',
    'facultyCoordinatorName',
    'facultyCoordinatorPhone'
  ];

  const proposedData = {};
  for (const field of materialFields) {
    if (req.body[field] !== undefined) {
      proposedData[field] = req.body[field];
    }
  }

  if (Object.keys(proposedData).length === 0) {
    return next(new AppError('Please provide at least one field to amend.', 400));
  }

  if (proposedData.eligibilityCriteria !== undefined || proposedData.eligibility !== undefined) {
    const campusConfig = await getOrCreateCampusConfig();
    if (proposedData.eligibilityCriteria !== undefined) {
      proposedData.eligibilityCriteria = normalizeAndValidateEligibilityCriteria(
        proposedData.eligibilityCriteria,
        campusConfig
      );
    }
    proposedData.eligibility = deriveEligibilitySummary(
      proposedData.eligibility !== undefined ? proposedData.eligibility : event.eligibility,
      proposedData.eligibilityCriteria || event.eligibilityCriteria
    );
  }

  const targetVenueId = proposedData.venueRef || event.venueRef;
  const venue = await Venue.findById(targetVenueId);
  if (!venue || !venue.isAvailable) {
    return next(new AppError('Selected venue is unavailable or not found.', 400));
  }

  const nextStart = proposedData.startDate || event.startDate;
  const nextEnd = proposedData.endDate || event.endDate;
  const nextDeadline = proposedData.registrationDeadline || event.registrationDeadline;
  const nextCap = Number(proposedData.maxCapacity !== undefined ? proposedData.maxCapacity : event.maxCapacity);

  if (nextCap < event.registeredCount) {
    return next(
      new AppError(
        `New capacity (${nextCap}) cannot be lower than current active registrations (${event.registeredCount}).`,
        400
      )
    );
  }

  validateScheduleAndCapacity({
    startDate: nextStart,
    endDate: nextEnd,
    registrationDeadline: nextDeadline,
    maxCapacity: nextCap,
    venue
  });

  const normalizeForCompare = (field, val) => {
    if (val === undefined || val === null) return '';
    if (field === 'venueRef') return String(val._id || val);
    if (['startDate', 'endDate', 'registrationDeadline'].includes(field)) {
      const d = new Date(val);
      return Number.isNaN(d.getTime()) ? String(val) : d.toISOString();
    }
    if (field === 'eligibilityCriteria') {
      return JSON.stringify({
        allowedCourses: [...(val.allowedCourses || [])].sort(),
        allowedDepartments: [...(val.allowedDepartments || [])].sort(),
        allowedYears: [...(val.allowedYears || [])].map(Number).sort((a, b) => a - b)
      });
    }
    if (Array.isArray(val)) return JSON.stringify(val);
    return String(val).trim();
  };

  const changedProposedData = {};
  const previousValues = {};
  for (const [field, val] of Object.entries(proposedData)) {
    if (normalizeForCompare(field, val) !== normalizeForCompare(field, event[field])) {
      changedProposedData[field] = val;
      previousValues[field] = event[field]?._id ? String(event[field]._id) : event[field];
    }
  }

  if (Object.keys(changedProposedData).length === 0) {
    return next(new AppError('No actual changes detected compared to the published event.', 400));
  }

  event.pendingAmendment = {
    status: 'PENDING',
    data: changedProposedData,
    submittedBy: req.user._id,
    submittedAt: new Date(),
    adminRemarks: ''
  };
  event.amendmentHistory = event.amendmentHistory || [];
  event.amendmentHistory.push({
    proposedChanges: changedProposedData,
    previousValues,
    status: 'PENDING',
    submittedBy: req.user._id,
    submittedAt: new Date()
  });

  await event.save();

  res.status(200).json({
    success: true,
    message: 'Event amendment submitted for administrative review. Live event details remain unchanged until approved.',
    data: event
  });
});

/**
 * Broadcast an announcement to all eligible registered attendees (EN-007)
 */
export const broadcastAnnouncement = catchAsync(async (req, res, next) => {
  const event = req.event;
  const { title, message, sendEmail = true } = req.body;

  if (!title || !String(title).trim() || !message || !String(message).trim()) {
    return next(new AppError('Announcement title and message are required.', 400));
  }

  const cleanTitle = String(title).trim();
  const cleanMessage = String(message).trim();

  // Include eligible REGISTERED and ATTENDED participants, exclude CANCELLED
  const registrations = await Registration.find({
    eventId: event._id,
    status: { $in: ['REGISTERED', 'ATTENDED'] }
  }).populate('studentId', 'fullName email isActive');

  const uniqueRecipientsMap = new Map();
  for (const reg of registrations) {
    if (reg.studentId && reg.studentId._id) {
      const key = reg.studentId._id.toString();
      if (!uniqueRecipientsMap.has(key)) {
        uniqueRecipientsMap.set(key, reg.studentId);
      }
    }
  }

  const recipients = Array.from(uniqueRecipientsMap.values());

  if (recipients.length === 0) {
    return res.status(200).json({
      success: true,
      recipientCount: 0,
      emailSummary: { attempted: 0, sent: 0, failed: 0 },
      message: 'No eligible participants (REGISTERED or ATTENDED) currently enrolled for this event.'
    });
  }

  const notifications = recipients.map((student) => ({
    recipientId: student._id,
    title: `Announcement: ${event.title} - ${cleanTitle}`,
    message: cleanMessage,
    type: 'ANNOUNCEMENT',
    redirectUrl: `/events/${event.slug || event._id}`
  }));

  await Notification.insertMany(notifications);

  let emailAttempted = 0;
  let emailSent = 0;
  let emailFailed = 0;

  if (sendEmail !== false) {
    const batchKey = Date.now();
    const eventUrl = `${config.clientUrl}/events/${event.slug || event._id}`;

    for (const student of recipients) {
      if (!student.email || !student.isActive) continue;
      emailAttempted += 1;
      const dedupeKey = `announcement_${event._id}_${batchKey}_${student._id}`;
      try {
        await dispatchAnnouncementEmail({
          email: student.email,
          fullName: student.fullName,
          eventTitle: event.title,
          announcementTitle: cleanTitle,
          message: cleanMessage,
          eventUrl
        });
        emailSent += 1;
        await EmailDeliveryLog.create({
          recipientEmail: student.email,
          recipientUserId: student._id,
          emailType: 'ANNOUNCEMENT',
          dedupeKey,
          status: 'SENT',
          attempts: 1,
          lastAttemptAt: new Date(),
          deliveredAt: new Date()
        });
      } catch (mailErr) {
        emailFailed += 1;
        await EmailDeliveryLog.create({
          recipientEmail: student.email,
          recipientUserId: student._id,
          emailType: 'ANNOUNCEMENT',
          dedupeKey,
          status: 'FAILED',
          attempts: 1,
          lastAttemptAt: new Date(),
          errorMessage: mailErr?.message || 'Announcement email dispatch failed'
        });
      }
    }
  }

  if (!Array.isArray(event.announcements)) {
    event.announcements = [];
  }
  event.announcements.push({
    title: cleanTitle,
    message: cleanMessage,
    sentBy: req.user._id,
    sentAt: new Date(),
    recipientCount: recipients.length
  });
  await event.save({ validateModifiedOnly: true });

  const emailNote =
    sendEmail !== false && emailAttempted > 0
      ? ` Email delivery: ${emailSent} sent, ${emailFailed} failed.`
      : '';

  res.status(200).json({
    success: true,
    recipientCount: recipients.length,
    emailSummary: {
      attempted: emailAttempted,
      sent: emailSent,
      failed: emailFailed
    },
    message: `Announcement sent in-app to ${recipients.length} eligible participant${recipients.length === 1 ? '' : 's'}.${emailNote}`
  });
});

/**
 * Get previously sent announcements for an event (EN-007)
 */
export const getEventAnnouncements = catchAsync(async (req, res) => {
  const event = await Event.findById(req.event._id).populate('announcements.sentBy', 'fullName email');
  res.status(200).json({
    success: true,
    data: {
      announcements: (event?.announcements || []).slice().sort((a, b) => new Date(b.sentAt) - new Date(a.sentAt))
    }
  });
});

/**
 * Event-specific attendance turnout and feedback analytics (EN-009, GC-015)
 */
export const getEventAnalytics = catchAsync(async (req, res) => {
  const event = req.event;
  const now = new Date();
  const isEventCompleted = event.status === EVENT_STATUS.COMPLETED || new Date(event.endDate) <= now;

  const [
    totalEligible,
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

  const attendanceRate = totalEligible > 0 ? Number(((totalAttended / totalEligible) * 100).toFixed(1)) : 0;
  const remainingSeats = Math.max(0, (event.maxCapacity || 0) - totalEligible);
  const absentCount = isEventCompleted ? Math.max(0, totalEligible - totalAttended) : 0;
  const avgRating = feedbackStats[0] ? Number(feedbackStats[0].avgRating.toFixed(1)) : 0;
  const totalFeedback = feedbackStats[0] ? feedbackStats[0].totalReviews : 0;

  res.status(200).json({
    success: true,
    data: {
      eventId: event._id,
      title: event.title,
      status: event.status,
      isCompleted: isEventCompleted,
      maxCapacity: event.maxCapacity,
      registeredCount: totalEligible,
      eligibleRegistrations: totalEligible,
      attendedCount: totalAttended,
      cancelledCount: totalCancelled,
      remainingSeats,
      absentCount,
      turnoutPercentage: attendanceRate,
      attendanceRate,
      averageRating: avgRating,
      totalFeedback,
      departmentBreakdown
    }
  });
});

/**
 * Manage event-specific temporary organizer & attendance volunteer assignments (GC-003, GC-012)
 */
export const getEventTeamAssignments = catchAsync(async (req, res) => {
  const event = await Event.findById(req.event._id)
    .populate('teamAssignments.userId', 'fullName email department universityRollNo')
    .populate('teamAssignments.assignedBy', 'fullName email');

  res.status(200).json({
    success: true,
    data: event?.teamAssignments || []
  });
});

export const assignEventTeamMember = catchAsync(async (req, res, next) => {
  const event = req.event;
  const { email, userId, role, designation, expiresAt, permissions } = req.body;

  if (!['TEMP_ORGANIZER', 'VOLUNTEER'].includes(role)) {
    return next(new AppError('Event assignment role must be TEMP_ORGANIZER or VOLUNTEER.', 400));
  }

  const targetUser = userId
    ? await User.findById(userId)
    : await User.findOne({ email: String(email || '').trim().toLowerCase() });

  if (!targetUser) {
    return next(new AppError('Target student or user account not found.', 404));
  }

  if (!targetUser.isEmailVerified || !targetUser.isActive) {
    return next(new AppError('Only verified, active accounts can be assigned event responsibilities.', 400));
  }

  let parsedExpiry;
  if (expiresAt) {
    parsedExpiry = new Date(expiresAt);
    if (Number.isNaN(parsedExpiry.getTime())) {
      return next(new AppError('Invalid expiration date.', 400));
    }
  }

  const allowedExtras =
    role === 'VOLUNTEER'
      ? ['SCAN_ATTENDANCE', 'VIEW_ROSTER', 'EXPORT_CSV']
      : ['EDIT_EVENT', 'SUBMIT_EVENT', 'MANAGE_MEDIA', 'VIEW_ROSTER', 'EXPORT_CSV', 'SCAN_ATTENDANCE', 'SEND_ANNOUNCEMENTS', 'VIEW_ANALYTICS', 'VIEW_UNPUBLISHED'];

  const sanitizedPerms = Array.isArray(permissions) && permissions.length > 0
    ? permissions.filter((p) => allowedExtras.includes(p))
    : undefined;

  const existingIdx = (event.teamAssignments || []).findIndex(
    (a) => a.userId.toString() === targetUser._id.toString()
  );

  const entry = {
    userId: targetUser._id,
    role,
    designation: designation?.trim() || (role === 'VOLUNTEER' ? 'Attendance Volunteer' : 'Temporary Event Organizer'),
    permissions: sanitizedPerms,
    expiresAt: parsedExpiry,
    assignedBy: req.user._id,
    status: 'ACTIVE',
    assignedAt: new Date()
  };

  if (existingIdx >= 0) {
    event.teamAssignments[existingIdx] = entry;
  } else {
    event.teamAssignments.push(entry);
  }

  await event.save({ validateModifiedOnly: true });

  await Notification.create({
    recipientId: targetUser._id,
    title: `Event Assignment: ${event.title}`,
    message: `You have been assigned as ${entry.designation} (${role.replace('_', ' ')}) for "${event.title}".`,
    type: 'ANNOUNCEMENT',
    redirectUrl: role === 'VOLUNTEER' ? `/organizer/events/${event._id}/scanner` : `/organizer/dashboard`
  });

  await recordAuditLog({
    actorId: req.user._id,
    targetUserId: targetUser._id,
    targetEventId: event._id,
    targetClubId: event.clubRef,
    category: 'EVENT_TEAM',
    action: 'EVENT_ASSIGNMENT_GRANTED',
    scope: `EVENT:${event._id}`,
    metadata: {
      eventTitle: event.title,
      role,
      expiresAt: parsedExpiry || null
    }
  });

  res.status(200).json({
    success: true,
    message: `${targetUser.fullName} assigned as ${entry.designation} for ${event.title}.`,
    data: event.teamAssignments
  });
});

export const revokeEventTeamMember = catchAsync(async (req, res, next) => {
  const event = req.event;
  const { userId } = req.params;

  const assignment = (event.teamAssignments || []).find((a) => a.userId.toString() === userId);
  if (!assignment) {
    return next(new AppError('Team assignment not found for this event.', 404));
  }

  assignment.status = 'REVOKED';
  await event.save({ validateModifiedOnly: true });

  await recordAuditLog({
    actorId: req.user._id,
    targetUserId: userId,
    targetEventId: event._id,
    targetClubId: event.clubRef,
    category: 'EVENT_TEAM',
    action: 'EVENT_ASSIGNMENT_REVOKED',
    scope: `EVENT:${event._id}`,
    metadata: { eventTitle: event.title, previousRole: assignment.role }
  });

  res.status(200).json({
    success: true,
    message: 'Event assignment revoked immediately.'
  });
});
