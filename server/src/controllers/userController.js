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
  const campusConfig = await getOrCreateCampusConfig();

  const user = await User.findById(req.user._id).select(SAFE_PROFILE_SELECT);
  if (!user) {
    return next(new AppError('User not found.', 404));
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

  const targetCourse = course !== undefined ? String(course).trim() : user.course || '';
  if (course !== undefined && targetCourse !== '') {
    if (Array.isArray(campusConfig.courses) && campusConfig.courses.length > 0 && !campusConfig.courses.includes(targetCourse)) {
      return next(new AppError('Please select a valid academic program/course.', 400));
    }
    user.course = targetCourse;
  }

  const courseRule =
    (user.course || targetCourse) && Array.isArray(campusConfig.academicStructure)
      ? campusConfig.academicStructure.find((r) => r.course === (user.course || targetCourse))
      : null;
  const validYears = courseRule?.academicYears?.length ? courseRule.academicYears : campusConfig.academicYears;
  const validSections = courseRule?.sections?.length ? courseRule.sections : campusConfig.sections;
  const validDepts = courseRule?.departments?.length ? courseRule.departments : campusConfig.departments;

  if (year !== undefined && year !== '') {
    const numericYear = Number(year);
    if (!validYears.includes(numericYear)) {
      return next(new AppError('Please select a valid academic year for your program.', 400));
    }
    user.year = numericYear;
  }

  if (section !== undefined && section !== '') {
    const cleanSection = String(section).trim().toUpperCase();
    if (!validSections.includes(cleanSection)) {
      return next(new AppError('Please select a valid section for your program.', 400));
    }
    user.section = cleanSection;
  }

  // One-time completion mechanism for legacy incomplete student records
  if (!user.universityRollNo && universityRollNo !== undefined && String(universityRollNo).trim()) {
    const cleanRoll = String(universityRollNo).trim().toUpperCase();
    if (!ROLL_REGEX.test(cleanRoll)) {
      return next(new AppError('University roll number must be 6-20 alphanumeric characters.', 400));
    }
    const existingRoll = await User.findOne({ universityRollNo: cleanRoll, _id: { $ne: user._id } });
    if (existingRoll) {
      return next(new AppError('This university roll number is already registered.', 409));
    }
    user.universityRollNo = cleanRoll;
  }

  if (department !== undefined && department !== '' && user.role !== ROLES.ADMIN) {
    if (!user.department && validDepts.includes(String(department).trim())) {
      user.department = String(department).trim();
    }
  }

  await user.save({ validateModifiedOnly: true });

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully.',
    data: serializeProfile(user)
  });
});
