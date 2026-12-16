import mongoose from 'mongoose';

const mediaAssetSchema = new mongoose.Schema(
  {
    publicId: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    url: {
      type: String,
      required: true,
      trim: true
    },
    assetType: {
      type: String,
      enum: ['poster', 'event-logo', 'club-logo', 'campus-logo', 'gallery'],
      required: true
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    resourceType: {
      type: String,
      enum: ['EVENT', 'CLUB', 'CAMPUS_CONFIG', 'UNATTACHED'],
      default: 'UNATTACHED'
    },
    resourceId: {
      type: mongoose.Schema.Types.ObjectId
    },
    clubRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Club'
    },
    format: { type: String, trim: true },
    width: { type: Number },
    height: { type: Number },
    bytes: { type: Number },
    status: {
      type: String,
      enum: ['ACTIVE', 'ORPHANED', 'DELETED'],
      default: 'ACTIVE'
    }
  },
  {
    timestamps: true
  }
);

mediaAssetSchema.index({ uploadedBy: 1, status: 1 });
mediaAssetSchema.index({ resourceType: 1, resourceId: 1 });
mediaAssetSchema.index({ clubRef: 1 });

export const MediaAsset = mongoose.model('MediaAsset', mediaAssetSchema);
