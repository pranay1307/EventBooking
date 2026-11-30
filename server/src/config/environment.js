import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/eventnext',

  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'dev_jwt_access_secret_key_change_in_production_min_64_chars',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev_jwt_refresh_secret_key_change_in_production_min_64_chars',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
    qrSecret: process.env.QR_SECRET || 'dev_qr_signing_secret_key_change_in_production'
  },

  campus: {
    name: process.env.CAMPUS_NAME || 'KIET Group of Institutions',
    allowedEmailDomains: (process.env.ALLOWED_EMAIL_DOMAINS || 'kiet.edu,gmail.com')
      .split(',')
      .map(d => d.trim().toLowerCase())
  },

  smtp: {
    host: process.env.SMTP_HOST || '',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.EMAIL_FROM || 'EventNext <noreply@eventnext.edu>'
  },

  adminSeed: {
    name: process.env.ADMIN_NAME || 'Super Admin',
    email: process.env.ADMIN_EMAIL || 'admin.dsw@kiet.edu',
    password: process.env.ADMIN_PASSWORD || 'AdminSecure2026!',
    department: process.env.ADMIN_DEPARTMENT || 'Administration'
  }
};
