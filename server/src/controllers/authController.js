import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { getOrCreateCampusConfig } from '../models/CampusConfig.js';
import { getUserCapabilities } from '../services/authorizationService.js';
import { ROLES, OTP_CONFIG } from '../config/constants.js';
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
import {
  sendVerificationOtpEmail,
  sendPasswordResetOtpEmail,
  sendPasswordResetSuccessEmail,
  sendPasswordResetEmail
} from '../services/emailService.js';

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PHONE_REGEX = /^\d{10}$/;
const ROLL_REGEX = /^[A-Z0-9]{6,20}$/;

const validatePasswordPolicy = (password) => {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (password.length > 128) {
    return 'Password cannot exceed 128 characters.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include at least one uppercase letter.';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include at least one lowercase letter.';
  }
  if (!/\d/.test(password)) {
    return 'Password must include at least one digit.';
  }
  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(password)) {
    return 'Password must include at least one special character.';
  }
  return null;
};

export const generateSixDigitOtp = () => {
  return crypto.randomInt(0, 1000000).toString().padStart(OTP_CONFIG.LENGTH, '0');
};

export const computeOtpDigest = ({ userId, email, challengeId, otp }) => {
  const payload = `${userId.toString()}:${email.toLowerCase()}:${challengeId}:${otp}:EMAIL_VERIFICATION`;
  return crypto.createHmac('sha256', config.jwt.otpSecret).update(payload).digest('hex');
};

export const computePasswordResetOtpDigest = ({ userId, email, challengeId, otp }) => {
  const payload = `${userId.toString()}:${email.toLowerCase()}:${challengeId}:${otp}:PASSWORD_RESET`;
  return crypto.createHmac('sha256', config.jwt.otpSecret).update(payload).digest('hex');
};

const timingSafeDigestEqual = (digestA, digestB) => {
  if (typeof digestA !== 'string' || typeof digestB !== 'string') return false;
  if (digestA.length !== digestB.length) return false;
  return crypto.timingSafeEqual(Buffer.from(digestA, 'hex'), Buffer.from(digestB, 'hex'));
};

const formatUserResponse = (user, capabilities = null) => ({
  id: user._id,
  fullName: user.fullName,
  email: user.email,
  role: user.role,
  department: user.department,
  universityRollNo: user.universityRollNo || '',
  course: user.course || '',
  year: user.year || null,
  section: user.section || '',
  phoneNumber: user.phoneNumber || '',
  avatarUrl: user.avatarUrl,
  isEmailVerified: user.isEmailVerified,
  profileComplete:
    user.role === ROLES.ADMIN ||
    Boolean(user.fullName && user.email && user.universityRollNo && user.department && user.year && user.section && user.phoneNumber),
  ...(capabilities ? { capabilities } : {})
});

