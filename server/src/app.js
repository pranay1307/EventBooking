import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { config } from './config/environment.js';
import { apiLimiter } from './middlewares/rateLimiter.js';
import { errorHandler } from './middlewares/errorMiddleware.js';
import { verifyCsrfHeader } from './middlewares/csrfMiddleware.js';
import routes from './routes/index.js';

const app = express();

// Security HTTP headers
app.use(helmet());

// Cross-Origin Resource Sharing with explicit origin allowlist
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (such as same-origin proxy, mobile apps, or curl in tests)
      if (!origin || config.corsAllowedOrigins.includes(origin) || origin === config.clientUrl) {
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
