import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config/environment.js';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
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

/**
 * Creates a new active session record
 */
export const createSession = async (userId, rawRefreshToken, req) => {
  const hash = hashToken(rawRefreshToken);
  const ipAddress = req.ip || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
  const userAgent = req.headers['user-agent'] || 'unknown';

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  return await Session.create({
    userId,
    refreshTokenHash: hash,
    ipAddress: Array.isArray(ipAddress) ? ipAddress[0] : ipAddress,
    userAgent,
    expiresAt
  });
};

/**
 * Rotates refresh token with reuse detection and grace window for concurrent requests
 */
export const rotateRefreshToken = async (oldRawToken, req) => {
  if (!oldRawToken) {
    throw new AppError('Refresh token required.', 401);
  }

  const oldHash = hashToken(oldRawToken);
  const session = await Session.findOne({ refreshTokenHash: oldHash });

  if (!session) {
    throw new AppError('Invalid session. Please log in again.', 401);
  }

  // Reuse Detection: If session was already consumed more than 15s ago, it indicates token theft!
  if (session.consumedAt) {
    const elapsedSeconds = (Date.now() - new Date(session.consumedAt).getTime()) / 1000;
    if (elapsedSeconds > 15) {
      // Revoke all sessions for this user due to suspected compromise
      await Session.updateMany({ userId: session.userId }, { isRevoked: true });
      throw new AppError('Suspicious activity detected. All active sessions have been terminated. Please log in again.', 401);
    }
  }

  if (session.isRevoked) {
    throw new AppError('Session has been revoked. Please log in again.', 401);
  }

  if (new Date() > new Date(session.expiresAt)) {
    throw new AppError('Session has expired. Please log in again.', 401);
  }

  // Verify user is still active
  const user = await User.findById(session.userId);
  if (!user || !user.isActive) {
    session.isRevoked = true;
    await session.save();
    throw new AppError('Account is inactive or no longer exists.', 401);
  }

  // Mark previous session consumed
  session.consumedAt = new Date();
  session.isRevoked = true;
  await session.save();

  // Create new rotated session
  const newRawRefreshToken = generateRefreshToken();
  await createSession(user._id, newRawRefreshToken, req);

  const newAccessToken = generateAccessToken(user);

  return {
    accessToken: newAccessToken,
    refreshToken: newRawRefreshToken,
    user
  };
};

/**
 * Revokes an individual session
 */
export const revokeSession = async (rawRefreshToken) => {
  if (!rawRefreshToken) return;
  const hash = hashToken(rawRefreshToken);
  await Session.findOneAndUpdate({ refreshTokenHash: hash }, { isRevoked: true });
};

/**
 * Revokes all sessions for a user (e.g. on password change, password reset, account suspension)
 */
export const revokeAllUserSessions = async (userId) => {
  await Session.updateMany({ userId, isRevoked: false }, { isRevoked: true });
};

export const setRefreshTokenCookie = (res, rawRefreshToken) => {
  res.cookie('refreshToken', rawRefreshToken, {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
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
