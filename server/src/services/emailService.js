import nodemailer from 'nodemailer';
import { config } from '../config/environment.js';
import { AppError } from '../utils/appError.js';

let cachedTransporter = null;
let testTransportHandler = null;
export const capturedTestEmails = [];

/**
 * Allows automated integration tests to inspect outbound emails deterministically
 * without altering production SMTP behavior.
 */
export const setTestEmailHandler = (handler) => {
  testTransportHandler = handler;
};

export const clearCapturedTestEmails = () => {
  capturedTestEmails.length = 0;
};

const validateSmtpConfig = () => {
  const missing = [];
  if (!config.smtp.host) missing.push('SMTP_HOST');
  if (!config.smtp.port || Number.isNaN(config.smtp.port)) missing.push('SMTP_PORT');
  if (!config.smtp.user) missing.push('SMTP_USER');
  if (!config.smtp.pass) missing.push('SMTP_PASS');
  if (!config.smtp.from) missing.push('EMAIL_FROM');

  if (missing.length > 0) {
    throw new AppError(
      `SMTP email delivery is misconfigured. Missing environment keys: ${missing.join(', ')}.`,
      500
    );
  }
};

const getSmtpTransporter = () => {
  validateSmtpConfig();

  if (!cachedTransporter) {
    const isImplicitTls = config.smtp.port === 465;
    cachedTransporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: isImplicitTls, // true for 465, false for 587 (STARTTLS)
      requireTLS: config.smtp.port === 587,
      auth: {
        user: config.smtp.user,
        pass: config.smtp.pass
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000
    });
  }

  return cachedTransporter;
};

export const verifySmtpConnection = async () => {
  if (config.email.mode !== 'smtp') {
    return {
      mode: config.email.mode,
      verified: false,
      message: `EMAIL_MODE is set to "${config.email.mode}", not "smtp".`
    };
  }

  const transporter = getSmtpTransporter();
  try {
    await transporter.verify();
    return {
      mode: 'smtp',
      verified: true,
      host: config.smtp.host,
      port: config.smtp.port,
      user: config.smtp.user,
      from: config.smtp.from,
      message: 'SMTP connection and authentication verified successfully.'
    };
  } catch (err) {
    // Sanitize error so credentials are never printed
    const reason = err?.responseCode
      ? `SMTP error ${err.responseCode} (${err.code || 'AUTH/CONN'})`
      : err?.code || 'SMTP connection failed';
    throw new AppError(`SMTP verification failed: ${reason}. Check SMTP host, port, and App Password.`, 503);
  }
};