export const register = catchAsync(async (req, res, next) => {
  const rawBody = req.body || {};
  const campusConfig = await getOrCreateCampusConfig();

  const fullName = typeof rawBody.fullName === 'string' ? rawBody.fullName.trim() : '';
  const email = typeof rawBody.email === 'string' ? rawBody.email.trim().toLowerCase() : '';
  const universityRollNo = typeof rawBody.universityRollNo === 'string' ? rawBody.universityRollNo.trim().toUpperCase() : '';
  const course = typeof rawBody.course === 'string' ? rawBody.course.trim() : '';
  const department = typeof rawBody.department === 'string' ? rawBody.department.trim() : '';
  const rawYear = rawBody.year !== undefined ? rawBody.year : rawBody.academicYear;
  const year = rawYear === '' || rawYear === null || rawYear === undefined ? NaN : Number(rawYear);
  const section = typeof rawBody.section === 'string' ? rawBody.section.trim().toUpperCase() : '';
  const phoneNumber = typeof rawBody.phoneNumber === 'string' ? rawBody.phoneNumber.replace(/\s+/g, '').trim() : '';
  const password = typeof rawBody.password === 'string' ? rawBody.password : '';
  const confirmPassword = typeof rawBody.confirmPassword === 'string' ? rawBody.confirmPassword : '';

  const errors = [];

  if (!fullName || fullName.length < 2 || fullName.length > 100) {
    errors.push({ field: 'fullName', message: 'Full name is required (2-100 characters).' });
  }

  if (!email || !EMAIL_REGEX.test(email)) {
    errors.push({ field: 'email', message: 'A valid email address is required.' });
  } else {
    const emailDomain = email.split('@')[1]?.toLowerCase();
    const isAllowedDomain = campusConfig.allowedEmailDomains.some(
      (allowed) => emailDomain === allowed || emailDomain?.endsWith(`.${allowed}`)
    );
    if (!isAllowedDomain) {
      errors.push({
        field: 'email',
        message: `Email domain "@${emailDomain}" is not permitted. Allowed domains: ${campusConfig.allowedEmailDomains.join(', ')}.`
      });
    }
  }

  if (!universityRollNo || !ROLL_REGEX.test(universityRollNo)) {
    errors.push({
      field: 'universityRollNo',
      message: 'University roll number is required (6-20 alphanumeric characters).'
    });
  }

  if (course && Array.isArray(campusConfig.courses) && campusConfig.courses.length > 0) {
    if (!campusConfig.courses.includes(course)) {
      errors.push({ field: 'course', message: 'Please select a valid academic program/course.' });
    }
  }

  const courseRule =
    course && Array.isArray(campusConfig.academicStructure)
      ? campusConfig.academicStructure.find((r) => r.course === course)
      : null;

  const allowedDeptsForCourse =
    courseRule && courseRule.departments?.length > 0 ? courseRule.departments : campusConfig.departments;
  const allowedYearsForCourse =
    courseRule && courseRule.academicYears?.length > 0 ? courseRule.academicYears : campusConfig.academicYears;
  const allowedSectionsForCourse =
    courseRule && courseRule.sections?.length > 0 ? courseRule.sections : campusConfig.sections;

  if (!department || !allowedDeptsForCourse.includes(department) || department === 'Administration') {
    errors.push({
      field: 'department',
      message: courseRule
        ? `Please select a valid department for ${course}.`
        : 'Please select a valid academic department.'
    });
  }

  if (Number.isNaN(year) || !Number.isInteger(year) || !allowedYearsForCourse.includes(year)) {
    errors.push({
      field: 'year',
      message: courseRule ? `Please select a valid academic year for ${course}.` : 'Please select a valid academic year.'
    });
  }

  if (!section || !allowedSectionsForCourse.includes(section)) {
    errors.push({
      field: 'section',
      message: courseRule ? `Please select a valid section for ${course}.` : 'Please select a valid section.'
    });
  }

  if (!phoneNumber || !PHONE_REGEX.test(phoneNumber)) {
    errors.push({ field: 'phoneNumber', message: 'A valid 10-digit mobile phone number is required.' });
  }

  const passwordErr = validatePasswordPolicy(password);
  if (passwordErr) {
    errors.push({ field: 'password', message: passwordErr });
  }

  if (!confirmPassword || password !== confirmPassword) {
    errors.push({ field: 'confirmPassword', message: 'Password confirmation does not match.' });
  }

  if (errors.length > 0) {
    const err = new AppError(errors[0].message, 400);
    err.errors = errors;
    return next(err);
  }

  // Uniqueness checks
  const [existingEmail, existingRoll] = await Promise.all([
    User.findOne({ email }),
    User.findOne({ universityRollNo })
  ]);

  if (existingEmail) {
    const err = new AppError('An account with this email address already exists.', 409);
    err.errors = [{ field: 'email', message: 'An account with this email address already exists.' }];
    return next(err);
  }

  if (existingRoll) {
    const err = new AppError('An account with this university roll number already exists.', 409);
    err.errors = [{ field: 'universityRollNo', message: 'This university roll number is already registered.' }];
    return next(err);
  }

  // Create unverified Student user with 6-digit HMAC OTP
  const otp = generateSixDigitOtp();
  const challengeId = crypto.randomBytes(16).toString('hex');
  const now = new Date();

  const newUser = new User({
    fullName,
    email,
    password,
    role: ROLES.STUDENT, // Strictly forced to Student (Anti-Privilege Escalation)
    universityRollNo,
    course,
    department,
    year,
    section,
    phoneNumber,
    isEmailVerified: false
  });

  newUser.emailOtpChallengeId = challengeId;
  newUser.emailOtpDigest = computeOtpDigest({
    userId: newUser._id,
    email: newUser.email,
    challengeId,
    otp
  });
  newUser.emailOtpExpires = new Date(now.getTime() + OTP_CONFIG.EXPIRES_IN_MS);
  newUser.emailOtpAttempts = 0;
  newUser.emailOtpLastSentAt = now;
  newUser.emailOtpResendCount = 0;
  newUser.emailOtpResendWindowStart = now;

  await newUser.save();

  try {
    await sendVerificationOtpEmail({
      email: newUser.email,
      fullName: newUser.fullName,
      otp,
      campusName: campusConfig.campusName
    });
  } catch (mailErr) {
    // Keep account unverified, allow immediate Resend OTP retry, and explicitly surface delivery failure
    await User.updateOne({ _id: newUser._id }, { $unset: { emailOtpLastSentAt: '' } });

    return res.status(503).json({
      success: false,
      emailDelivered: false,
      requiresVerification: true,
      message: `${mailErr.message} Your account was created in an unverified state — please click "Resend OTP" once email delivery is ready.`,
      data: {
        email: newUser.email
      }
    });
  }

  res.status(201).json({
    success: true,
    emailDelivered: true,
    requiresVerification: true,
    message: 'Registration successful! Please enter the 6-digit verification code sent to your email.',
    data: {
      user: formatUserResponse(newUser)
    }
  });
});

