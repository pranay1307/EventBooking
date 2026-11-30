import crypto from 'crypto';
import mongoose from 'mongoose';
import { Registration } from '../models/Registration.js';
import { Event } from '../models/Event.js';
import { User } from '../models/User.js';
import { Notification } from '../models/Notification.js';
import { EVENT_STATUS, REGISTRATION_STATUS, ROLES } from '../config/constants.js';
import { config } from '../config/environment.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

const generateTicketNumber = (eventSlug) => {
  const yearCode = new Date().getFullYear().toString().slice(-2);
  const cleanSlug = (eventSlug || 'EVT').replace(/[^a-zA-Z0-9]/g, '').slice(0, 5).toUpperCase();
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `KIET-${yearCode}-${cleanSlug}-${randomSuffix}`;
};

export const generateQRHash = (regId, eventId, studentRoll) => {
  const payload = `${regId}:${eventId}:${studentRoll}`;
  return crypto.createHmac('sha256', config.jwt.qrSecret).update(payload).digest('hex');
};

/**
 * Transactional Registration for Campus Events
 */
export const registerForEvent = catchAsync(async (req, res, next) => {
  const { eventId } = req.params;
  const userId = req.user._id;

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

      if (event.registeredCount >= event.maxCapacity) {
        throw new AppError('Event has reached maximum seat capacity.', 400);
      }

      // Check for existing registration
      let registration = await Registration.findOne({ eventId, studentId: userId }).session(session);

      if (registration) {
        if (registration.status === REGISTRATION_STATUS.REGISTERED) {
          throw new AppError('You are already registered for this event.', 409);
        }
        if (registration.status === REGISTRATION_STATUS.ATTENDED) {
          throw new AppError('You have already attended this event.', 400);
        }

        // Re-registration Flow: Reactivate cancelled ticket
        registration.status = REGISTRATION_STATUS.REGISTERED;
        registration.registeredAt = new Date();
        await registration.save({ session });
      } else {
        // First-time registration
        const ticketNumber = generateTicketNumber(event.slug);
        const tempId = new mongoose.Types.ObjectId();
        const qrHash = generateQRHash(tempId.toString(), event._id.toString(), req.user.universityRollNo || 'STUDENT');

        registration = new Registration({
          _id: tempId,
          eventId: event._id,
          studentId: userId,
          ticketNumber,
          qrVerificationHash: qrHash,
          status: REGISTRATION_STATUS.REGISTERED,
          registeredAt: new Date()
        });
        await registration.save({ session });
      }

      // Atomically increment event registered count
      event.registeredCount += 1;
      await event.save({ session });

      registrationDoc = registration;
      eventDoc = event;
    });
  } finally {
    await session.endSession();
  }

  // Idempotent dispatch of notification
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
        eventId: registrationDoc.eventId,
        status: registrationDoc.status,
        registeredAt: registrationDoc.registeredAt,
        qrPayload: {
          regId: registrationDoc._id,
          eventId: registrationDoc.eventId,
          studentRoll: req.user.universityRollNo || 'STUDENT',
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
  let cancelledRegistration;

  try {
    await session.withTransaction(async () => {
      const event = await Event.findById(eventId).session(session);
      if (!event) throw new AppError('Event not found.', 404);

      if (new Date() > new Date(event.registrationDeadline)) {
        throw new AppError('Registrations cannot be cancelled after the deadline has passed.', 400);
      }

      const registration = await Registration.findOne({
        eventId,
        studentId: userId,
        status: REGISTRATION_STATUS.REGISTERED
      }).session(session);

      if (!registration) {
        throw new AppError('Active registration not found for this event.', 404);
      }

      registration.status = REGISTRATION_STATUS.CANCELLED;
      await registration.save({ session });

      // Decrement capacity
      event.registeredCount = Math.max(0, event.registeredCount - 1);
      await event.save({ session });

      cancelledRegistration = registration;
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

  const registrations = await Registration.find(query)
    .populate({
      path: 'eventId',
      select: 'title slug category startDate endDate venueRef bannerUrl status facultyCoordinatorName',
      populate: {
        path: 'venueRef',
        select: 'name block'
      }
    })
    .sort({ registeredAt: -1 });

  const passesWithPayload = registrations.map((r) => {
    const doc = r.toObject();
    if (r.eventId) {
      doc.qrPayload = {
        regId: r._id,
        eventId: r.eventId._id,
        studentRoll: req.user.universityRollNo || 'STUDENT',
        hash: r.qrVerificationHash
      };
    }
    return doc;
  });

  res.status(200).json({
    success: true,
    data: passesWithPayload
  });
});

/**
 * Organizer Roster Management with Search and Filters
 */
export const getEventRoster = catchAsync(async (req, res) => {
  const { eventId } = req.params;
  const { search, status, page = 1, limit = 20 } = req.query;

  const query = { eventId };

  if (status && status !== 'ALL') {
    query.status = status;
  }

  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10)));
  const skip = (pageNum - 1) * limitNum;

  let rosterQuery = Registration.find(query)
    .populate('studentId', 'fullName email universityRollNo department year phoneNumber')
    .sort({ registeredAt: -1 });

  const [roster, total] = await Promise.all([
    rosterQuery.skip(skip).limit(limitNum),
    Registration.countDocuments(query)
  ]);

  // In-memory search filter if search term is provided (matching student details)
  let filtered = roster;
  if (search) {
    const s = search.toLowerCase();
    filtered = roster.filter(
      (r) =>
        r.studentId?.fullName?.toLowerCase().includes(s) ||
        r.studentId?.email?.toLowerCase().includes(s) ||
        r.studentId?.universityRollNo?.toLowerCase().includes(s) ||
        r.ticketNumber?.toLowerCase().includes(s)
    );
  }

  res.status(200).json({
    success: true,
    data: filtered,
    pagination: {
      currentPage: pageNum,
      totalPages: Math.ceil(total / limitNum) || 1,
      totalItems: total
    }
  });
});

