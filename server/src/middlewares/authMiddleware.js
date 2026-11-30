import jwt from 'jsonwebtoken';
import { config } from '../config/environment.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

export const verifyToken = catchAsync(async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return next(new AppError('You are not logged in. Please provide an access token.', 401));
  }

  const decoded = jwt.verify(token, config.jwt.accessSecret);

  // Fetch current state from DB to immediately enforce role changes & account suspensions
  const currentUser = await User.findById(decoded.id).select('role isActive isEmailVerified fullName email department');
  if (!currentUser) {
    return next(new AppError('The user belonging to this token no longer exists.', 401));
  }

  if (!currentUser.isActive) {
    return next(new AppError('Your account has been deactivated. Please contact an administrator.', 401));
  }

  req.user = currentUser;
  next();
});

export const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(new AppError(`Access denied. Role "${req.user.role}" is not authorized for this resource.`, 403));
    }
    next();
  };
};

export const requireVerifiedEmail = (req, res, next) => {
  if (!req.user.isEmailVerified) {
    return next(new AppError('College email verification required to access this resource.', 403));
  }
  next();
};
