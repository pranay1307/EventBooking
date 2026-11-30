import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { config } from './config/environment.js';
import { apiLimiter } from './middlewares/rateLimiter.js';
import { errorHandler } from './middlewares/errorMiddleware.js';
import { verifyCsrfHeader } from './middlewares/csrfMiddleware.js';
import routes from './routes/index.js';

const sanitizeObject = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map(sanitizeObject);
  }
  const clean = {};
  for (const [key, val] of Object.entries(obj)) {
    // Strip MongoDB operators and dot-notation keys to prevent NoSQL operator injection
    if (key.startsWith('$') || key.includes('.')) {
      continue;
    }
    clean[key] = sanitizeObject(val);
  }
  return clean;
};

const noSqlSanitize = (req, res, next) => {
  if (req.body) req.body = sanitizeObject(req.body);
  if (req.query) req.query = sanitizeObject(req.query);
  if (req.params) req.params = sanitizeObject(req.params);
  next();
};

const app = express();

// Trust reverse proxy headers (Render / Vercel)
app.set('trust proxy', 1);

// Security HTTP headers
app.use(helmet());

// Helper for local development mobile/LAN testing (EN-006)
const isDevPrivateIpOrigin = (origin) => {
  if (config.nodeEnv !== 'development' || !origin) return false;
  return /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$/.test(
    origin
  );
};

// Cross-Origin Resource Sharing with explicit origin allowlist
app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        config.corsAllowedOrigins.includes(origin) ||
        origin === config.clientUrl ||
        isDevPrivateIpOrigin(origin)
      ) {
        callback(null, true);
      } else {
        callback(new Error('Blocked by CORS policy'));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Client-App']
  })
);

// Body and Cookie Parsers
app.use(express.json({ limit: '15kb' }));
app.use(express.urlencoded({ extended: true, limit: '15kb' }));
app.use(cookieParser());

// NoSQL operator sanitization
app.use(noSqlSanitize);

// CSRF Header Verification on state-changing API endpoints
app.use('/api/v1', verifyCsrfHeader);

// Global Rate Limiting
app.use('/api/v1', apiLimiter);

// API Routes
app.use('/api/v1', routes);

// 404 Catch-All
app.all('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Cannot ${req.method} ${req.originalUrl} on this server.`
  });
});

// Centralized Error Boundary
app.use(errorHandler);

export default app;
