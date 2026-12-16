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
      enum: ['ORGANIZER', 'TEMP_ORGANIZER', 'VOLUNTEER'],
      default: 'ORGANIZER'
    },
    designation: {
      type: String,
      trim: true,
      default: 'Organizing Team'
    },
    assignedEvents: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Event'
      }
    ],
    membershipExpiresAt: {
      type: Date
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
    lastSentAt: {
      type: Date,
      default: Date.now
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
    },
    declinedAt: {
      type: Date
    },
    revokedAt: {
      type: Date
    },
    revokedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  },
  {
    timestamps: true
  }
);

organizerInvitationSchema.index(
  { clubId: 1, invitedEmail: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'PENDING' }
  }
);
organizerInvitationSchema.index({ clubId: 1, invitedEmail: 1, status: 1 });
organizerInvitationSchema.index({ tokenHash: 1 });

export const OrganizerInvitation = mongoose.model('OrganizerInvitation', organizerInvitationSchema);
