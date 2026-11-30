import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config/environment.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/appError.js';

export const generateAccessToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      email: user.email,
      role: user.role,
      department: user.department
    },
    config.jwt.accessSecret,
    { expiresIn: config.jwt.accessExpiresIn }
  );
};

export const generateRefreshToken = () => {
  return crypto.randomBytes(40).toString('hex');
};

export const hashToken = (token) => {
  return crypto.createHash('sha256').update(token).digest('hex');
};

export const rotateRefreshToken = async (oldRawToken) => {
  if (!oldRawToken) {
    throw new AppError('Refresh token required.', 401);
  }

  const oldHash = hashToken(oldRawToken);
  const user = await User.findOne({ refreshTokenHash: oldHash }).select('+refreshTokenHash');

  if (!user) {
    throw new AppError('Invalid or expired session. Please log in again.', 401);
  }

  const newRawRefreshToken = generateRefreshToken();
  user.refreshTokenHash = hashToken(newRawRefreshToken);
  await user.save();

  const newAccessToken = generateAccessToken(user);

  return {
    accessToken: newAccessToken,
    refreshToken: newRawRefreshToken,
    user
  };
};

export const setRefreshTokenCookie = (res, rawRefreshToken) => {
  res.cookie('refreshToken', rawRefreshToken, {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
};

export const clearRefreshTokenCookie = (res) => {
  res.clearCookie('refreshToken', {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: 'lax',
    path: '/api/v1/auth'
  });
};
