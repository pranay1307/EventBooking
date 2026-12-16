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

  const subject = `${otp} is your EventNest verification code`;
  const text = [
    `Hello ${firstName},`,
    '',
    `Your EventNest (${institution}) email verification code is: ${otp}`,
    '',
    'This 6-digit OTP expires in 5 minutes.',
    'Enter this code on the verification page to activate your student account.',
    '',
    'If you did not request this verification code, please ignore this email.'
  ].join('\n');

  const html = `
    <div style="font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 540px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; overflow: hidden;">
      <div style="background-color: #142B4A; padding: 20px 24px; color: #FFFFFF;">
        <h1 style="margin: 0; font-size: 18px; font-weight: 700; letter-spacing: -0.02em;">EventNest</h1>
        <p style="margin: 4px 0 0; font-size: 12px; color: #CBD5E1;">${institution} — Campus Event Portal</p>
      </div>
      <div style="padding: 24px; color: #1F2937;">
        <p style="margin: 0 0 12px; font-size: 14px;">Hello <strong>${firstName}</strong>,</p>
        <p style="margin: 0 0 18px; font-size: 13px; line-height: 1.6; color: #475569;">
          Use the six-digit verification code below to verify your email address and activate your EventNest account:
        </p>
        <div style="background-color: #F5F7FA; border: 1px solid #E2E8F0; border-radius: 10px; padding: 18px; text-align: center; margin: 0 0 18px;">
          <span style="display: inline-block; font-family: 'Courier New', monospace; font-size: 30px; font-weight: 800; letter-spacing: 8px; color: #142B4A;">${otp}</span>
        </div>
        <p style="margin: 0 0 12px; font-size: 12px; color: #B45309; font-weight: 600;">
          This code expires in 5 minutes and allows a maximum of 5 verification attempts.
        </p>
        <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #64748B;">
          Do not share this code with anyone. If you did not register for EventNest or request this verification, you can safely ignore this email.
        </p>
      </div>
      <div style="background-color: #F5F7FA; padding: 14px 24px; border-top: 1px solid #E2E8F0; font-size: 11px; color: #64748B;">
        Automated security message from EventNest (${institution}).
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

export const dispatchInvitationEmail = async ({
  email,
  fullName,
  clubName,
  designation,
  inviterName
}) => {
  const firstName = fullName ? fullName.split(' ')[0] : 'Student';
  const subject = `Invitation to join ${clubName} Organizing Team on EventNest`;
  const text = `Hello ${firstName},\n\nYou have been invited by ${inviterName} to join ${clubName} as a ${designation}.\n\nLog in to your EventNest dashboard to view and accept your invitation: ${config.clientUrl}/student/profile\n\nThis invitation expires in 48 hours.`;
  const html = `
    <div style="font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; overflow: hidden;">
      <div style="background-color: #142B4A; padding: 20px 24px; color: #FFFFFF;">
        <h1 style="margin: 0; font-size: 18px; font-weight: 700; letter-spacing: -0.02em;">EventNest</h1>
        <p style="margin: 4px 0 0; font-size: 12px; color: #CBD5E1;">Team Membership Invitation</p>
      </div>
      <div style="padding: 24px; color: #1F2937;">
        <p style="margin: 0 0 12px; font-size: 14px;">Hello <strong>${firstName}</strong>,</p>
        <p style="margin: 0 0 16px; font-size: 13px; line-height: 1.6; color: #475569;">
          <strong>${inviterName}</strong> has invited you to join the organizing team of <strong>${clubName}</strong> as a <strong>${designation}</strong>.
        </p>
        <div style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 16px; margin: 0 0 18px; text-align: center;">
          <a href="${config.clientUrl}/student/profile" style="display: inline-block; background-color: #142B4A; color: #FFFFFF; text-decoration: none; padding: 10px 22px; border-radius: 8px; font-size: 13px; font-weight: 600;">View & Accept Invitation</a>
        </div>
        <p style="margin: 0 0 10px; font-size: 12px; color: #B45309; font-weight: 600;">
          This invitation is single-use and expires in 48 hours.
        </p>
        <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #64748B;">
          If you believe this invitation was sent in error, you can simply decline it from your student dashboard.
        </p>
      </div>
      <div style="background-color: #F8FAFC; padding: 14px 24px; border-top: 1px solid #E2E8F0; font-size: 11px; color: #64748B;">
        Automated invitation from EventNest (${config.campus.name}).
      </div>
    </div>
  `;

  return dispatchMail({
    to: email,
    subject,
    text,
    html,
    meta: { type: 'TEAM_INVITATION', clubName, designation }
  });
};

export const sendPasswordResetOtpEmail = async ({ email, fullName, otp, campusName }) => {
  const firstName = fullName ? fullName.split(' ')[0] : 'Campus Member';
  const institution = campusName || config.campus.name;
  const subject = `${otp} is your EventNest password recovery code`;
  const text = `Hello ${firstName},\n\nYour 6-digit verification code to reset your EventNest account password is: ${otp}\n\nThis code expires in 5 minutes. If you did not request a password reset, please ignore this email.`;
  const html = `
    <div style="font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; overflow: hidden;">
      <div style="background-color: #142B4A; padding: 20px 24px; color: #FFFFFF;">
        <h1 style="margin: 0; font-size: 18px; font-weight: 700; letter-spacing: -0.02em;">EventNest</h1>
        <p style="margin: 4px 0 0; font-size: 12px; color: #CBD5E1;">${institution} — Security & Password Recovery</p>
      </div>
      <div style="padding: 24px; color: #1F2937;">
        <p style="margin: 0 0 12px; font-size: 14px;">Hello <strong>${firstName}</strong>,</p>
        <p style="margin: 0 0 18px; font-size: 13px; line-height: 1.6; color: #475569;">
          We received a request to reset your EventNest password. Use the single-use 6-digit recovery code below:
        </p>
        <div style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 18px; text-align: center; margin: 0 0 18px;">
          <span style="display: inline-block; font-family: 'Courier New', monospace; font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #142B4A;">${otp}</span>
        </div>
        <p style="margin: 0 0 12px; font-size: 12px; color: #B45309; font-weight: 600;">
          This code expires in 5 minutes and allows a maximum of 5 verification attempts.
        </p>
        <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #64748B;">
          If you did not request this code, your account remains secure and no action is required.
        </p>
      </div>
      <div style="background-color: #F8FAFC; padding: 14px 24px; border-top: 1px solid #E2E8F0; font-size: 11px; color: #64748B;">
        Automated security message from EventNest (${institution}).
      </div>
    </div>
  `;

  return dispatchMail({
    to: email,
    subject,
    text,
    html,
    meta: { type: 'PASSWORD_RESET_OTP', otp: config.email.mode === 'test' ? otp : undefined }
  });
};

export const sendPasswordResetSuccessEmail = async ({ email, fullName, campusName }) => {
  const firstName = fullName ? fullName.split(' ')[0] : 'Campus Member';
  const institution = campusName || config.campus.name;
  const subject = 'Your EventNest password was successfully changed';
  const text = `Hello ${firstName},\n\nYour EventNest password has been successfully updated. All active sessions have been revoked for your security.\n\nIf you did not make this change, please contact support immediately.`;
  const html = `
    <div style="font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; overflow: hidden;">
      <div style="background-color: #142B4A; padding: 20px 24px; color: #FFFFFF;">
        <h1 style="margin: 0; font-size: 18px; font-weight: 700;">EventNest</h1>
        <p style="margin: 4px 0 0; font-size: 12px; color: #CBD5E1;">Security Notification</p>
      </div>
      <div style="padding: 24px; color: #1F2937;">
        <p style="margin: 0 0 12px; font-size: 14px;">Hello <strong>${firstName}</strong>,</p>
        <p style="margin: 0 0 14px; font-size: 13px; line-height: 1.6; color: #475569;">
          Your EventNest account password was successfully reset on <strong>${new Date().toUTCString()}</strong>.
        </p>
        <p style="margin: 0 0 14px; font-size: 12px; line-height: 1.5; color: #64748B;">
          All active login sessions across your devices have been terminated for security. You can now sign in using your new credentials.
        </p>
        <p style="margin: 0; font-size: 12px; color: #DC2626; font-weight: 600;">
          If you did not authorize this change, please report this immediately to campus administration.
        </p>
      </div>
      <div style="background-color: #F8FAFC; padding: 14px 24px; border-top: 1px solid #E2E8F0; font-size: 11px; color: #64748B;">
        Automated security message from EventNest (${institution}).
      </div>
    </div>
  `;

  return dispatchMail({
    to: email,
    subject,
    text,
    html,
    meta: { type: 'PASSWORD_RESET_SUCCESS' }
  });
};

export const sendPasswordResetEmail = async (email, token) => {
  const resetUrl = `${config.clientUrl}/reset-password?token=${token}`;
  const subject = 'EventNest Password Reset Request';
  const text = `We received a request to reset your EventNest account password. Open this link to reset your password (valid for 1 hour): ${resetUrl}. If you did not request this, ignore this email.`;
  const html = `
    <div style="font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 540px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; overflow: hidden;">
      <div style="background-color: #142B4A; padding: 20px 24px; color: #FFFFFF;">
        <h1 style="margin: 0; font-size: 18px; font-weight: 700;">EventNest</h1>
        <p style="margin: 4px 0 0; font-size: 12px; color: #CBD5E1;">Account Password Recovery</p>
      </div>
      <div style="padding: 24px; color: #1F2937;">
        <p style="margin: 0 0 14px; font-size: 13px; line-height: 1.6; color: #475569;">
          We received a request to reset your EventNest account password. Click the button below to choose a new password:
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


