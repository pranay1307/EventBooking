import mongoose from 'mongoose';
import { EVENT_STATUS, EVENT_CATEGORIES } from '../config/constants.js';

const eventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Event title is required'],
      trim: true,
      maxlength: [150, 'Title cannot exceed 150 characters']
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    description: {
      type: String,
      required: [true, 'Event description is required'],
      minlength: [30, 'Description must be at least 30 characters']
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true
    },
    organizerRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    department: {
      type: String,
      required: [true, 'Department is required']
    },
    venueRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Venue',
      required: true
    },
    bannerUrl: {
      type: String,
      trim: true,
      default: ''
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required']
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required']
    },
    registrationDeadline: {
      type: Date,
      required: [true, 'Registration deadline is required']
    },
    maxCapacity: {
      type: Number,
      required: [true, 'Max capacity is required'],
      min: [1, 'Capacity must be at least 1']
    },
    registeredCount: {
      type: Number,
      default: 0,
      min: 0
    },
    status: {
      type: String,
      enum: Object.values(EVENT_STATUS),
      default: EVENT_STATUS.PENDING_APPROVAL
    },
    rejectionRemarks: {
      type: String,
      trim: true
    },
    resubmissionCount: {
      type: Number,
      default: 0
    },
    tags: {
      type: [String],
      default: []
    },
    announcements: [
      {
        title: { type: String, required: true },
        message: { type: String, required: true },
        sentBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        sentAt: { type: Date, default: Date.now },
        recipientCount: { type: Number, default: 0 }
      }
    ],
    clubRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Club'
    },
    posterUrl: {
      type: String
    },
    posterPublicId: {
      type: String
    },
    logoUrl: {
      type: String
    },
    logoPublicId: {
      type: String
    },
    gallery: [
      {
        url: { type: String, required: true },
        publicId: { type: String }
      }
    ],
    teamAssignments: [
      {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        role: { type: String, enum: ['TEMP_ORGANIZER', 'VOLUNTEER'], required: true },
        permissions: { type: [String], default: undefined },
        designation: { type: String, trim: true, default: '' },
        expiresAt: { type: Date },
        assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        status: { type: String, enum: ['ACTIVE', 'REVOKED'], default: 'ACTIVE' },
        assignedAt: { type: Date, default: Date.now }
      }
    ],
    eligibility: {
      type: String,
      default: 'Open to all students'
    },
    eligibilityCriteria: {
      allowedCourses: { type: [String], default: [] },
      allowedDepartments: { type: [String], default: [] },
      allowedYears: { type: [Number], default: [] }
    },
    facultyCoordinatorName: {
      type: String,
      trim: true,
      default: ''
    },
    facultyCoordinatorPhone: {
      type: String,
      trim: true,
      default: ''
    },
    pendingAmendment: {
      status: {
        type: String,
        enum: ['NONE', 'PENDING', 'REJECTED'],
        default: 'NONE'
      },
      data: {
        type: mongoose.Schema.Types.Mixed,
        default: null
      },
      submittedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      },
      submittedAt: {
        type: Date
      },
      adminRemarks: {
        type: String,
        trim: true,
        default: ''
      }
    },
    amendmentHistory: [
      {
        proposedChanges: { type: mongoose.Schema.Types.Mixed, default: {} },
        previousValues: { type: mongoose.Schema.Types.Mixed, default: {} },
        status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], required: true },
        submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        submittedAt: { type: Date, default: Date.now },
        reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        reviewedAt: { type: Date },
        adminRemarks: { type: String, trim: true, default: '' }
      }
    ]
  },
  {
    timestamps: true
  }
);

eventSchema.index({ status: 1, startDate: 1 });
eventSchema.index({ venueRef: 1, status: 1, startDate: 1, endDate: 1 });
eventSchema.index({ organizerRef: 1, status: 1 });
eventSchema.index({ title: 'text', description: 'text', tags: 'text' });

export const Event = mongoose.model('Event', eventSchema);
