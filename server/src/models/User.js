import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { ROLES, DEPARTMENTS, ACADEMIC_YEARS } from '../config/constants.js';

const normalizeOptionalRollNo = (v) => {
  if (typeof v !== 'string') return undefined;
  const trimmed = v.trim().toUpperCase();
  return trimmed.length > 0 ? trimmed : undefined;
};

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Full name must be at least 2 characters'],
      maxlength: [100, 'Name cannot exceed 100 characters']
    },
    email: {
      type: String,
      required: [true, 'Email address is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/, 'Please provide a valid email address']
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false
    },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.STUDENT
    },
    isEmailVerified: {
      type: Boolean,
      default: false
    },
    // 6-digit Email OTP challenge fields (never persisted in plaintext)
    emailOtpDigest: {
      type: String,
      select: false
    },
    emailOtpChallengeId: {
      type: String,
      select: false
    },
    emailOtpExpires: {
      type: Date,
      select: false
    },
    emailOtpAttempts: {
      type: Number,
      default: 0,
      select: false
    },
    emailOtpLastSentAt: {
      type: Date,
      select: false
    },
    emailOtpResendCount: {
      type: Number,
      default: 0,
      select: false
    },
    emailOtpResendWindowStart: {
      type: Date,
      select: false
    },
    passwordResetToken: {
      type: String,
      select: false
    },
    passwordResetExpires: {
      type: Date,
      select: false
    },
    // Dedicated Password Reset 6-Digit OTP fields (EN-010)
    passwordResetOtpDigest: {
      type: String,
      select: false
    },
    passwordResetOtpChallengeId: {
      type: String,
      select: false
    },
    passwordResetOtpExpires: {
      type: Date,
      select: false
    },
    passwordResetOtpAttempts: {
      type: Number,
      default: 0,
      select: false
    },
    passwordResetOtpLastSentAt: {
      type: Date,
      select: false
    },
    passwordResetAuthToken: {
      type: String,
      select: false
    },
    passwordResetAuthExpires: {
      type: Date,
      select: false
    },
    universityRollNo: {
      type: String,
      set: normalizeOptionalRollNo,
      trim: true,
      uppercase: true,
      required: [
        function () {
          return this.isNew && this.role === ROLES.STUDENT;
        },
        'University roll number is required for student accounts'
      ],
      validate: {
        validator: function (val) {
          if (!val) return !(this.isNew && this.role === ROLES.STUDENT);
          return /^[A-Z0-9]{6,20}$/.test(val);
        },
        message: 'University roll number must be 6-20 alphanumeric characters'
      }
    },
    course: {
      type: String,
      trim: true,
      default: ''
    },
    department: {
      type: String,
      required: [true, 'Department is required'],
      trim: true
    },
    year: {
      type: Number,
      required: [
        function () {
          return this.isNew && this.role === ROLES.STUDENT;
        },
        'Academic year is required for student accounts'
      ]
    },
    section: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: [5, 'Section cannot exceed 5 characters'],
      required: [
        function () {
          return this.isNew && this.role === ROLES.STUDENT;
        },
        'Section is required for student accounts'
      ]
    },
    phoneNumber: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      match: [/^\d{10}$/, 'Phone number must be a valid 10-digit mobile number']
    },
    avatarUrl: {
      type: String,
      default: 'https://api.dicebear.com/7.x/identicon/svg?seed=EventNest'
    },
    isActive: {
      type: Boolean,
      default: true
    },
    suspensionReason: {
      type: String,
      default: null
    },
    suspendedAt: {
      type: Date,
      default: null
    },
    reactivatedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

// Partial unique index enforces unique non-empty student roll numbers while allowing Admin accounts without roll numbers
userSchema.index(
  { universityRollNo: 1 },
  {
    unique: true,
    partialFilterExpression: {
      universityRollNo: { $exists: true, $type: 'string', $gt: '' }
    }
  }
);

userSchema.virtual('profileComplete').get(function () {
  if (this.role === ROLES.ADMIN) return true;
  return Boolean(
    this.fullName &&
      this.email &&
      this.universityRollNo &&
      this.department &&
      this.year &&
      this.section &&
      this.phoneNumber
  );
});

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.comparePassword = async function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

export const User = mongoose.model('User', userSchema);