export const verifyEmail = catchAsync(async (req, res, next) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';

  if (!email || !EMAIL_REGEX.test(email)) {
    return next(new AppError('A valid email address is required for verification.', 400));
  }

  if (!/^\d{6}$/.test(otp)) {
    return next(new AppError('Please enter a valid 6-digit numeric OTP.', 400));
  }

  const user = await User.findOne({ email }).select(
    '+emailOtpDigest +emailOtpChallengeId +emailOtpExpires +emailOtpAttempts'
  );

  if (!user) {
    return next(new AppError('No account found for this email address.', 404));
  }

  if (user.isEmailVerified) {
    return next(new AppError('This email address is already verified. Please sign in.', 400));
  }

  if (!user.emailOtpDigest || !user.emailOtpChallengeId || !user.emailOtpExpires) {
    return next(new AppError('No active verification OTP found. Please request a new OTP.', 400));
  }

  if (new Date() > new Date(user.emailOtpExpires)) {
    return next(new AppError('This OTP has expired (5-minute limit). Please request a new OTP.', 400));
  }

  if ((user.emailOtpAttempts || 0) >= OTP_CONFIG.MAX_ATTEMPTS) {
    await User.updateOne(
      { _id: user._id },
      { $unset: { emailOtpDigest: '', emailOtpChallengeId: '', emailOtpExpires: '' } }
    );
    return next(new AppError('Maximum verification attempts (5) exceeded. Please request a new OTP.', 400));
  }

  const expectedDigest = computeOtpDigest({
    userId: user._id,
    email: user.email,
    challengeId: user.emailOtpChallengeId,
    otp
  });

  if (!timingSafeDigestEqual(user.emailOtpDigest, expectedDigest)) {
    const incremented = await User.findOneAndUpdate(
      {
        _id: user._id,
        emailOtpChallengeId: user.emailOtpChallengeId
      },
      { $inc: { emailOtpAttempts: 1 } },
      { returnDocument: 'after' }
    ).select('+emailOtpAttempts');

    const attempts = incremented?.emailOtpAttempts || (user.emailOtpAttempts || 0) + 1;
    if (attempts >= OTP_CONFIG.MAX_ATTEMPTS) {
      await User.updateOne(
        { _id: user._id },
        { $unset: { emailOtpDigest: '', emailOtpChallengeId: '', emailOtpExpires: '' } }
      );
      return next(new AppError('Incorrect OTP. Maximum verification attempts exceeded — please request a new OTP.', 400));
    }

    const remaining = OTP_CONFIG.MAX_ATTEMPTS - attempts;
    return next(new AppError(`Invalid verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`, 400));
  }

  // Atomic OTP verification & single-use consumption
  const verifiedUser = await User.findOneAndUpdate(
    {
      _id: user._id,
      isEmailVerified: false,
      emailOtpChallengeId: user.emailOtpChallengeId,
      emailOtpDigest: expectedDigest,
      emailOtpExpires: { $gt: new Date() },
      emailOtpAttempts: { $lt: OTP_CONFIG.MAX_ATTEMPTS }
    },
    {
      $set: { isEmailVerified: true },
      $unset: {
        emailOtpDigest: '',
        emailOtpChallengeId: '',
        emailOtpExpires: '',
        emailOtpAttempts: '',
        emailOtpLastSentAt: '',
        emailOtpResendCount: '',
        emailOtpResendWindowStart: ''
      }
    },
    { returnDocument: 'after' }
  );

  if (!verifiedUser) {
    return next(new AppError('OTP has already been used, expired, or superseded by a newer code.', 409));
  }

  res.status(200).json({
    success: true,
    message: 'Email verified successfully! You can now sign in to your EventNest account.',
    data: {
      isEmailVerified: true,
      email: verifiedUser.email
    }
  });
});

