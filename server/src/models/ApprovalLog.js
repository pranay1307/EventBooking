import mongoose from 'mongoose';

const approvalLogSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true
    },
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    action: {
      type: String,
      enum: ['APPROVED', 'REJECTED'],
      required: true
    },
    remarks: {
      type: String,
      default: ''
    },
    reviewedAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true
  }
);

approvalLogSchema.index({ eventId: 1, reviewedAt: -1 });

export const ApprovalLog = mongoose.model('ApprovalLog', approvalLogSchema);
