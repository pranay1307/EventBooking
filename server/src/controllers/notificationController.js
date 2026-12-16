import { Notification } from '../models/Notification.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

export const getNotifications = catchAsync(async (req, res) => {
  const { page = 1, limit = 20, filter = 'ALL' } = req.query;

  const query = { recipientId: req.user._id };
  if (String(filter).toUpperCase() === 'UNREAD') {
    query.isRead = false;
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [notifications, totalFiltered, totalAll, unreadCount] = await Promise.all([
    Notification.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    Notification.countDocuments(query),
    Notification.countDocuments({ recipientId: req.user._id }),
    Notification.countDocuments({ recipientId: req.user._id, isRead: false })
  ]);

  res.status(200).json({
    success: true,
    data: {
      notifications,
      unreadCount,
      totalCount: totalAll,
      pagination: {
        currentPage: pageNum,
        totalPages: Math.ceil(totalFiltered / limitNum) || 1,
        totalItems: totalFiltered,
        hasMore: skip + notifications.length < totalFiltered
      }
    }
  });
});

export const markAsRead = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const notification = await Notification.findOneAndUpdate(
    { _id: id, recipientId: req.user._id },
    { isRead: true },
    { returnDocument: 'after' }
  );

  if (!notification) {
    return next(new AppError('Notification not found.', 404));
  }

  res.status(200).json({
    success: true,
    message: 'Notification marked as read.'
  });
});

export const markAllAsRead = catchAsync(async (req, res) => {
  const result = await Notification.updateMany(
    { recipientId: req.user._id, isRead: false },
    { isRead: true }
  );

  res.status(200).json({
    success: true,
    modifiedCount: result.modifiedCount || 0,
    message: 'All notifications marked as read.'
  });
});
