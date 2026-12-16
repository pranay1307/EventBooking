import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config/environment.js';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { AppError } from '../utils/appError.js';

export const generateAccessToken = (user, sessionId) => {
  return jwt.sign(
    {
      id: user._id.toString(),
      sid: sessionId.toString(),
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
 * Creates a new active session record bound to a token family
 */
export const createSession = async (userId, rawRefreshToken, req, familyId = null) => {
  const hash = hashToken(rawRefreshToken);
  const ipAddress = req?.ip || req?.headers?.['x-forwarded-for'] || req?.socket?.remoteAddress || 'unknown';
  const userAgent = req?.headers?.['user-agent'] || 'unknown';

  const expiresAt = new Date(Date.now() + config.jwt.refreshExpiresInMs);

  return Session.create({
    userId,
    familyId: familyId || crypto.randomUUID(),
    refreshTokenHash: hash,
    ipAddress: Array.isArray(ipAddress) ? ipAddress[0] : ipAddress,
    userAgent,
    expiresAt
  });
};

/**
 * Concurrency-safe, atomic refresh token rotation with family reuse detection.
 */
export const rotateRefreshToken = async (oldRawToken, req) => {
  if (!oldRawToken) {
    throw new AppError('Refresh token required.', 401);
  }

  const oldHash = hashToken(oldRawToken);
  const now = new Date();

  // Atomically claim and consume the unrevoked, unconsumed session
  const claimedSession = await Session.findOneAndUpdate(
    {
      refreshTokenHash: oldHash,
      consumedAt: null,
      isRevoked: false,
      expiresAt: { $gt: now }
    },
    {
      $set: {
        consumedAt: now,
        isRevoked: true
      }
    },
    { returnDocument: 'after' }
  );

  if (!claimedSession) {
    // Investigate why the atomic claim failed
    const existingSession = await Session.findOne({ refreshTokenHash: oldHash });

    if (!existingSession) {
      throw new AppError('Invalid session. Please log in again.', 401);
    }

    if (now > new Date(existingSession.expiresAt)) {
      throw new AppError('Session has expired. Please log in again.', 401);
    }

    if (existingSession.consumedAt) {
      const elapsedMs = Date.now() - new Date(existingSession.consumedAt).getTime();
      // Grace window (5 seconds) prevents misclassifying concurrent browser requests as token theft
      if (elapsedMs <= 5000) {
        const retryErr = new AppError('Concurrent token refresh in progress. Please retry.', 409);
        retryErr.code = 'REFRESH_RACE_CONFLICT';
        throw retryErr;
      }

      // Replay detected outside grace window: revoke the entire session family / user sessions
      await Session.updateMany(
        { userId: existingSession.userId, familyId: existingSession.familyId },
        { $set: { isRevoked: true } }
      );
      throw new AppError(
        'Token reuse detected. This session family has been terminated for your security. Please log in again.',
        401
      );
    }

    if (existingSession.isRevoked) {
      throw new AppError('Session has been revoked. Please log in again.', 401);
    }

    throw new AppError('Session refresh denied. Please log in again.', 401);
  }

  // Verify user is still active & email verified
  const user = await User.findById(claimedSession.userId);
  if (!user || !user.isActive) {
    await revokeAllUserSessions(claimedSession.userId);
    throw new AppError('Account is inactive or no longer exists.', 401);
  }

  if (!user.isEmailVerified) {
    await revokeAllUserSessions(claimedSession.userId);
    throw new AppError('Email verification is required before maintaining an active session.', 403);
  }

  // Create new rotated session inside the same family
  const newRawRefreshToken = generateRefreshToken();
  const newSession = await createSession(user._id, newRawRefreshToken, req, claimedSession.familyId);
  const newAccessToken = generateAccessToken(user, newSession._id);

  return {
    accessToken: newAccessToken,
    refreshToken: newRawRefreshToken,
    session: newSession,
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
 * Revokes all sessions for a user (e.g., on password change, password reset, account suspension)
 */
export const revokeAllUserSessions = async (userId) => {
  await Session.updateMany({ userId, isRevoked: false }, { $set: { isRevoked: true } });
};

export const setRefreshTokenCookie = (res, rawRefreshToken) => {
  res.cookie('refreshToken', rawRefreshToken, {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: config.jwt.refreshExpiresInMs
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
