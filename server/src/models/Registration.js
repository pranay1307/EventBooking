import mongoose from 'mongoose';
import { REGISTRATION_STATUS } from '../config/constants.js';

const registrationSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    ticketNumber: {
      type: String,
      required: true,
      unique: true
    },
    qrVerificationHash: {
      type: String,
      required: true
    },
    ticketVersion: {
      type: Number,
      default: 1,
      min: 1
    },
    status: {
      type: String,
      enum: Object.values(REGISTRATION_STATUS),
      default: REGISTRATION_STATUS.REGISTERED
    },
    registeredAt: {
      type: Date,
      default: Date.now
    },
    checkedInAt: {
      type: Date
    },
    checkedInBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  },
  {
    timestamps: true
  }
);

registrationSchema.index({ eventId: 1, studentId: 1 }, { unique: true });
registrationSchema.index({ eventId: 1, status: 1 });
registrationSchema.index({ studentId: 1, status: 1 });

export const Registration = mongoose.model('Registration', registrationSchema);