export const resendVerification = catchAsync(async (req, res, next) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || !EMAIL_REGEX.test(email)) {
    return next(new AppError('Please provide a valid email address.', 400));
  }

  const user = await User.findOne({ email }).select(
    '+emailOtpLastSentAt +emailOtpResendCount +emailOtpResendWindowStart'
  );

  if (!user) {
    return next(new AppError('No registered account was found with this email address.', 404));
  }

  if (!user.isActive) {
    return next(new AppError('This account has been suspended. Please contact an administrator.', 403));
  }

  if (user.isEmailVerified) {
    return next(new AppError('This email address is already verified. Please proceed to login.', 400));
  }

  const now = Date.now();
  if (user.emailOtpLastSentAt) {
    const elapsedMs = now - new Date(user.emailOtpLastSentAt).getTime();
    if (elapsedMs < OTP_CONFIG.RESEND_COOLDOWN_MS) {
      const retryAfterSeconds = Math.ceil((OTP_CONFIG.RESEND_COOLDOWN_MS - elapsedMs) / 1000);
      const err = new AppError(`Please wait ${retryAfterSeconds} seconds before requesting another OTP.`, 429);
      err.retryAfterSeconds = retryAfterSeconds;
      return next(err);
    }
  }

  // Broader per-account resend limit (max 5 resends per 60 minutes)
  const oneHourMs = 60 * 60 * 1000;
  let resendCount = user.emailOtpResendCount || 0;
  let windowStart = user.emailOtpResendWindowStart ? new Date(user.emailOtpResendWindowStart) : new Date(now);
  if (now - windowStart.getTime() > oneHourMs) {
    resendCount = 0;
    windowStart = new Date(now);
  }
  if (resendCount >= 5) {
    return next(new AppError('Hourly OTP resend limit reached for this account. Please try again in an hour.', 429));
  }

  const campusConfig = await getOrCreateCampusConfig();
  const otp = generateSixDigitOtp();
  const challengeId = crypto.randomBytes(16).toString('hex');
  const digest = computeOtpDigest({
    userId: user._id,
    email: user.email,
    challengeId,
    otp
  });

  // Invalidate any previous challenge and store fresh challenge digest
  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        emailOtpChallengeId: challengeId,
        emailOtpDigest: digest,
        emailOtpExpires: new Date(now + OTP_CONFIG.EXPIRES_IN_MS),
        emailOtpAttempts: 0,
        emailOtpLastSentAt: new Date(now),
        emailOtpResendCount: resendCount + 1,
        emailOtpResendWindowStart: windowStart
      }
    }
  );

  try {
    await sendVerificationOtpEmail({
      email: user.email,
      fullName: user.fullName,
      otp,
      campusName: campusConfig.campusName
    });
  } catch (mailErr) {
    // Allow immediate retry if SMTP failed
    await User.updateOne({ _id: user._id }, { $unset: { emailOtpLastSentAt: '' } });
    return next(mailErr);
  }

  res.status(200).json({
    success: true,
    emailDelivered: true,
    cooldownSeconds: Math.ceil(OTP_CONFIG.RESEND_COOLDOWN_MS / 1000),
    message: 'A new 6-digit verification code has been sent to your email.'
  });
});