/**
 * Export Attendee List as CSV
 */
export const exportAttendeeCSV = catchAsync(async (req, res, next) => {
  const { eventId } = req.params;
  const event = req.event;

  const roster = await Registration.find({ eventId })
    .populate('studentId', 'fullName email universityRollNo department year phoneNumber')
    .sort({ registeredAt: 1 });

  const headers = ['Ticket Number', 'Full Name', 'University Roll No', 'Email', 'Department', 'Year', 'Phone', 'Status', 'Registered At', 'Checked-In At'];

  const rows = roster.map((r) => [
    `"${r.ticketNumber}"`,
    `"${r.studentId?.fullName || 'N/A'}"`,
    `"${r.studentId?.universityRollNo || 'N/A'}"`,
    `"${r.studentId?.email || 'N/A'}"`,
    `"${r.studentId?.department || 'N/A'}"`,
    `"${r.studentId?.year || 'N/A'}"`,
    `"${r.studentId?.phoneNumber || 'N/A'}"`,
    `"${r.status}"`,
    `"${r.registeredAt ? new Date(r.registeredAt).toISOString() : ''}"`,
    `"${r.checkedInAt ? new Date(r.checkedInAt).toISOString() : ''}"`
  ]);

  const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');

  const filename = `${(event.title || 'Event').replace(/[^a-zA-Z0-9_-]/g, '_')}_Attendees.csv`;

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csvContent);
});

/**
 * Live In-Browser Gate Scanner (5-Point Security Verification)
 */