/**
 * EN-F012: Account Suspension Email — sent when Admin suspends a user account.
 */
export const sendAccountSuspensionEmail = async ({ email, fullName, reason, campusName, supportEmail }) => {
  const firstName = fullName ? fullName.split(' ')[0] : 'Campus Member';
  const institution = campusName || config.campus.name;
  const support = supportEmail || 'support@institution.edu';
  const suspendedOn = new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' });

  const subject = `Important Notice: Your ${institution} EventNest Account Has Been Suspended`;
  const text = `Dear ${firstName}, your EventNest account associated with ${email} has been suspended by the academic administration. Reason: ${reason}. Date: ${suspendedOn}. For assistance, contact ${support}.`;

  const html = `
    <div style="font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; overflow: hidden;">
      <div style="background: #142B4A; padding: 28px 32px;">
        <span style="color: #FFFFFF; font-size: 20px; font-weight: 700; letter-spacing: -0.3px;">EventNest</span>
        <span style="color: #94A3B8; font-size: 14px; margin-left: 8px;">${institution}</span>
      </div>
      <div style="padding: 32px;">
        <div style="display: inline-block; background: #FEF2F2; border: 1px solid #FECACA; color: #B91C1C; padding: 6px 14px; border-radius: 6px; font-size: 12px; font-weight: 600; margin-bottom: 20px;">
          Account Suspended
        </div>
        <h2 style="margin: 0 0 8px; color: #0F172A; font-size: 20px; font-weight: 700;">Account Access Restricted</h2>
        <p style="margin: 0 0 20px; color: #475569; font-size: 15px; line-height: 1.6;">Dear ${firstName},</p>
        <p style="margin: 0 0 20px; color: #475569; font-size: 15px; line-height: 1.6;">
          Your EventNest portal account associated with <strong>${email}</strong> has been suspended by the academic administration effective <strong>${suspendedOn}</strong>.
        </p>
        <div style="background: #FFF7ED; border-left: 4px solid #F97316; border-radius: 4px; padding: 16px 20px; margin-bottom: 24px;">
          <p style="margin: 0 0 4px; color: #9A3412; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em;">Administrative Reason</p>
          <p style="margin: 0; color: #7C2D12; font-size: 15px; font-weight: 500;">${reason}</p>
        </div>
        <p style="margin: 0 0 20px; color: #475569; font-size: 14px; line-height: 1.6;">
          While your account is suspended, you will not be able to log in, register for events, or access any campus portal features. If you believe this action was taken in error or would like to appeal, please contact the Office of Student Affairs.
        </p>
        <div style="background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 16px 20px; margin-bottom: 24px;">
          <p style="margin: 0 0 4px; color: #64748B; font-size: 12px; font-weight: 600;">Support Contact</p>
          <a href="mailto:${support}" style="color: #142B4A; font-size: 14px; font-weight: 500;">${support}</a>
        </div>
      </div>
      <div style="padding: 20px 32px; background: #F8FAFC; border-top: 1px solid #E2E8F0;">
        <p style="margin: 0; color: #94A3B8; font-size: 12px; text-align: center;">
          © ${new Date().getFullYear()} ${institution} · EventNest Campus Event Management Portal
        </p>
      </div>
    </div>`;

  return dispatchMail({ to: email, subject, text, html, meta: { type: 'ACCOUNT_SUSPENDED' } });
};

