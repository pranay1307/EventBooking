import mongoose from 'mongoose';

const clubMembershipSchema = new mongoose.Schema(
  {
    clubId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Club',
      required: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    role: {
      type: String,
      enum: ['CLUB_HEAD', 'ORGANIZER', 'TEMP_ORGANIZER', 'VOLUNTEER'],
      default: 'ORGANIZER'
    },
    designation: {
      type: String,
      trim: true,
      default: 'Core Member'
    },
    permissions: {
      type: [String],
      default: undefined
    },
    assignedEvents: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Event'
      }
    ],
    status: {
      type: String,
      enum: ['ACTIVE', 'INACTIVE'],
      default: 'ACTIVE'
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    expiresAt: {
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

// Prevent duplicate active membership in the same club
clubMembershipSchema.index({ clubId: 1, userId: 1 }, { unique: true });
clubMembershipSchema.index({ userId: 1, status: 1 });
clubMembershipSchema.index({ clubId: 1, status: 1 });

export const ClubMembership = mongoose.model('ClubMembership', clubMembershipSchema);
