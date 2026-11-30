import mongoose from 'mongoose';

const organizerInvitationSchema = new mongoose.Schema(
  {
    clubId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Club',
      required: true
    },
    invitedEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    },
    invitedUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    role: {
      type: String,
      enum: ['ORGANIZER', 'VOLUNTEER'],
      default: 'ORGANIZER'
    },
    designation: {
      type: String,
      trim: true,
      default: 'Organizing Team'
    },
    tokenHash: {
      type: String,
      required: true,
      select: false
    },
    expiresAt: {
      type: Date,
      required: true
    },
    status: {
      type: String,
      enum: ['PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'REVOKED'],
      default: 'PENDING'
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    acceptedAt: {
      type: Date
    }
  },
  {
    timestamps: true
  }
);

organizerInvitationSchema.index({ clubId: 1, invitedEmail: 1, status: 1 });
organizerInvitationSchema.index({ tokenHash: 1 });
organizerInvitationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // Optional TTL cleanup for stale records

export const OrganizerInvitation = mongoose.model('OrganizerInvitation', organizerInvitationSchema);
