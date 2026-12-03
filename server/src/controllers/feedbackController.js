import { Feedback } from '../models/Feedback.js';
import { Registration } from '../models/Registration.js';
import { Event } from '../models/Event.js';
import { EVENT_STATUS } from '../config/constants.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

export const isEventCompletedForFeedback = (event) => {
  if (!event) return false;
  if (event.status === EVENT_STATUS.COMPLETED) return true;
  if ([EVENT_STATUS.APPROVED, EVENT_STATUS.ONGOING].includes(event.status) && event.endDate) {
    return new Date() >= new Date(event.endDate);
  }
  return false;
};

export const submitFeedback = catchAsync(async (req, res, next) => {
  const { eventId } = req.params;
  const { rating, comment, isAnonymous } = req.body;

  const numericRating = Number(rating);
  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
    return next(new AppError('Rating must be a whole number between 1 and 5.', 400));
  }

  const trimmedComment = typeof comment === 'string' ? comment.trim() : '';
  if (trimmedComment.length > 500) {
    return next(new AppError('Feedback comment cannot exceed 500 characters.', 400));
  }

  const event = await Event.findById(eventId).select('status endDate title');
  if (!event) {
    return next(new AppError('Event not found.', 404));
  }

  // GC-014: Enforce completed-event eligibility on the backend
  if (!isEventCompletedForFeedback(event)) {
    return next(
      new AppError(
        'Feedback can only be submitted after the event has concluded.',
        400
      )
    );
  }

  // Verify that student attended the event
  const attendance = await Registration.findOne({
    eventId,
    studentId: req.user._id,
    status: 'ATTENDED'
  });

  if (!attendance) {
    return next(new AppError('Feedback can only be submitted by verified event attendees.', 403));
  }

  const existingFeedback = await Feedback.findOne({ eventId, studentId: req.user._id });
  if (existingFeedback) {
    return next(new AppError('You have already submitted feedback for this event.', 409));
  }

  const feedback = await Feedback.create({
    eventId,
    studentId: req.user._id,
    rating: numericRating,
    comment: trimmedComment,
    isAnonymous: !!isAnonymous
  });

  res.status(201).json({
    success: true,
    message: 'Thank you for your feedback!',
    data: feedback
  });
});

export const getEventFeedback = catchAsync(async (req, res, next) => {
  const { eventId } = req.params;

  const [feedbackList, stats] = await Promise.all([
    Feedback.find({ eventId })
      .populate('studentId', 'fullName department')
      .sort({ createdAt: -1 }),
    Feedback.aggregate([
      { $match: { eventId: new Feedback().schema.path('eventId').cast(eventId) } },
      {
        $group: {
          _id: null,
          avgRating: { $avg: '$rating' },
          totalReviews: { $sum: 1 },
          star5: { $sum: { $cond: [{ $eq: ['$rating', 5] }, 1, 0] } },
          star4: { $sum: { $cond: [{ $eq: ['$rating', 4] }, 1, 0] } },
          star3: { $sum: { $cond: [{ $eq: ['$rating', 3] }, 1, 0] } },
          star2: { $sum: { $cond: [{ $eq: ['$rating', 2] }, 1, 0] } },
          star1: { $sum: { $cond: [{ $eq: ['$rating', 1] }, 1, 0] } }
        }
      }
    ])
  ]);

  const sanitizedList = feedbackList.map((f) => ({
    id: f._id,
    rating: f.rating,
    comment: f.comment,
    createdAt: f.createdAt,
    author: f.isAnonymous ? 'Anonymous Student' : f.studentId?.fullName,
    department: f.isAnonymous ? 'Verified Attendee' : f.studentId?.department
  }));

  const summary = stats[0] || {
    avgRating: 0,
    totalReviews: 0,
    star5: 0, star4: 0, star3: 0, star2: 0, star1: 0
  };

  res.status(200).json({
    success: true,
    data: {
      averageRating: Number((summary.avgRating || 0).toFixed(1)),
      totalReviews: summary.totalReviews || 0,
      distribution: {
        5: summary.star5,
        4: summary.star4,
        3: summary.star3,
        2: summary.star2,
        1: summary.star1
      },
      reviews: sanitizedList
    }
  });
});