const dispatchMail = async ({ to, subject, html, text, meta = {} }) => {
  const mode = config.email.mode;

  // Test transport mode (strictly isolated to test runs / EMAIL_MODE=test)
  if (mode === 'test') {
    const entry = { to, subject, html, text, meta, sentAt: new Date() };
    capturedTestEmails.push(entry);
    if (testTransportHandler) {
      await testTransportHandler(entry);
    }
    return { accepted: [to], mode: 'test' };
  }

  // Explicitly configured development-only console mode (never silently replaces smtp!)
  if (mode === 'console') {
    if (config.nodeEnv === 'production') {
      throw new AppError('Console email simulation is prohibited in production.', 500);
    }
    console.log('\n=================================================');
    console.log(`[Email Console Mode] To: ${to}`);
    console.log(`Subject: ${subject}`);
    console.log(text || 'See HTML body.');
    console.log('=================================================\n');
    return { accepted: [to], mode: 'console' };
  }

  if (mode !== 'smtp') {
    throw new AppError(`Unsupported EMAIL_MODE "${mode}". Expected "smtp", "console", or "test".`, 500);
  }

  // Real SMTP Delivery (runs in development & production whenever EMAIL_MODE=smtp)
  const transporter = getSmtpTransporter();
  try {
    const info = await transporter.sendMail({
      from: config.smtp.from,
      to,
      subject,
      text,
      html
    });

    if (!info || !Array.isArray(info.accepted) || info.accepted.length === 0) {
      throw new AppError('SMTP server did not accept the recipient address for delivery.', 502);
    }

    return {
      accepted: info.accepted,
      rejected: info.rejected || [],
      messageId: info.messageId,
      mode: 'smtp'
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    const errorCode = err?.responseCode ? `SMTP ${err.responseCode}` : err?.code || 'DELIVERY_ERROR';
    console.error(`[Email Service] Delivery failure to ${to}: ${errorCode}`);
    throw new AppError(
      `Failed to send verification email (${errorCode}). Please try again or contact support.`,
      503
    );
  }
};

export const sendVerificationOtpEmail = async ({ email, fullName, otp, campusName }) => {
  const institution = campusName || config.campus.name;
  const firstName = (fullName || 'Student').split(' ')[0];

  const subject = `${otp} is your EventNext verification code`;
  const text = [
    `Hello ${firstName},`,
    '',
    `Your EventNext (${institution}) email verification code is: ${otp}`,
    '',
    'This 6-digit OTP expires in 5 minutes.',
    'Enter this code on the verification page to activate your student account.',
    '',
    'If you did not request this verification code, please ignore this email.'
  ].join('\n');

  const html = `
    <div style="font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 540px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; overflow: hidden;">
      <div style="background-color: #142B4A; padding: 20px 24px; color: #FFFFFF;">
        <h1 style="margin: 0; font-size: 18px; font-weight: 700; letter-spacing: -0.02em;">EventNext</h1>
        <p style="margin: 4px 0 0; font-size: 12px; color: #CBD5E1;">${institution} — Campus Event Portal</p>
      </div>
      <div style="padding: 24px; color: #1F2937;">
        <p style="margin: 0 0 12px; font-size: 14px;">Hello <strong>${firstName}</strong>,</p>
        <p style="margin: 0 0 18px; font-size: 13px; line-height: 1.6; color: #475569;">
          Use the six-digit verification code below to verify your email address and activate your EventNext account:
        </p>
        <div style="background-color: #F5F7FA; border: 1px solid #E2E8F0; border-radius: 10px; padding: 18px; text-align: center; margin: 0 0 18px;">
          <span style="display: inline-block; font-family: 'Courier New', monospace; font-size: 30px; font-weight: 800; letter-spacing: 8px; color: #142B4A;">${otp}</span>
        </div>
        <p style="margin: 0 0 12px; font-size: 12px; color: #B45309; font-weight: 600;">
          This code expires in 5 minutes and allows a maximum of 5 verification attempts.
        </p>
        <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #64748B;">
          Do not share this code with anyone. If you did not register for EventNext or request this verification, you can safely ignore this email.
        </p>
      </div>
      <div style="background-color: #F5F7FA; padding: 14px 24px; border-top: 1px solid #E2E8F0; font-size: 11px; color: #64748B;">
        Automated security message from EventNext (${institution}).
      </div>
    </div>
  `;

  return dispatchMail({
    to: email,
    subject,
    text,
    html,
    meta: { type: 'EMAIL_OTP', otp: config.email.mode === 'test' ? otp : undefined }
  });
};

export const sendPasswordResetEmail = async (email, token) => {
  const resetUrl = `${config.clientUrl}/reset-password?token=${token}`;
  const subject = 'EventNext Password Reset Request';
  const text = `We received a request to reset your EventNext account password. Open this link to reset your password (valid for 1 hour): ${resetUrl}. If you did not request this, ignore this email.`;
  const html = `
    <div style="font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 540px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; overflow: hidden;">
      <div style="background-color: #142B4A; padding: 20px 24px; color: #FFFFFF;">
        <h1 style="margin: 0; font-size: 18px; font-weight: 700;">EventNext</h1>
        <p style="margin: 4px 0 0; font-size: 12px; color: #CBD5E1;">Account Password Recovery</p>
      </div>
      <div style="padding: 24px; color: #1F2937;">
        <p style="margin: 0 0 14px; font-size: 13px; line-height: 1.6; color: #475569;">
          We received a request to reset your EventNext account password. Click the button below to choose a new password:
        </p>
        <div style="margin: 20px 0; text-align: center;">
          <a href="${resetUrl}" style="display: inline-block; background-color: #2563EB; color: #FFFFFF; text-decoration: none; padding: 10px 20px; border-radius: 8px; font-size: 13px; font-weight: 600;">Reset Password</a>
        </div>
        <p style="margin: 0 0 12px; font-size: 12px; color: #64748B;">
          This link expires in 1 hour. Once reset, all active sessions will be logged out for your security.
        </p>
        <p style="margin: 0; font-size: 12px; color: #64748B;">
          If you did not request a password reset, please ignore this email.
        </p>
      </div>
    </div>
  `;

  return dispatchMail({
    to: email,
    subject,
    text,
    html,
    meta: { type: 'PASSWORD_RESET', resetToken: config.email.mode === 'test' ? token : undefined }
  });
};
