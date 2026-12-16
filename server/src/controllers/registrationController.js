import crypto from 'crypto';
import mongoose from 'mongoose';
import { Registration } from '../models/Registration.js';
import { Event } from '../models/Event.js';
import { User } from '../models/User.js';
import { Notification } from '../models/Notification.js';
import { Feedback } from '../models/Feedback.js';
import { getOrCreateCampusConfig } from '../models/CampusConfig.js';
import { EVENT_STATUS, REGISTRATION_STATUS, ROLES } from '../config/constants.js';
import { config } from '../config/environment.js';
import { escapeRegex } from '../utils/regex.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

const generateTicketNumber = (eventSlug, prefix = 'EVN') => {
  const yearCode = new Date().getFullYear().toString().slice(-2);
  const cleanSlug = (eventSlug || 'EVT').replace(/[^a-zA-Z0-9]/g, '').slice(0, 5).toUpperCase();
  const randomSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${yearCode}-${cleanSlug}-${randomSuffix}`;
};

export const generateQRHash = (regId, eventId, studentRoll, ticketVersion = 1) => {
  const payload = `${regId}:${eventId}:${studentRoll}:v${ticketVersion}`;
  return crypto.createHmac('sha256', config.jwt.qrSecret).update(payload).digest('hex');
};

const timingSafeHashEqual = (hashA, hashB) => {
  if (typeof hashA !== 'string' || typeof hashB !== 'string') return false;
  if (hashA.length !== hashB.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(hashA, 'hex'), Buffer.from(hashB, 'hex'));
  } catch {
    return false;
  }
};

const sanitizeCsvCell = (value) => {
  const str = value === null || value === undefined ? '' : String(value);
  // Neutralize Excel/Sheets spreadsheet formula injection (=, +, -, @, tab, CR)
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
};

const validateCheckInEligibility = async (event) => {
  if (![EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING].includes(event.status)) {
    return `Event is not open for attendance. Current status: ${event.status}`;
  }

  let openBeforeMs = 60 * 60 * 1000;
  let closeAfterMs = 2 * 60 * 60 * 1000;
  try {
    const campusConfig = await getOrCreateCampusConfig();
    if (campusConfig?.checkInSettings?.openMinutesBefore !== undefined) {
      openBeforeMs = campusConfig.checkInSettings.openMinutesBefore * 60 * 1000;
    }
    if (campusConfig?.checkInSettings?.closeMinutesAfter !== undefined) {
      closeAfterMs = campusConfig.checkInSettings.closeMinutesAfter * 60 * 1000;
    }
  } catch (err) {
    // fallback to defaults
  }

  const now = new Date();
  const validStartTime = new Date(new Date(event.startDate).getTime() - openBeforeMs);
  const validEndTime = new Date(new Date(event.endDate).getTime() + closeAfterMs);

  if (now < validStartTime || now > validEndTime) {
    return `Check-in is only permitted between ${validStartTime.toLocaleString()} and ${validEndTime.toLocaleString()}.`;
  }

  return null;
};

/**
 * Transactional Registration for Campus Events
 */
export const registerForEvent = catchAsync(async (req, res, next) => {
  const { eventId } = req.params;
  const userId = req.user._id;

  if (req.user.role === ROLES.STUDENT && !req.user.universityRollNo) {
    return next(
      new AppError(
        'Please complete your university roll number in Profile Settings before registering for events.',
        400
      )
    );
  }

  const campusConfig = await getOrCreateCampusConfig();
  const ticketPrefix = campusConfig.ticketPrefix || config.campus.ticketPrefix || 'EVN';
  const session = await mongoose.startSession();
  let registrationDoc;
  let eventDoc;

  try {
    await session.withTransaction(async () => {
      const event = await Event.findById(eventId).session(session);
      if (!event) throw new AppError('Event not found.', 404);

      if (event.status !== EVENT_STATUS.APPROVED) {
        throw new AppError(`Registration is not open. Event status: ${event.status}`, 400);
      }

      const now = new Date();
      if (now > new Date(event.registrationDeadline)) {
        throw new AppError('Registration deadline has passed for this event.', 400);
      }

      // QA-015: Enforce structured event eligibility criteria on the server when configured
      const criteria = event.eligibilityCriteria;
      if (criteria && req.user.role !== ROLES.ADMIN) {
        if (Array.isArray(criteria.allowedCourses) && criteria.allowedCourses.length > 0) {
          if (!req.user.course) {
            throw new AppError(
              `This event is restricted to: ${criteria.allowedCourses.join(', ')}. Please set your Program / Course in Profile Settings before registering.`,
              403
            );
          }
          if (!criteria.allowedCourses.includes(req.user.course)) {
            throw new AppError(
              `This event is restricted to students in: ${criteria.allowedCourses.join(', ')}.`,
              403
            );
          }
        }
        if (Array.isArray(criteria.allowedDepartments) && criteria.allowedDepartments.length > 0) {
          if (!req.user.department || !criteria.allowedDepartments.includes(req.user.department)) {
            throw new AppError(
              `This event is restricted to departments: ${criteria.allowedDepartments.join(', ')}.`,
              403
            );
          }
        }
        if (Array.isArray(criteria.allowedYears) && criteria.allowedYears.length > 0) {
          if (!req.user.year || !criteria.allowedYears.includes(Number(req.user.year))) {
            throw new AppError(
              `This event is restricted to academic year(s): ${criteria.allowedYears.join(', ')}.`,
              403
            );
          }
        }
      }

      if (event.registeredCount >= event.maxCapacity) {
        throw new AppError('Event has reached maximum seat capacity.', 400);
      }

      // Atomically increment registeredCount only while registeredCount < maxCapacity
      const updatedEvent = await Event.findOneAndUpdate(
        {
          _id: eventId,
          status: EVENT_STATUS.APPROVED,
          registeredCount: { $lt: event.maxCapacity }
        },
        { $inc: { registeredCount: 1 } },
        { session, returnDocument: 'after' }
      );

      if (!updatedEvent) {
        throw new AppError('Event has reached maximum seat capacity.', 400);
      }

      const studentIdentifier = req.user.universityRollNo || req.user.email || 'STAFF';
      let registration = await Registration.findOne({ eventId, studentId: userId }).session(session);

      if (registration) {
        if (registration.status === REGISTRATION_STATUS.REGISTERED) {
          throw new AppError('You are already registered for this event.', 409);
        }
        if (registration.status === REGISTRATION_STATUS.ATTENDED) {
          throw new AppError('You have already attended this event.', 400);
        }

        // Re-registration Flow: Issue brand new credentials and increment ticketVersion
        // Old cancelled QR credentials can NEVER become valid again
        const nextVersion = (registration.ticketVersion || 1) + 1;
        registration.ticketVersion = nextVersion;
        registration.ticketNumber = generateTicketNumber(updatedEvent.slug, ticketPrefix);
        registration.qrVerificationHash = generateQRHash(
          registration._id.toString(),
          updatedEvent._id.toString(),
          studentIdentifier,
          nextVersion
        );
        registration.status = REGISTRATION_STATUS.REGISTERED;
        registration.registeredAt = new Date();
        registration.checkedInAt = undefined;
        registration.checkedInBy = undefined;
        await registration.save({ session });
      } else {
        const tempId = new mongoose.Types.ObjectId();
        const ticketVersion = 1;
        const ticketNumber = generateTicketNumber(updatedEvent.slug, ticketPrefix);
        const qrHash = generateQRHash(
          tempId.toString(),
          updatedEvent._id.toString(),
          studentIdentifier,
          ticketVersion
        );

        registration = new Registration({
          _id: tempId,
          eventId: updatedEvent._id,
          studentId: userId,
          ticketNumber,
          qrVerificationHash: qrHash,
          ticketVersion,
          status: REGISTRATION_STATUS.REGISTERED,
          registeredAt: new Date()
        });
        await registration.save({ session });
      }

      registrationDoc = registration;
      eventDoc = updatedEvent;
    });
  } finally {
    await session.endSession();
  }

  await Notification.create({
    recipientId: userId,
    title: `Registration Confirmed: ${eventDoc.title}`,
    message: `Your ticket (${registrationDoc.ticketNumber}) has been generated. You can access your QR pass under "My Tickets".`,
    type: 'REGISTRATION',
    redirectUrl: `/student/tickets`
  });

  res.status(201).json({
    success: true,
    message: 'Registration confirmed! Your QR pass is ready.',
    data: {
      registration: {
        id: registrationDoc._id,
        ticketNumber: registrationDoc.ticketNumber,
        ticketVersion: registrationDoc.ticketVersion,
        eventId: registrationDoc.eventId,
        status: registrationDoc.status,
        registeredAt: registrationDoc.registeredAt,
        qrPayload: {
          regId: registrationDoc._id,
          eventId: registrationDoc.eventId,
          studentRoll: req.user.universityRollNo || req.user.email || 'STAFF',
          ticketVersion: registrationDoc.ticketVersion,
          hash: registrationDoc.qrVerificationHash
        }
      }
    }
  });
});

/**
 * Transactional Cancellation of Registration
 */
export const cancelRegistration = catchAsync(async (req, res, next) => {
  const { eventId } = req.params;
  const userId = req.user._id;

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const event = await Event.findById(eventId).session(session);
      if (!event) throw new AppError('Event not found.', 404);

      if (event.status !== EVENT_STATUS.APPROVED || (event.endDate && new Date(event.endDate) < new Date())) {
        throw new AppError('Registrations cannot be cancelled for completed or closed events.', 400);
      }

      if (new Date() > new Date(event.registrationDeadline)) {
        throw new AppError('Registrations cannot be cancelled after the deadline has passed.', 400);
      }

      const registration = await Registration.findOneAndUpdate(
        {
          eventId,
          studentId: userId,
          status: REGISTRATION_STATUS.REGISTERED
        },
        {
          $set: { status: REGISTRATION_STATUS.CANCELLED }
        },
        { session, returnDocument: 'after' }
      );

      if (!registration) {
        throw new AppError('Active registration not found for this event.', 404);
      }

      // Safely decrement capacity preventing negative registeredCount
      await Event.updateOne(
        { _id: eventId, registeredCount: { $gt: 0 } },
        { $inc: { registeredCount: -1 } },
        { session }
      );
    });
  } finally {
    await session.endSession();
  }

  res.status(200).json({
    success: true,
    message: 'Registration cancelled successfully. Your seat has been released.'
  });
});

/**
 * Get Student's "My Passes" and Digital Tickets
 */
export const getMyPasses = catchAsync(async (req, res) => {
  const { status } = req.query;
  const query = { studentId: req.user._id };

  if (status && status !== 'ALL') {
    query.status = status;
  }

  const [registrations, submittedFeedbacks] = await Promise.all([
    Registration.find(query)
      .populate({
        path: 'eventId',
        select: 'title slug category startDate endDate venueRef bannerUrl posterUrl status facultyCoordinatorName',
        populate: {
          path: 'venueRef',
          select: 'name block'
        }
      })
      .sort({ registeredAt: -1 }),
    Feedback.find({ studentId: req.user._id }).select('eventId rating comment createdAt')
  ]);

  const feedbackMap = new Map(
    submittedFeedbacks.map((f) => [f.eventId.toString(), { rating: f.rating, comment: f.comment, createdAt: f.createdAt }])
  );
  const studentIdentifier = req.user.universityRollNo || req.user.email || 'STAFF';
  const now = new Date();

  const passesWithPayload = registrations.map((r) => {
    const doc = r.toObject();
    if (r.eventId) {
      doc.existingFeedback = feedbackMap.get(r.eventId._id.toString()) || null;
      doc.hasSubmittedFeedback = Boolean(doc.existingFeedback);

      const eventEnded = r.eventId.endDate && new Date(r.eventId.endDate) < now;
      const isEventClosed =
        [EVENT_STATUS.CANCELLED, EVENT_STATUS.COMPLETED].includes(r.eventId.status) || eventEnded;
      const isExpired = r.status === REGISTRATION_STATUS.REGISTERED && isEventClosed;

      doc.isExpired = isExpired;
      doc.effectiveStatus = isExpired ? 'EXPIRED' : r.status;

      if (r.status !== REGISTRATION_STATUS.CANCELLED && !isExpired) {
        doc.qrPayload = {
          regId: r._id,
          eventId: r.eventId._id,
          studentRoll: studentIdentifier,
          ticketVersion: r.ticketVersion || 1,
          hash: r.qrVerificationHash
        };
      }
    }
    return doc;
  });

  res.status(200).json({
    success: true,
    data: passesWithPayload
  });
});

/**
 * Organizer Roster Management: DB-level filtering BEFORE pagination so counts & pages are always accurate
 */
export const getEventRoster = catchAsync(async (req, res) => {
  const { eventId } = req.params;
  const { search, status, page = 1, limit = 20 } = req.query;

  const query = { eventId };

  if (status && status !== 'ALL') {
    query.status = status;
  }

  if (search && String(search).trim()) {
    const cleanSearch = escapeRegex(String(search).trim().slice(0, 100));
    const matchingUsers = await User.find({
      $or: [
        { fullName: { $regex: cleanSearch, $options: 'i' } },
        { email: { $regex: cleanSearch, $options: 'i' } },
        { universityRollNo: { $regex: cleanSearch, $options: 'i' } }
      ]
    }).select('_id');

    const userIds = matchingUsers.map((u) => u._id);
    query.$or = [
      { ticketNumber: { $regex: cleanSearch, $options: 'i' } },
      { studentId: { $in: userIds } }
    ];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [roster, total, attendedTotal, registeredTotal] = await Promise.all([
    Registration.find(query)
      .populate('studentId', 'fullName email universityRollNo department year section phoneNumber')
      .sort({ registeredAt: -1 })
      .skip(skip)
      .limit(limitNum),
    Registration.countDocuments(query),
    Registration.countDocuments({ eventId, status: REGISTRATION_STATUS.ATTENDED }),
    Registration.countDocuments({ eventId, status: { $in: [REGISTRATION_STATUS.REGISTERED, REGISTRATION_STATUS.ATTENDED] } })
  ]);

  res.status(200).json({
    success: true,
    data: roster,
    summary: {
      totalActiveRegistrations: registeredTotal,
      totalAttended: attendedTotal
    },
    pagination: {
      currentPage: pageNum,
      totalPages: Math.ceil(total / limitNum) || 1,
      totalItems: total
    }
  });
});

/**
 * Export Attendee List as CSV with formula injection neutralization
 */
export const exportAttendeeCSV = catchAsync(async (req, res) => {
  const { eventId } = req.params;
  const event = req.event;

  const roster = await Registration.find({ eventId })
    .populate('studentId', 'fullName email universityRollNo department year section phoneNumber')
    .sort({ registeredAt: 1 });

  const formatIstTimestamp = (dt) => {
    if (!dt) return '';
    return (
      new Date(dt).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
      }) + ' IST'
    );
  };

  const headers = [
    'Ticket Number',
    'Full Name',
    'University Roll No',
    'Email',
    'Department',
    'Year',
    'Section',
    'Phone',
    'Status',
    'Registered At (IST)',
    'Checked-In At (IST)'
  ];

  const rows = roster.map((r) =>
    [
      sanitizeCsvCell(r.ticketNumber),
      sanitizeCsvCell(r.studentId?.fullName || 'N/A'),
      sanitizeCsvCell(r.studentId?.universityRollNo || 'N/A'),
      sanitizeCsvCell(r.studentId?.email || 'N/A'),
      sanitizeCsvCell(r.studentId?.department || 'N/A'),
      sanitizeCsvCell(r.studentId?.year || 'N/A'),
      sanitizeCsvCell(r.studentId?.section || 'N/A'),
      sanitizeCsvCell(r.studentId?.phoneNumber || 'N/A'),
      sanitizeCsvCell(r.status),
      sanitizeCsvCell(formatIstTimestamp(r.registeredAt)),
      sanitizeCsvCell(formatIstTimestamp(r.checkedInAt))
    ].join(',')
  );

  const csvContent = [headers.map(sanitizeCsvCell).join(','), ...rows].join('\n');
  const filename = `${(event.title || 'Event').replace(/[^a-zA-Z0-9_-]/g, '_')}_Attendees.csv`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csvContent);
});

/**
 * Live In-Browser Gate Scanner (Full Cryptographic & State Verification)
 */
export const scanQRCode = catchAsync(async (req, res, next) => {
  const { eventId } = req.params;
  const { qrPayload } = req.body;

  if (!qrPayload || !qrPayload.regId || !qrPayload.hash) {
    return next(new AppError('Invalid QR payload format.', 400));
  }

  const event = req.event;

  // 1. Event Status & Check-in Time Window
  const eligibilityErr = await validateCheckInEligibility(event);
  if (eligibilityErr) {
    return res.status(400).json({
      success: false,
      status: 'INVALID',
      message: eligibilityErr
    });
  }

  // 2. Event Identity Match Check
  if (qrPayload.eventId && qrPayload.eventId.toString() !== event._id.toString()) {
    return res.status(400).json({
      success: false,
      status: 'INVALID',
      message: 'This pass belongs to a different campus event.'
    });
  }

  // 3. Look up registration + verify active ticketVersion & student identity before HMAC validation
  const ticketRecord = await Registration.findOne({ _id: qrPayload.regId, eventId: event._id }).populate(
    'studentId',
    'fullName universityRollNo email department year section'
  );

  if (!ticketRecord) {
    return res.status(400).json({
      success: false,
      status: 'INVALID',
      message: 'Registration record not found for this event.'
    });
  }

  const payloadVersion = Number(qrPayload.ticketVersion || 1);
  const currentVersion = ticketRecord.ticketVersion || 1;
  if (payloadVersion !== currentVersion) {
    return res.status(400).json({
      success: false,
      status: 'INVALID',
      message: 'This QR pass version has been superseded or invalidated. Please use your latest ticket.'
    });
  }

  // 4. Constant-time HMAC-SHA256 Authenticity Signature Verification
  const expectedStudentIdentifier =
    ticketRecord.studentId?.universityRollNo || ticketRecord.studentId?.email || qrPayload.studentRoll || 'STAFF';
  const expectedHash = generateQRHash(
    ticketRecord._id.toString(),
    event._id.toString(),
    expectedStudentIdentifier,
    currentVersion
  );

  if (!timingSafeHashEqual(expectedHash, qrPayload.hash) || !timingSafeHashEqual(ticketRecord.qrVerificationHash, qrPayload.hash)) {
    return res.status(400).json({
      success: false,
      status: 'INVALID',
      message: 'Cryptographic signature mismatch! Ticket may be forged or tampered.'
    });
  }

  // 5. Atomic Gate Attendance Check-in
  const updatedRegistration = await Registration.findOneAndUpdate(
    {
      _id: ticketRecord._id,
      eventId: event._id,
      ticketVersion: currentVersion,
      status: REGISTRATION_STATUS.REGISTERED
    },
    {
      $set: {
        status: REGISTRATION_STATUS.ATTENDED,
        checkedInAt: new Date(),
        checkedInBy: req.user._id
      }
    },
    { returnDocument: 'after' }
  ).populate('studentId', 'fullName universityRollNo department year section');

  if (!updatedRegistration) {
    if (ticketRecord.status === REGISTRATION_STATUS.ATTENDED) {
      return res.status(409).json({
        success: false,
        status: 'DUPLICATE',
        message: `Already checked in at ${new Date(ticketRecord.checkedInAt).toLocaleTimeString()}`,
        attendee: ticketRecord.studentId
      });
    }

    if (ticketRecord.status === REGISTRATION_STATUS.CANCELLED) {
      return res.status(400).json({
        success: false,
        status: 'INVALID',
        message: 'This registration was cancelled by the student.'
      });
    }

    return res.status(400).json({
      success: false,
      status: 'INVALID',
      message: 'Pass cannot be checked in.'
    });
  }

  return res.status(200).json({
    success: true,
    status: 'VALID',
    message: `Check-in successful! Welcome, ${updatedRegistration.studentId?.fullName}.`,
    attendee: updatedRegistration.studentId
  });
});

/**
 * Atomic Manual Fallback Check-in by University Roll Number
 * Enforces identical event-status, time-window, ownership, and duplicate rules as QR check-in.
 */
export const manualCheckIn = catchAsync(async (req, res, next) => {
  const { eventId } = req.params;
  const { universityRollNo } = req.body;
  const event = req.event;

  if (!universityRollNo || !String(universityRollNo).trim()) {
    return next(new AppError('University Roll Number is required for manual check-in.', 400));
  }

  const eligibilityErr = await validateCheckInEligibility(event);
  if (eligibilityErr) {
    return res.status(400).json({
      success: false,
      status: 'INVALID',
      message: eligibilityErr
    });
  }

  const student = await User.findOne({
    universityRollNo: String(universityRollNo).trim().toUpperCase()
  }).select('fullName universityRollNo department year section');

  if (!student) {
    return next(new AppError('Student with this roll number not found in directory.', 404));
  }

  const checkedInRegistration = await Registration.findOneAndUpdate(
    {
      eventId,
      studentId: student._id,
      status: REGISTRATION_STATUS.REGISTERED
    },
    {
      $set: {
        status: REGISTRATION_STATUS.ATTENDED,
        checkedInAt: new Date(),
        checkedInBy: req.user._id
      }
    },
    { returnDocument: 'after' }
  );

  if (!checkedInRegistration) {
    const existing = await Registration.findOne({ eventId, studentId: student._id });
    if (!existing) {
      return next(new AppError('Student is not registered for this event.', 404));
    }

    if (existing.status === REGISTRATION_STATUS.ATTENDED) {
      return res.status(409).json({
        success: false,
        status: 'DUPLICATE',
        message: `Already checked in at ${new Date(existing.checkedInAt).toLocaleTimeString()}`,
        attendee: student
      });
    }

    if (existing.status === REGISTRATION_STATUS.CANCELLED) {
      return next(new AppError('This student registration was cancelled.', 400));
    }

    return next(new AppError('Unable to complete manual check-in.', 400));
  }

  res.status(200).json({
    success: true,
    status: 'VALID',
    message: `Manual check-in verified for ${student.fullName}.`,
    attendee: student
  });
});
