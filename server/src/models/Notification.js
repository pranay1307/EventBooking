import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    title: {
      type: String,
      required: true,
      trim: true
    },
    message: {
      type: String,
      required: true,
      trim: true
    },
    type: {
      type: String,
      enum: ['APPROVAL', 'REJECTION', 'REGISTRATION', 'REMINDER', 'ANNOUNCEMENT'],
      default: 'ANNOUNCEMENT'
    },
    isRead: {
      type: Boolean,
      default: false
    },
    redirectUrl: {
      type: String
    }
  },
  {
    timestamps: true
  }
);

notificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', notificationSchema);