/**
 * EN-F012: Account Reactivation Email — sent when Admin reactivates a suspended user account.
 */
export const sendAccountReactivationEmail = async ({ email, fullName, campusName, supportEmail }) => {
  const firstName = fullName ? fullName.split(' ')[0] : 'Campus Member';
  const institution = campusName || config.campus.name;
  const support = supportEmail || 'support@institution.edu';
  const reactivatedOn = new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' });

  const subject = `Your ${institution} EventNest Account Has Been Reactivated`;
  const text = `Dear ${firstName}, your EventNest account associated with ${email} has been reactivated on ${reactivatedOn}. You may now log in normally. For assistance, contact ${support}.`;

  const html = `
    <div style="font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; overflow: hidden;">
      <div style="background: #142B4A; padding: 28px 32px;">
        <span style="color: #FFFFFF; font-size: 20px; font-weight: 700; letter-spacing: -0.3px;">EventNest</span>
        <span style="color: #94A3B8; font-size: 14px; margin-left: 8px;">${institution}</span>
      </div>
      <div style="padding: 32px;">
        <div style="display: inline-block; background: #F0FDF4; border: 1px solid #BBF7D0; color: #15803D; padding: 6px 14px; border-radius: 6px; font-size: 12px; font-weight: 600; margin-bottom: 20px;">
          Account Reactivated
        </div>
        <h2 style="margin: 0 0 8px; color: #0F172A; font-size: 20px; font-weight: 700;">Welcome Back, ${firstName}!</h2>
        <p style="margin: 0 0 20px; color: #475569; font-size: 15px; line-height: 1.6;">
          Your EventNest portal account associated with <strong>${email}</strong> has been reactivated by the academic administration effective <strong>${reactivatedOn}</strong>.
        </p>
        <p style="margin: 0 0 24px; color: #475569; font-size: 15px; line-height: 1.6;">
          You may now log in normally and access all campus event features, register for events, and view your digital tickets.
        </p>
        <a href="${config.clientUrl}/login" style="display: inline-block; background: #142B4A; color: #FFFFFF; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-size: 14px; font-weight: 600; margin-bottom: 24px;">
          Log In to EventNest
        </a>
        <div style="background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 16px 20px;">
          <p style="margin: 0 0 4px; color: #64748B; font-size: 12px; font-weight: 600;">Need Help?</p>
          <a href="mailto:${support}" style="color: #142B4A; font-size: 14px; font-weight: 500;">${support}</a>
        </div>
      </div>
      <div style="padding: 20px 32px; background: #F8FAFC; border-top: 1px solid #E2E8F0;">
        <p style="margin: 0; color: #94A3B8; font-size: 12px; text-align: center;">
          © ${new Date().getFullYear()} ${institution} · EventNest Campus Event Management Portal
        </p>
      </div>
    </div>`;

  return dispatchMail({ to: email, subject, text, html, meta: { type: 'ACCOUNT_REACTIVATED' } });
};

