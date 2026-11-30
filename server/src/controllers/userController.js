import { User } from '../models/User.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

export const getProfile = catchAsync(async (req, res) => {
  const user = await User.findById(req.user._id);
  res.status(200).json({
    success: true,
    data: user
  });
});

export const updateProfile = catchAsync(async (req, res, next) => {
  const { fullName, phoneNumber, avatarUrl, year, section } = req.body;

  const user = await User.findById(req.user._id);
  if (!user) {
    return next(new AppError('User not found.', 404));
  }

  // Prevent mass-assignment: role, email, and isEmailVerified cannot be modified here
  if (fullName) user.fullName = fullName.trim();
  if (phoneNumber) user.phoneNumber = phoneNumber.trim();
  if (avatarUrl) user.avatarUrl = avatarUrl.trim();
  if (year && [1, 2, 3, 4].includes(Number(year))) user.year = Number(year);
  if (section) user.section = section.trim().toUpperCase();

  await user.save();

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully.',
    data: user
  });
});