export const login = catchAsync(async (req, res, next) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    return next(new AppError('Please provide both email and password.', 400));
  }

  const user = await User.findOne({ email }).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    return next(new AppError('Invalid email or password.', 401));
  }

  if (!user.isActive) {
    return next(new AppError('Your account has been suspended. Please contact an administrator.', 401));
  }

  if (!user.isEmailVerified) {
    return res.status(403).json({
      success: false,
      requiresVerification: true,
      email: user.email,
      message: 'Please verify your email address with the 6-digit OTP before logging in.'
    });
  }

  const rawRefreshToken = generateRefreshToken();
  const [session, capabilities] = await Promise.all([
    createSession(user._id, rawRefreshToken, req),
    getUserCapabilities(user)
  ]);
  const accessToken = generateAccessToken(user, session._id);

  setRefreshTokenCookie(res, rawRefreshToken);

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: {
      user: formatUserResponse(user, capabilities),
      accessToken
    }
  });
});

export const refreshToken = catchAsync(async (req, res) => {
  const oldRawToken = req.cookies.refreshToken;
  const { accessToken, refreshToken: newRawToken, user } = await rotateRefreshToken(oldRawToken, req);
  const capabilities = await getUserCapabilities(user);

  setRefreshTokenCookie(res, newRawToken);

  res.status(200).json({
    success: true,
    message: 'Token refreshed successfully',
    data: {
      accessToken,
      user: formatUserResponse(user, capabilities)
    }
  });
});

export const logout = catchAsync(async (req, res) => {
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
  const capabilities = await getUserCapabilities(req.user);
  res.status(200).json({
    success: true,
    data: {
      user: formatUserResponse(req.user, capabilities)
    }
  });
});

export const changePassword = catchAsync(async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return next(new AppError('Current and new password are required.', 400));
  }

  const policyErr = validatePasswordPolicy(newPassword);
  if (policyErr) {
    return next(new AppError(policyErr, 400));
  }

  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(currentPassword))) {
    return next(new AppError('Current password is incorrect.', 400));
  }

  user.password = newPassword;
  await user.save({ validateModifiedOnly: true });

  await revokeAllUserSessions(user._id);
  clearRefreshTokenCookie(res);

  res.status(200).json({
    success: true,
    message: 'Password changed successfully. Please log in again.'
  });
});

