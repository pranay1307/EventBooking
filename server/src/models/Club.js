import mongoose from 'mongoose';

const clubSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Club or society name is required'],
      trim: true,
      unique: true,
      maxlength: 120
    },
    slug: {
      type: String,
      required: [true, 'Slug is required'],
      unique: true,
      lowercase: true,
      trim: true
    },
    description: {
      type: String,
      required: [true, 'Club description is required'],
      trim: true,
      maxlength: 2000
    },
    organizationType: {
      type: String,
      enum: ['CLUB', 'SOCIETY', 'DEPARTMENT_CELL', 'TEMPORARY_TEAM'],
      default: 'CLUB'
    },
    scope: {
      type: String,
      enum: ['CAMPUS', 'DEPARTMENT'],
      default: 'CAMPUS'
    },
    department: {
      type: String,
      trim: true
    },
    logoUrl: {
      type: String,
      trim: true
    },
    logoPublicId: {
      type: String,
      trim: true
    },
    facultyCoordinator: {
      name: { type: String, trim: true },
      email: { type: String, trim: true, lowercase: true },
      phone: { type: String, trim: true }
    },
    heads: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    status: {
      type: String,
      enum: ['ACTIVE', 'INACTIVE'],
      default: 'ACTIVE'
    },
    validUntil: {
      type: Date // Used for temporary organizing teams (EN-F010)
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
  },
  {
    timestamps: true
  }
);

clubSchema.index({ status: 1, organizationType: 1 });
clubSchema.index({ heads: 1 });
clubSchema.index({ department: 1 });

export const Club = mongoose.model('Club', clubSchema);
