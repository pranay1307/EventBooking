import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load MONGO_URI from server/.env without modifying it, then isolate test runtime mode
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

process.env.NODE_ENV = 'test';
process.env.EMAIL_MODE = 'test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test_access_secret_key_for_integration_suite_64_chars_long';
process.env.OTP_SECRET = process.env.OTP_SECRET || 'test_otp_hmac_secret_key_for_integration_suite';
process.env.QR_SIGNING_SECRET = process.env.QR_SIGNING_SECRET || process.env.QR_SECRET || 'test_qr_hmac_secret_key_for_integration_suite';

const [{ default: app }, { config }, emailSvc] = await Promise.all([
  import('../../src/app.js'),
  import('../../src/config/environment.js'),
  import('../../src/services/emailService.js')
]);

export const TEST_DB_NAME = 'eventnext_integration_test';
export const { capturedTestEmails, clearCapturedTestEmails } = emailSvc;

let httpServer = null;
let baseUrl = '';

export const startTestServerAndDb = async () => {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SAFETY ABORT: Integration tests are forbidden in NODE_ENV=production.');
  }

  const testUri = process.env.MONGO_TEST_URI || process.env.MONGO_URI || config.mongoUri;
  if (!testUri) {
    throw new Error('SAFETY ABORT: MONGO_TEST_URI (or local dev MONGO_URI) is required for integration tests.');
  }

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(testUri, { dbName: TEST_DB_NAME });
  }

  if (mongoose.connection.name !== TEST_DB_NAME || mongoose.connection.name === 'eventnext') {
    throw new Error(
      `SAFETY ABORT: Connected DB "${mongoose.connection.name}" does not match isolated "${TEST_DB_NAME}".`
    );
  }

  if (!httpServer) {
    await new Promise((resolve) => {
      httpServer = app.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
        resolve();
      });
    });
  }

  return { baseUrl, db: mongoose.connection.db };
};

export const cleanTestDatabase = async () => {
  if (mongoose.connection.name !== TEST_DB_NAME) {
    throw new Error('SAFETY ABORT: Refusing to clean non-test database.');
  }
  const collections = await mongoose.connection.db.listCollections().toArray();
  for (const col of collections) {
    await mongoose.connection.db.collection(col.name).deleteMany({});
  }
  clearCapturedTestEmails();
};

export const stopTestServerAndDb = async () => {
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
    httpServer = null;
  }
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};

/**
 * Lightweight stateful cookie-aware HTTP client against the live Express server
 */
export class TestApiClient {
  constructor(url) {
    this.baseUrl = url;
    this.accessToken = null;
    this.cookies = new Map();
  }

  _buildCookieHeader() {
    if (this.cookies.size === 0) return '';
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  _captureCookies(res) {
    const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const rawCookie of setCookies) {
      const [pair] = rawCookie.split(';');
      const eqIdx = pair.indexOf('=');
      if (eqIdx > 0) {
        const name = pair.slice(0, eqIdx).trim();
        const val = pair.slice(eqIdx + 1).trim();
        if (!val || rawCookie.toLowerCase().includes('max-age=0')) {
          this.cookies.delete(name);
        } else {
          this.cookies.set(name, val);
        }
      }
    }
  }

  async request(method, routePath, { body, headers = {}, token } = {}) {
    const reqHeaders = {
      'Content-Type': 'application/json',
      'X-Client-App': 'EventNest',
      'X-Requested-With': 'XMLHttpRequest',
      ...headers
    };

    const bearer = token !== undefined ? token : this.accessToken;
    if (bearer) {
      reqHeaders.Authorization = `Bearer ${bearer}`;
    }

    const cookieHeader = this._buildCookieHeader();
    if (cookieHeader) {
      reqHeaders.Cookie = cookieHeader;
    }

    const res = await fetch(`${this.baseUrl}${routePath}`, {
      method,
      headers: reqHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });

    this._captureCookies(res);

    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : await res.text();
    return { status: res.status, headers: res.headers, data };
  }

  get(p, opts) {
    return this.request('GET', p, opts);
  }
  post(p, body, opts) {
    return this.request('POST', p, { ...opts, body });
  }
  put(p, body, opts) {
    return this.request('PUT', p, { ...opts, body });
  }
  patch(p, body, opts) {
    return this.request('PATCH', p, { ...opts, body });
  }
  delete(p, opts) {
    return this.request('DELETE', p, opts);
  }
}

export const extractOtpForEmail = (email) => {
  const matches = capturedTestEmails.filter(
    (e) => e.to.toLowerCase() === email.toLowerCase() && e.meta?.type === 'EMAIL_OTP'
  );
  const latest = matches[matches.length - 1];
  return latest?.meta?.otp || null;
};

export const extractPasswordResetOtpForEmail = (email) => {
  const matches = capturedTestEmails.filter(
    (e) => e.to.toLowerCase() === email.toLowerCase() && e.meta?.type === 'PASSWORD_RESET_OTP'
  );
  const latest = matches[matches.length - 1];
  return latest?.meta?.otp || null;
};

export const extractResetTokenForEmail = (email) => {
  const matches = capturedTestEmails.filter(
    (e) => e.to.toLowerCase() === email.toLowerCase() && e.meta?.type === 'PASSWORD_RESET'
  );
  const latest = matches[matches.length - 1];
  return latest?.meta?.resetToken || null;
};