/**
 * QA-019: Club Head Appointment Email — sent when Admin appoints a user as Club Head.
 */
export const dispatchClubHeadAppointmentEmail = async ({
  email,
  fullName,
  clubName,
  appointerName,
  campusName
}) => {
  const firstName = fullName ? fullName.split(' ')[0] : 'Campus Member';
  const institution = campusName || config.campus.name;
  const appointer = appointerName || 'Campus Administration';
  const dashboardUrl = `${config.clientUrl}/club-head/dashboard`;

  const subject = `Appointed as Club Head: ${clubName} — ${institution} EventNest`;
  const text = `Dear ${firstName}, you have been appointed by ${appointer} as a Club Head for ${clubName} on ${institution} EventNest. Access your Club Head workspace at ${dashboardUrl}.`;

  const html = `
    <div style="font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; overflow: hidden;">
      <div style="background: #142B4A; padding: 28px 32px;">
        <span style="color: #FFFFFF; font-size: 20px; font-weight: 700; letter-spacing: -0.3px;">EventNest</span>
        <span style="color: #94A3B8; font-size: 14px; margin-left: 8px;">${institution}</span>
      </div>
      <div style="padding: 32px;">
        <div style="display: inline-block; background: #EEF2FF; border: 1px solid #C7D2FE; color: #3730A3; padding: 6px 14px; border-radius: 6px; font-size: 12px; font-weight: 600; margin-bottom: 20px;">
          Club Leadership Appointment
        </div>
        <h2 style="margin: 0 0 8px; color: #0F172A; font-size: 20px; font-weight: 700;">Congratulations, ${firstName}!</h2>
        <p style="margin: 0 0 20px; color: #475569; font-size: 15px; line-height: 1.6;">
          <strong>${appointer}</strong> has appointed you as a <strong>Club Head</strong> for <strong>${clubName}</strong>. Your student portal capabilities remain active alongside your new club management workspace.
        </p>
        <a href="${dashboardUrl}" style="display: inline-block; background: #142B4A; color: #FFFFFF; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-size: 14px; font-weight: 600; margin-bottom: 20px;">
          Open Club Head Dashboard
        </a>
        <p style="margin: 0; color: #64748B; font-size: 12px; line-height: 1.5;">
          If the button does not work, copy and paste this URL into your browser:<br />
          <a href="${dashboardUrl}" style="color: #4F46E5;">${dashboardUrl}</a>
        </p>
      </div>
      <div style="padding: 20px 32px; background: #F8FAFC; border-top: 1px solid #E2E8F0;">
        <p style="margin: 0; color: #94A3B8; font-size: 12px; text-align: center;">
          © ${new Date().getFullYear()} ${institution} · EventNest Campus Event Management Portal
        </p>
      </div>
    </div>`;

  return dispatchMail({
    to: email,
    subject,
    text,
    html,
    meta: { type: 'CLUB_HEAD_APPOINTMENT', clubName }
  });
};