export const scanQRCode = catchAsync(async (req, res, next) => {
  const { eventId } = req.params;
  const { qrPayload } = req.body;

  if (!qrPayload || !qrPayload.regId || !qrPayload.hash) {
    return next(new AppError('Invalid QR payload format.', 400));
  }

  const event = req.event;

  // 1. Event Status Check
  if (![EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING].includes(event.status)) {
    return res.status(400).json({
      success: false,
      status: 'INVALID',
      message: `Event is not open for attendance. Current status: ${event.status}`
    });
  }

  // 2. Event Match Check
  if (qrPayload.eventId && qrPayload.eventId.toString() !== event._id.toString()) {
    return res.status(400).json({
      success: false,
      status: 'INVALID',
      message: 'This pass belongs to a different campus event.'
    });
  }

  // 3. Time Window Validation (From 60 minutes before start through event end + 2 hours)
  const now = new Date();
  const validStartTime = new Date(new Date(event.startDate).getTime() - 60 * 60 * 1000);
  const validEndTime = new Date(new Date(event.endDate).getTime() + 2 * 60 * 60 * 1000);

  if (now < validStartTime || now > validEndTime) {
    return res.status(400).json({
      success: false,
      status: 'INVALID',
      message: `Check-in is only permitted on event day between ${validStartTime.toLocaleTimeString()} and ${validEndTime.toLocaleTimeString()}.`
    });
  }

  // 4. HMAC-SHA256 Authenticity Signature Verification
  const expectedHash = generateQRHash(qrPayload.regId, event._id.toString(), qrPayload.studentRoll || 'STUDENT');
  if (expectedHash !== qrPayload.hash) {
    return res.status(400).json({
      success: false,
      status: 'INVALID',
      message: 'Cryptographic signature mismatch! Ticket may be forged or tampered.'
    });
  }

  // 5. Atomic Gate Attendance Check-in
  const updatedRegistration = await Registration.findOneAndUpdate(
    {
      _id: qrPayload.regId,
      eventId: event._id,
      status: REGISTRATION_STATUS.REGISTERED // ATOMIC GUARD: Must be currently REGISTERED
    },
    {
      status: REGISTRATION_STATUS.ATTENDED,
      checkedInAt: new Date(),
      checkedInBy: req.user._id
    },
    { new: true }
  ).populate('studentId', 'fullName universityRollNo department year');

  if (!updatedRegistration) {
    // Investigate failure reason
    const existing = await Registration.findOne({ _id: qrPayload.regId, eventId: event._id })
      .populate('studentId', 'fullName universityRollNo department');

    if (!existing) {
      return res.status(400).json({
        success: false,
        status: 'INVALID',
        message: 'Registration record not found for this event.'
      });
    }

    if (existing.status === REGISTRATION_STATUS.ATTENDED) {
      return res.status(409).json({
        success: false,
        status: 'DUPLICATE',
        message: `Already checked in at ${new Date(existing.checkedInAt).toLocaleTimeString()}`,
        attendee: existing.studentId
      });
    }

    if (existing.status === REGISTRATION_STATUS.CANCELLED) {
      return res.status(400).json({
        success: false,
        status: 'INVALID',
        message: 'This registration was previously cancelled by the student.'
      });
    }
  }

  return res.status(200).json({
    success: true,
    status: 'VALID',
    message: `Check-in successful! Welcome, ${updatedRegistration.studentId?.fullName}.`,
    attendee: updatedRegistration.studentId
  });
});

/**
 * Manual Fallback Check-in by University Roll Number
 */
export const manualCheckIn = catchAsync(async (req, res, next) => {
  const { eventId } = req.params;
  const { universityRollNo } = req.body;

  if (!universityRollNo) {
    return next(new AppError('University Roll Number is required for manual check-in.', 400));
  }

  const student = await User.findOne({ universityRollNo: universityRollNo.trim().toUpperCase() });
  if (!student) {
    return next(new AppError('Student with this roll number not found in directory.', 404));
  }

  const registration = await Registration.findOne({ eventId, studentId: student._id });
  if (!registration) {
    return next(new AppError('Student is not registered for this event.', 404));
  }

  if (registration.status === REGISTRATION_STATUS.ATTENDED) {
    return res.status(409).json({
      success: false,
      status: 'DUPLICATE',
      message: `Already checked in at ${new Date(registration.checkedInAt).toLocaleTimeString()}`,
      attendee: student
    });
  }

  if (registration.status === REGISTRATION_STATUS.CANCELLED) {
    return next(new AppError('This student registration was cancelled.', 400));
  }

  registration.status = REGISTRATION_STATUS.ATTENDED;
  registration.checkedInAt = new Date();
  registration.checkedInBy = req.user._id;
  await registration.save();

  res.status(200).json({
    success: true,
    status: 'VALID',
    message: `Manual check-in verified for ${student.fullName}.`,
    attendee: student
  });
});
