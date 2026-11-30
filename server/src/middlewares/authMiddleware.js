import jwt from 'jsonwebtoken';
import { config } from '../config/environment.js';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { AppError } from '../utils/appError.js';
import { catchAsync } from '../utils/catchAsync.js';

export const verifyToken = catchAsync(async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return next(new AppError('You are not logged in. Please provide an access token.', 401));
  }

  const decoded = jwt.verify(token, config.jwt.accessSecret);

  if (!decoded?.id || !decoded?.sid) {
    return next(new AppError('Invalid access token format. Please log in again.', 401));
  }

  // Enforce session validity immediately (supports logout, password reset, and suspension revocation)
  const [activeSession, currentUser] = await Promise.all([
    Session.findOne({
      _id: decoded.sid,
      userId: decoded.id,
      isRevoked: false,
      expiresAt: { $gt: new Date() }
    }),
    User.findById(decoded.id).select(
      'role isActive isEmailVerified fullName email department universityRollNo year section phoneNumber avatarUrl'
    )
  ]);

  if (!activeSession) {
    return next(new AppError('Your session has been revoked or expired. Please log in again.', 401));
  }

  if (!currentUser) {
    return next(new AppError('The user belonging to this token no longer exists.', 401));
  }

  if (!currentUser.isActive) {
    return next(new AppError('Your account has been deactivated. Please contact an administrator.', 401));
  }

  if (!currentUser.isEmailVerified) {
    return next(new AppError('Please verify your college email address before accessing protected resources.', 403));
  }

  req.user = currentUser;
  req.sessionId = activeSession._id;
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