export const forgotPassword = catchAsync(async (req, res, next) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || !EMAIL_REGEX.test(email)) {
    return next(new AppError('Please provide a valid registered email address.', 400));
  }

  const user = await User.findOne({ email }).select(
    '+passwordResetOtpLastSentAt +passwordResetOtpResendCount'
  );

  // Generic security response if user not found or suspended (prevents account enumeration)
  if (!user || !user.isActive) {
    return res.status(200).json({
      success: true,
      emailDelivered: true,
      message: 'If an account exists with that email, a 6-digit verification code has been dispatched.'
    });
  }

  // 60-second cooldown check
  const now = Date.now();
  if (user.passwordResetOtpLastSentAt) {
    const elapsedMs = now - new Date(user.passwordResetOtpLastSentAt).getTime();
    if (elapsedMs < OTP_CONFIG.RESEND_COOLDOWN_MS) {
      const retryAfterSeconds = Math.ceil((OTP_CONFIG.RESEND_COOLDOWN_MS - elapsedMs) / 1000);
      const err = new AppError(`Please wait ${retryAfterSeconds} seconds before requesting another code.`, 429);
      err.retryAfterSeconds = retryAfterSeconds;
      return next(err);
    }
  }

  const campusConfig = await getOrCreateCampusConfig();
  const otp = generateSixDigitOtp();
  const challengeId = crypto.randomBytes(16).toString('hex');
  const digest = computePasswordResetOtpDigest({
    userId: user._id,
    email: user.email,
    challengeId,
    otp
  });

  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        passwordResetOtpChallengeId: challengeId,
        passwordResetOtpDigest: digest,
        passwordResetOtpExpires: new Date(now + OTP_CONFIG.EXPIRES_IN_MS), // 5 min
        passwordResetOtpAttempts: 0,
        passwordResetOtpLastSentAt: new Date(now)
      },
      $unset: {
        passwordResetAuthToken: '',
        passwordResetAuthExpires: ''
      }
    }
  );

  try {
    await sendPasswordResetOtpEmail({
      email: user.email,
      fullName: user.fullName,
      otp,
      campusName: campusConfig.campusName
    });
  } catch (mailErr) {
    await User.updateOne({ _id: user._id }, { $unset: { passwordResetOtpLastSentAt: '' } });
    return next(mailErr);
  }

  res.status(200).json({
    success: true,
    emailDelivered: true,
    cooldownSeconds: Math.ceil(OTP_CONFIG.RESEND_COOLDOWN_MS / 1000),
    message: 'If an account exists with that email, a 6-digit verification code has been dispatched.'
  });
});

