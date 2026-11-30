import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from server directory when not running in isolated test mode with explicit overrides
if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: path.resolve(__dirname, '../../.env') });
  dotenv.config();
}

export const parseDurationToMs = (durationStr, fallbackMs = 7 * 24 * 60 * 60 * 1000) => {
  if (!durationStr || typeof durationStr !== 'string') return fallbackMs;
  const match = durationStr.trim().match(/^(\d+)([smhd])$/i);
  if (!match) return fallbackMs;
  const value = parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000
  };
  return value * (multipliers[unit] || 1000);
};

const getRequiredEnv = (keys, label) => {
  for (const key of keys) {
    if (process.env[key] && process.env[key].trim().length > 0) {
      return process.env[key].trim();
    }
  }
  throw new Error(`[Configuration Error] Missing required environment variable: ${label} (${keys.join(' or ')})`);
};

const nodeEnv = (process.env.NODE_ENV || 'development').trim();
const refreshExpiresInStr =
  process.env.REFRESH_TOKEN_EXPIRES_IN?.trim() ||
  process.env.JWT_REFRESH_EXPIRES_IN?.trim() ||
  '7d';

const emailMode = (
  process.env.EMAIL_MODE ||
  (nodeEnv === 'test' ? 'test' : nodeEnv === 'production' ? 'smtp' : 'smtp')
).trim().toLowerCase();

export const config = {
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv,
  clientUrl: (process.env.CLIENT_URL || 'http://localhost:5173').trim(),
  corsAllowedOrigins: (
    process.env.CORS_ALLOWED_ORIGINS ||
    process.env.CLIENT_URL ||
    'http://localhost:5173'
  )
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  mongoUri: getRequiredEnv(['MONGO_URI'], 'MongoDB connection string'),

  jwt: {
    accessSecret: getRequiredEnv(['JWT_ACCESS_SECRET'], 'JWT access secret'),
    accessExpiresIn: (process.env.JWT_ACCESS_EXPIRES_IN || '15m').trim(),
    refreshExpiresIn: refreshExpiresInStr,
    refreshExpiresInMs: parseDurationToMs(refreshExpiresInStr, 7 * 24 * 60 * 60 * 1000),
    qrSecret: getRequiredEnv(['QR_SIGNING_SECRET', 'QR_SECRET'], 'QR HMAC signing secret'),
    otpSecret: getRequiredEnv(['OTP_SECRET'], 'OTP HMAC secret')
  },

  campus: {
    name: (process.env.CAMPUS_NAME || 'KIET Group of Institutions').trim(),
    allowedEmailDomains: (process.env.ALLOWED_EMAIL_DOMAINS || 'kiet.edu,gmail.com')
      .split(',')
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean),
    ticketPrefix: (process.env.TICKET_PREFIX || 'EVN').trim().toUpperCase()
  },

  email: {
    mode: emailMode // 'smtp' | 'console' | 'test'
  },

  smtp: {
    host: (process.env.SMTP_HOST || '').trim(),
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    user: (process.env.SMTP_USER || '').trim(),
    pass: (process.env.SMTP_HOST || '').includes('gmail')
      ? (process.env.SMTP_PASS || '').replace(/\s+/g, '').trim()
      : (process.env.SMTP_PASS || '').trim(),
    from: (() => {
      const raw = (process.env.EMAIL_FROM || '').trim();
      const user = (process.env.SMTP_USER || '').trim();
      if (!raw) return user ? `EventNest <${user}>` : 'EventNest <noreply@EventNest.edu>';
      if (raw.includes('<') && raw.includes('>')) return raw;
      const parts = raw.split(/\s+/);
      const emailPart = parts.find((p) => p.includes('@')) || user;
      const namePart = parts.filter((p) => p !== emailPart).join(' ') || 'EventNest';
      return `"${namePart}" <${emailPart}>`;
    })()
  },

  cloudinary: {
    cloudName: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
    apiKey: (process.env.CLOUDINARY_API_KEY || '').trim(),
    apiSecret: (process.env.CLOUDINARY_API_SECRET || '').trim()
  },

  adminSeed: {
    name: (process.env.ADMIN_NAME || 'Super Admin').trim(),
    email: (process.env.ADMIN_EMAIL || '').trim(),
    password: (process.env.ADMIN_PASSWORD || '').trim(),
    department: (process.env.ADMIN_DEPARTMENT || 'Administration').trim()
  }
};
