import crypto from 'crypto';
import { User } from '../models/User.js';
import { ROLES } from '../config/constants.js';
import { config } from '../config/environment.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';
import {
  generateAccessToken,
  generateRefreshToken,
  hashToken,
  createSession,
  rotateRefreshToken,
  revokeSession,
  revokeAllUserSessions,
  setRefreshTokenCookie,
  clearRefreshTokenCookie
} from '../services/authService.js';
import { sendVerificationEmail, sendPasswordResetEmail } from '../services/emailService.js';

export const register = catchAsync(async (req, res, next) => {
  const { fullName, email, password, universityRollNo, department, year, section, phoneNumber } = req.body;

  if (!fullName || !email || !password || !department || !phoneNumber) {
    return next(new AppError('Please provide all required fields.', 400));
  }

  // Validate allowed email domains (e.g. kiet.edu, gmail.com)
  const emailDomain = email.split('@')[1]?.toLowerCase();
  const isAllowedDomain = config.campus.allowedEmailDomains.some(
    allowed => emailDomain === allowed || emailDomain?.endsWith(`.${allowed}`)
  );

  if (!isAllowedDomain) {
    return next(
      new AppError(
        `Email domain "@${emailDomain}" is not permitted. Please use an official campus email (allowed: ${config.campus.allowedEmailDomains.join(', ')}).`,
        400
      )
    );
  }

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    return next(new AppError('An account with this email already exists.', 409));
  }

  // Cryptographic email verification token
  const rawVerificationToken = crypto.randomBytes(32).toString('hex');
  const hashedVerificationToken = hashToken(rawVerificationToken);

  const newUser = await User.create({
    fullName,
    email: email.toLowerCase(),
    password,
    role: ROLES.STUDENT, // Strictly forced to Student (Anti-Privilege Escalation)
    universityRollNo,
    department,
    year,
    section,
    phoneNumber,
    isEmailVerified: false,
    emailVerificationToken: hashedVerificationToken,
    emailVerificationExpires: Date.now() + 24 * 60 * 60 * 1000 // 24 hours
  });

  await sendVerificationEmail(newUser.email, rawVerificationToken);

  res.status(201).json({
    success: true,
    message: 'Registration successful! Please check your email to verify your account.',
    data: {
      user: {
        id: newUser._id,
        fullName: newUser.fullName,
        email: newUser.email,
        role: newUser.role,
        department: newUser.department,
        isEmailVerified: newUser.isEmailVerified
      }
    }
  });
});

export const verifyEmail = catchAsync(async (req, res, next) => {
  const { token } = req.body;
  if (!token) {
    return next(new AppError('Verification token is required.', 400));
  }

  const hashedToken = hashToken(token);
  const user = await User.findOne({
    emailVerificationToken: hashedToken,
    emailVerificationExpires: { $gt: Date.now() }
  });

  if (!user) {
    return next(new AppError('Invalid or expired verification token.', 400));
  }

  user.isEmailVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpires = undefined;
  await user.save();

  res.status(200).json({
    success: true,
    message: 'College email verified successfully. You can now register for events.',
    data: { isEmailVerified: true }
  });
});

export const resendVerification = catchAsync(async (req, res, next) => {
  const { email } = req.body;
  if (!email) return next(new AppError('Email is required.', 400));

  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) return next(new AppError('User not found.', 404));

  if (user.isEmailVerified) {
    return next(new AppError('Email is already verified.', 400));
  }

  const rawVerificationToken = crypto.randomBytes(32).toString('hex');
  user.emailVerificationToken = hashToken(rawVerificationToken);
  user.emailVerificationExpires = Date.now() + 24 * 60 * 60 * 1000;
  await user.save();

  await sendVerificationEmail(user.email, rawVerificationToken);

  res.status(200).json({
    success: true,
    message: 'Verification token resent successfully.'
  });
});

