import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import {getAllowedOrigins} from './config/env.js';

const app = express();

// Trust reverse proxy headers (Cloud Run / nginx / Vite proxy) for rate-limiting
app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: {policy: 'cross-origin'},
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        return callback(null, true);
      }
      const normalized = origin.trim().replace(/\/+$/, '').toLowerCase();
      const allowedOrigins = getAllowedOrigins().map((entry) =>
        entry.toLowerCase()
      );
      const isDevCloudRunPreview =
        process.env.NODE_ENV !== 'production' &&
        /^https:\/\/[a-z0-9-]+\.run\.app$/i.test(normalized);

      if (allowedOrigins.includes(normalized) || isDevCloudRunPreview) {
        return callback(null, true);
      }
      return callback(new Error('CORS origin not allowed'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  })
);

app.use(express.json({limit: '5mb'}));
app.use(express.urlencoded({extended: false, limit: '1mb'}));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    code: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many requests. Please slow down and try again.',
  },
});

app.use('/api', apiLimiter);

app.get('/api/health', (_req, res) => {
  res.status(200).json({
    ok: true,
    service: 'SidBoard API',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api', (_req, res) => {
  res.status(404).json({
    code: 'NOT_FOUND',
    message: 'API endpoint not found.',
  });
});

app.use((error, _req, res, _next) => {
  if (error?.message === 'CORS origin not allowed') {
    return res.status(403).json({
      code: 'CORS_FORBIDDEN',
      message: 'Origin is not permitted by CORS policy.',
    });
  }

  if (error?.type === 'entity.too.large') {
    return res.status(413).json({
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request payload exceeds maximum allowed size.',
    });
  }

  console.error('[Server Error]', error?.message || error);

  const isProd = process.env.NODE_ENV === 'production';
  return res.status(error?.status || 500).json({
    code: 'INTERNAL_ERROR',
    message: isProd
      ? 'An unexpected server error occurred.'
      : error?.message || 'An unexpected server error occurred.',
  });
});

export default app;
