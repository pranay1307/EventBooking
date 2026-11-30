import nodemailer from 'nodemailer';
import { config } from '../config/environment.js';

let transporter = null;

const getTransporter = () => {
  if (!transporter && config.smtp.host && config.smtp.user) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      auth: {
        user: config.smtp.user,
        pass: config.smtp.pass
      }
    });
  }
  return transporter;
};

export const sendVerificationEmail = async (email, token) => {
  const verifyUrl = `${config.clientUrl}/verify-email?token=${token}`;

  if (config.nodeEnv !== 'production' || !config.smtp.host) {
    console.log(`\n=================================================`);
    console.log(`[Email Simulation] Verification for ${email}:`);
    console.log(`Token: ${token}`);
    console.log(`Link:  ${verifyUrl}`);
    console.log(`=================================================\n`);
    return true;
  }

  const mailer = getTransporter();
  if (mailer) {
    await mailer.sendMail({
      from: config.smtp.from,
      to: email,
      subject: `Verify your college email for ${config.campus.name}`,
      html: `
        <h2>Welcome to ${config.campus.name} EventNext</h2>
        <p>Please verify your email address to register for campus events:</p>
        <p><a href="${verifyUrl}">Click here to verify email</a></p>
        <p>Or use token: <strong>${token}</strong></p>
      `
    });
  }
  return true;
};

export const sendPasswordResetEmail = async (email, token) => {
  const resetUrl = `${config.clientUrl}/reset-password?token=${token}`;

  if (config.nodeEnv !== 'production' || !config.smtp.host) {
    console.log(`\n=================================================`);
    console.log(`[Email Simulation] Password Reset for ${email}:`);
    console.log(`Token: ${token}`);
    console.log(`Link:  ${resetUrl}`);
    console.log(`=================================================\n`);
    return true;
  }

  const mailer = getTransporter();
  if (mailer) {
    await mailer.sendMail({
      from: config.smtp.from,
      to: email,
      subject: 'EventNext Password Reset Request',
      html: `
        <h2>Password Reset Request</h2>
        <p>We received a request to reset your EventNext account password.</p>
        <p><a href="${resetUrl}">Click here to reset your password</a></p>
        <p>This link will expire in 1 hour. If you did not request this, please ignore this email.</p>
      `
    });
  }
  return true;
};