export const login = catchAsync(async (req, res, next) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return next(new AppError('Please provide email and password.', 400));
  }

  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    return next(new AppError('Invalid email or password.', 401));
  }

  if (!user.isActive) {
    return next(new AppError('Your account has been deactivated. Please contact an administrator.', 401));
  }

  const accessToken = generateAccessToken(user);
  const rawRefreshToken = generateRefreshToken();

  // Create dedicated persistent session record
  await createSession(user._id, rawRefreshToken, req);

  setRefreshTokenCookie(res, rawRefreshToken);

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: {
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        department: user.department,
        isEmailVerified: user.isEmailVerified
      },
      accessToken
    }
  });
});

export const refreshToken = catchAsync(async (req, res, next) => {
  const oldRawToken = req.cookies.refreshToken;
  const { accessToken, refreshToken: newRawToken, user } = await rotateRefreshToken(oldRawToken, req);

  setRefreshTokenCookie(res, newRawToken);

  res.status(200).json({
    success: true,
    message: 'Token refreshed successfully',
    data: {
      accessToken,
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        department: user.department,
        isEmailVerified: user.isEmailVerified
      }
    }
  });
});

export const logout = catchAsync(async (req, res, next) => {
  const rawToken = req.cookies.refreshToken;
  if (rawToken) {
    await revokeSession(rawToken);
  }

  clearRefreshTokenCookie(res);

  res.status(200).json({
    success: true,
    message: 'Logged out successfully'
  });
});

export const getMe = catchAsync(async (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      user: {
        id: req.user._id,
        fullName: req.user.fullName,
        email: req.user.email,
        role: req.user.role,
        department: req.user.department,
        universityRollNo: req.user.universityRollNo,
        year: req.user.year,
        section: req.user.section,
        phoneNumber: req.user.phoneNumber,
        isEmailVerified: req.user.isEmailVerified
      }
    }
  });
});

export const changePassword = catchAsync(async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return next(new AppError('Current and new password are required.', 400));
  }

  if (newPassword.length < 8) {
    return next(new AppError('New password must be at least 8 characters.', 400));
  }

  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(currentPassword))) {
    return next(new AppError('Current password is incorrect.', 400));
  }

  user.password = newPassword;
  await user.save();

  // Invalidate all active sessions across all devices
  await revokeAllUserSessions(user._id);

  clearRefreshTokenCookie(res);

  res.status(200).json({
    success: true,
    message: 'Password changed successfully. Please log in again.'
  });
});

export const forgotPassword = catchAsync(async (req, res, next) => {
  const { email } = req.body;
  if (!email) {
    return next(new AppError('Please provide your registered email address.', 400));
  }

  const user = await User.findOne({ email: email.toLowerCase() });

  // Generic response even if email not found to prevent user enumeration
  if (!user) {
    return res.status(200).json({
      success: true,
      message: 'If an account exists with that email, a password reset link has been dispatched.'
    });
  }

  const resetToken = crypto.randomBytes(32).toString('hex');
  user.passwordResetToken = hashToken(resetToken);
  user.passwordResetExpires = Date.now() + 60 * 60 * 1000; // 1 hour
  await user.save();

  await sendPasswordResetEmail(user.email, resetToken);

  res.status(200).json({
    success: true,
    message: 'If an account exists with that email, a password reset link has been dispatched.'
  });
});

export const resetPassword = catchAsync(async (req, res, next) => {
  const { token, newPassword } = req.body;
  if (!token || !newPassword) {
    return next(new AppError('Token and new password are required.', 400));
  }

  if (newPassword.length < 8) {
    return next(new AppError('New password must be at least 8 characters.', 400));
  }

  const hashedToken = hashToken(token);
  const user = await User.findOne({
    passwordResetToken: hashedToken,
    passwordResetExpires: { $gt: Date.now() }
  });

  if (!user) {
    return next(new AppError('Password reset link is invalid or has expired.', 400));
  }

  user.password = newPassword;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  await user.save();

  // Terminate all sessions
  await revokeAllUserSessions(user._id);
  clearRefreshTokenCookie(res);

  res.status(200).json({
    success: true,
    message: 'Password reset successful. You may now log in with your new credentials.'
  });
});