/**
 * Stage 5: Event Announcement Email — sent to eligible REGISTERED / ATTENDED participants.
 */
export const dispatchAnnouncementEmail = async ({
  email,
  fullName,
  eventTitle,
  announcementTitle,
  message,
  eventUrl,
  campusName
}) => {
  const firstName = fullName ? fullName.split(' ')[0] : 'Participant';
  const institution = campusName || config.campus.name;
  const targetUrl = eventUrl || `${config.clientUrl}/events`;

  const subject = `[${eventTitle}] ${announcementTitle} — EventNest`;
  const text = `Hi ${firstName},\n\nNew announcement for ${eventTitle}:\n${announcementTitle}\n\n${message}\n\nView event details: ${targetUrl}`;

  const html = `
    <div style="font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; overflow: hidden;">
      <div style="background: #142B4A; padding: 24px 32px;">
        <span style="color: #FFFFFF; font-size: 20px; font-weight: 700;">EventNest</span>
        <span style="color: #94A3B8; font-size: 13px; margin-left: 8px;">${institution}</span>
      </div>
      <div style="padding: 28px 32px;">
        <div style="display: inline-block; background: #EEF2FF; border: 1px solid #C7D2FE; color: #3730A3; padding: 4px 12px; border-radius: 6px; font-size: 11px; font-weight: 600; margin-bottom: 14px;">
          Event Announcement
        </div>
        <h2 style="margin: 0 0 6px; color: #0F172A; font-size: 18px; font-weight: 700;">${announcementTitle}</h2>
        <p style="margin: 0 0 16px; color: #64748B; font-size: 13px; font-weight: 600;">${eventTitle}</p>
        <p style="margin: 0 0 22px; color: #334155; font-size: 14px; line-height: 1.6; white-space: pre-line;">${message}</p>
        <a href="${targetUrl}" style="display: inline-block; background: #142B4A; color: #FFFFFF; padding: 10px 22px; border-radius: 8px; text-decoration: none; font-size: 13px; font-weight: 600;">
          View Event Details
        </a>
      </div>
      <div style="padding: 16px 32px; background: #F8FAFC; border-top: 1px solid #E2E8F0;">
        <p style="margin: 0; color: #94A3B8; font-size: 11px; text-align: center;">
          © ${new Date().getFullYear()} ${institution} · EventNest
        </p>
      </div>
    </div>`;

  return dispatchMail({
    to: email,
    subject,
    text,
    html,
    meta: { type: 'ANNOUNCEMENT', eventTitle, announcementTitle }
  });
};
