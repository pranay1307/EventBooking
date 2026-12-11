import crypto from 'crypto';
import { config } from '../config/environment.js';

export const errorHandler = (err, req, res, next) => {
  const requestId = req.headers['x-request-id'] || crypto.randomUUID();
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';
  let isOperational = Boolean(err.isOperational);

  if (err.name === 'ValidationError') {
    statusCode = 400;
    isOperational = true;
    message = Object.values(err.errors).map((e) => e.message).join(', ');
  } else if (err.name === 'CastError') {
    statusCode = 400;
    isOperational = true;
    message = 'Invalid resource identifier.';
  } else if (err.code === 11000) {
    statusCode = 409;
    isOperational = true;
    const field = Object.keys(err.keyValue || {})[0] || 'Resource';
    message = `${field} already exists.`;
  } else if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    isOperational = true;
    message = 'Invalid authentication token.';
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    isOperational = true;
    message = 'Authentication token expired.';
  } else if (err.name === 'MulterError') {
    statusCode = 400;
    isOperational = true;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'Uploaded file exceeds the allowed size limit.' : 'Invalid file upload.';
  } else if (err.message === 'Blocked by CORS policy') {
    statusCode = 403;
    isOperational = true;
  }

  const isDev = config.nodeEnv === 'development';
  const isProd = config.nodeEnv === 'production';

  // Log full details server-side for correlation without exposing secrets to clients
  if (statusCode >= 500 || !isOperational) {
    console.error(`[API Error] requestId=${requestId} status=${statusCode} ${req.method} ${req.originalUrl}:`, err.message);
  }

  const safeMessage =
    isProd && (!isOperational || statusCode >= 500)
      ? 'An unexpected server error occurred. Please try again later.'
      : message;

  res.status(statusCode).json({
    success: false,
    message: safeMessage,
    requestId,
    ...(isDev && { stack: err.stack })
  });
};
