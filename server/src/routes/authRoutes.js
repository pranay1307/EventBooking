import express from 'express';
import {
  register,
  verifyEmail,
  resendVerification,
  login,
  refreshToken,
  logout,
  getMe,
  changePassword,
  forgotPassword,
  verifyPasswordResetOtp,
  resetPassword
} from '../controllers/authController.js';
import { verifyToken } from '../middlewares/authMiddleware.js';
import {
  authLimiter,
  otpVerifyIpLimiter,
  otpVerifyAccountLimiter,
  otpResendLimiter
} from '../middlewares/rateLimiter.js';

const router = express.Router();

router.post('/register', authLimiter, register);
router.post('/verify-email', otpVerifyIpLimiter, otpVerifyAccountLimiter, verifyEmail);
router.post('/resend-verification', authLimiter, otpResendLimiter, resendVerification);
router.post('/login', authLimiter, login);
router.post('/refresh-token', refreshToken);
router.post('/logout', logout);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/verify-reset-otp', otpVerifyIpLimiter, otpVerifyAccountLimiter, verifyPasswordResetOtp);
router.post('/reset-password', authLimiter, resetPassword);

// Authenticated routes
router.get('/me', verifyToken, getMe);
router.put('/change-password', verifyToken, changePassword);

export default router;
