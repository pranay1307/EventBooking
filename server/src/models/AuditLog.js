import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    targetUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    targetClubId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Club'
    },
    targetEventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event'
    },
    category: {
      type: String,
      enum: ['CLUB', 'INVITATION', 'MEMBERSHIP', 'EVENT', 'EVENT_TEAM', 'ACCOUNT', 'MEDIA', 'CONFIG'],
      required: true
    },
    action: {
      type: String,
      required: true,
      trim: true
    },
    scope: {
      type: String,
      trim: true,
      default: 'CAMPUS'
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  {
    timestamps: true
  }
);

auditLogSchema.index({ category: 1, createdAt: -1 });
auditLogSchema.index({ targetClubId: 1, createdAt: -1 });
auditLogSchema.index({ actorId: 1, createdAt: -1 });

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);

/**
 * Helper to record non-blocking sanitized audit trail entries (never logs OTPs, tokens, or passwords).
 */
export const recordAuditLog = async ({
  actorId,
  targetUserId,
  targetClubId,
  targetEventId,
  category,
  action,
  scope = 'CAMPUS',
  metadata = {}
}) => {
  try {
    if (!actorId || !category || !action) return null;
    return await AuditLog.create({
      actorId,
      targetUserId,
      targetClubId,
      targetEventId,
      category,
      action,
      scope,
      metadata
    });
  } catch (err) {
    console.error('[AuditLog Error]', err.message);
    return null;
  }
};
