import mongoose from 'mongoose';

const emailDeliveryLogSchema = new mongoose.Schema(
  {
    recipientEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    },
    recipientUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    emailType: {
      type: String,
      enum: [
        'ACCOUNT_SUSPENDED',
        'ACCOUNT_REACTIVATED',
        'TEAM_INVITATION',
        'CLUB_HEAD_APPOINTMENT',
        'ANNOUNCEMENT',
        'PASSWORD_RESET_SUCCESS'
      ],
      required: true
    },
    dedupeKey: {
      type: String,
      unique: true,
      sparse: true
    },
    status: {
      type: String,
      enum: ['PENDING', 'SENT', 'FAILED'],
      default: 'PENDING'
    },
    attempts: {
      type: Number,
      default: 0
    },
    lastAttemptAt: {
      type: Date
    },
    deliveredAt: {
      type: Date
    },
    messageId: {
      type: String
    },
    errorMessage: {
      type: String
    }
  },
  {
    timestamps: true
  }
);

emailDeliveryLogSchema.index({ recipientUserId: 1, createdAt: -1 });
emailDeliveryLogSchema.index({ status: 1, createdAt: -1 });

export const EmailDeliveryLog = mongoose.model('EmailDeliveryLog', emailDeliveryLogSchema);