export const verifyPasswordResetOtp = catchAsync(async (req, res, next) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';

  if (!email || !EMAIL_REGEX.test(email)) {
    return next(new AppError('A valid email address is required.', 400));
  }

  if (!/^\d{6}$/.test(otp)) {
    return next(new AppError('Please enter a valid 6-digit numeric OTP.', 400));
  }

  const user = await User.findOne({ email }).select(
    '+passwordResetOtpDigest +passwordResetOtpChallengeId +passwordResetOtpExpires +passwordResetOtpAttempts'
  );

  if (!user || !user.isActive || !user.passwordResetOtpDigest || !user.passwordResetOtpChallengeId || !user.passwordResetOtpExpires) {
    return next(new AppError('No active password reset code found. Please request a new code.', 400));
  }

  if (new Date() > new Date(user.passwordResetOtpExpires)) {
    await User.updateOne(
      { _id: user._id },
      { $unset: { passwordResetOtpDigest: '', passwordResetOtpChallengeId: '', passwordResetOtpExpires: '', passwordResetOtpAttempts: '' } }
    );
    return next(new AppError('This verification code has expired (5-minute limit). Please request a new code.', 400));
  }

  if ((user.passwordResetOtpAttempts || 0) >= OTP_CONFIG.MAX_ATTEMPTS) {
    await User.updateOne(
      { _id: user._id },
      { $unset: { passwordResetOtpDigest: '', passwordResetOtpChallengeId: '', passwordResetOtpExpires: '' } }
    );
    return next(new AppError('Maximum verification attempts exceeded. Please request a new code.', 400));
  }

  const expectedDigest = computePasswordResetOtpDigest({
    userId: user._id,
    email: user.email,
    challengeId: user.passwordResetOtpChallengeId,
    otp
  });

  if (!timingSafeDigestEqual(user.passwordResetOtpDigest, expectedDigest)) {
    const incremented = await User.findOneAndUpdate(
      {
        _id: user._id,
        passwordResetOtpChallengeId: user.passwordResetOtpChallengeId
      },
      { $inc: { passwordResetOtpAttempts: 1 } },
      { returnDocument: 'after' }
    ).select('+passwordResetOtpAttempts');

    const attempts = incremented?.passwordResetOtpAttempts || (user.passwordResetOtpAttempts || 0) + 1;
    if (attempts >= OTP_CONFIG.MAX_ATTEMPTS) {
      await User.updateOne(
        { _id: user._id },
        { $unset: { passwordResetOtpDigest: '', passwordResetOtpChallengeId: '', passwordResetOtpExpires: '' } }
      );
      return next(new AppError('Incorrect verification code. Maximum attempts exceeded — please request a new code.', 400));
    }

    const remaining = OTP_CONFIG.MAX_ATTEMPTS - attempts;
    return next(new AppError(`Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`, 400));
  }

  // Atomically consume the OTP challenge and issue a single-use purpose-bound reset authorization (GC-008)
  const resetAuthToken = crypto.randomBytes(32).toString('hex');
  const hashedAuthToken = hashToken(resetAuthToken);

  const consumed = await User.findOneAndUpdate(
    {
      _id: user._id,
      isActive: true,
      passwordResetOtpChallengeId: user.passwordResetOtpChallengeId,
      passwordResetOtpDigest: expectedDigest,
      passwordResetOtpExpires: { $gt: new Date() },
      passwordResetOtpAttempts: { $lt: OTP_CONFIG.MAX_ATTEMPTS }
    },
    {
      $set: {
        passwordResetAuthToken: hashedAuthToken,
        passwordResetAuthExpires: new Date(Date.now() + 15 * 60 * 1000)
      },
      $unset: {
        passwordResetOtpDigest: '',
        passwordResetOtpChallengeId: '',
        passwordResetOtpExpires: '',
        passwordResetOtpAttempts: ''
      }
    },
    { returnDocument: 'after' }
  );

  if (!consumed) {
    return next(new AppError('Verification code has already been consumed, expired, or superseded.', 409));
  }

  res.status(200).json({
    success: true,
    resetAuthToken,
    message: 'Verification code confirmed. You may now choose a new password.'
  });
});

export const resetPassword = catchAsync(async (req, res, next) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const resetAuthToken = typeof req.body?.resetAuthToken === 'string' ? req.body.resetAuthToken : (typeof req.body?.token === 'string' ? req.body.token : '');
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  if (!email || !resetAuthToken || !newPassword) {
    return next(new AppError('Email, reset authorization token, and new password are required.', 400));
  }

  if (confirmPassword && newPassword !== confirmPassword) {
    return next(new AppError('Password confirmation does not match.', 400));
  }

  const policyErr = validatePasswordPolicy(newPassword);
  if (policyErr) {
    return next(new AppError(policyErr, 400));
  }

  // Atomically consume reset authorization and replace password (GC-008)
  const hashedAuthToken = hashToken(resetAuthToken);
  const hashedPassword = await bcrypt.hash(newPassword, 10);

  const user = await User.findOneAndUpdate(
    {
      email,
      isActive: true,
      passwordResetAuthToken: hashedAuthToken,
      passwordResetAuthExpires: { $gt: new Date() }
    },
    {
      $set: { password: hashedPassword },
      $unset: {
        passwordResetAuthToken: '',
        passwordResetAuthExpires: ''
      }
    },
    { returnDocument: 'after' }
  );

  if (!user) {
    return next(new AppError('Password reset authorization is invalid, expired, or has already been used.', 400));
  }

  await revokeAllUserSessions(user._id);
  clearRefreshTokenCookie(res);

  try {
    const campusConfig = await getOrCreateCampusConfig();
    await sendPasswordResetSuccessEmail({
      email: user.email,
      fullName: user.fullName,
      campusName: campusConfig.campusName
    });
  } catch {
    // Non-fatal if confirmation email delivery encounters error
  }

  res.status(200).json({
    success: true,
    message: 'Password reset successful. All active sessions have been revoked. Please sign in with your new password.'
  });
});
