import { User } from '../models/User.js';
import { getOrCreateCampusConfig } from '../models/CampusConfig.js';
import { ROLES } from '../config/constants.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

const PHONE_REGEX = /^\d{10}$/;
const ROLL_REGEX = /^[A-Z0-9]{6,20}$/;

const SAFE_PROFILE_SELECT =
  'fullName email universityRollNo department year section phoneNumber avatarUrl role isEmailVerified isActive createdAt';

const serializeProfile = (user) => ({
  id: user._id,
  fullName: user.fullName,
  email: user.email,
  universityRollNo: user.universityRollNo || '',
  course: user.course || '',
  department: user.department,
  year: user.year || null,
  section: user.section || '',
  phoneNumber: user.phoneNumber || '',
  avatarUrl: user.avatarUrl,
  role: user.role,
  isEmailVerified: user.isEmailVerified,
  profileComplete:
    user.role === ROLES.ADMIN ||
    Boolean(user.fullName && user.email && user.universityRollNo && user.department && user.year && user.section && user.phoneNumber)
});

export const getProfile = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user._id).select(SAFE_PROFILE_SELECT);
  if (!user) {
    return next(new AppError('User not found.', 404));
  }

  res.status(200).json({
    success: true,
    data: serializeProfile(user)
  });
});

export const updateProfile = catchAsync(async (req, res, next) => {
  const { fullName, phoneNumber, avatarUrl, course, year, section, universityRollNo, department } = req.body;
  const user = await User.findById(req.user._id).select(SAFE_PROFILE_SELECT);
  if (!user) {
    return next(new AppError('User not found.', 404));
  }

  // Enforce strict separation between personal info and read-only academic identity
  if (user.role !== ROLES.ADMIN) {
    const attemptedAcademicChanges = [];
    if (course !== undefined && String(course).trim() !== (user.course || '')) {
      attemptedAcademicChanges.push('course');
    }
    if (department !== undefined && String(department).trim() !== (user.department || '')) {
      attemptedAcademicChanges.push('department');
    }
    if (year !== undefined && year !== '' && Number(year) !== Number(user.year)) {
      attemptedAcademicChanges.push('year');
    }
    if (section !== undefined && String(section).trim().toUpperCase() !== (user.section || '').toUpperCase()) {
      attemptedAcademicChanges.push('section');
    }
    if (
      universityRollNo !== undefined &&
      String(universityRollNo).trim().toUpperCase() !== (user.universityRollNo || '').toUpperCase()
    ) {
      attemptedAcademicChanges.push('universityRollNo');
    }

    if (attemptedAcademicChanges.length > 0) {
      return next(
        new AppError(
          'Academic identity fields (Program/Course, Department, Academic Year, Section, Roll Number) are read-only and can only be updated by Campus Administration.',
          403
        )
      );
    }
  }

  // Prevent mass-assignment: role, email, and isEmailVerified are never writable here
  if (fullName !== undefined) {
    const cleanName = String(fullName).trim();
    if (cleanName.length < 2 || cleanName.length > 100) {
      return next(new AppError('Full name must be between 2 and 100 characters.', 400));
    }
    user.fullName = cleanName;
  }

  if (phoneNumber !== undefined) {
    const cleanPhone = String(phoneNumber).replace(/\s+/g, '').trim();
    if (!PHONE_REGEX.test(cleanPhone)) {
      return next(new AppError('Phone number must be a valid 10-digit mobile number.', 400));
    }
    user.phoneNumber = cleanPhone;
  }

  if (avatarUrl !== undefined && String(avatarUrl).trim()) {
    const urlStr = String(avatarUrl).trim();
    if (!/^https?:\/\/.+/.test(urlStr)) {
      return next(new AppError('Avatar URL must be a valid HTTP/HTTPS link.', 400));
    }
    user.avatarUrl = urlStr;
  }

  await user.save({ validateModifiedOnly: true });

  res.status(200).json({
    success: true,
    message: 'Personal profile updated successfully.',
    data: serializeProfile(user)
  });
});
