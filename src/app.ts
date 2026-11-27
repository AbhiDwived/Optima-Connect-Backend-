import cors, { CorsOptions } from 'cors';
import cookieParser from 'cookie-parser';
import cookieCsrf from './app/middlewares/cookieCsrf';
import { SID_COOKIE, csrfCookieDomain } from './app/utils/authCookies';
import express, { Application, NextFunction, Request, Response } from 'express';
import passport from 'passport';
import session from 'express-session';
import mongoose from 'mongoose';
import helmet from 'helmet';
import fs from 'fs';
import path from 'path';
import swaggerUi from 'swagger-ui-express';
import globalErrorHandler from './app/middlewares/globalErrorhandler';
import notFound from './app/middlewares/notFound';
import router from './app/routes';
import config from './app/config'; 
import './app/config/passport'; 
import { startMonthlyTaxReportJob } from './app/cron/monthlyTaxReport';
import { startShiprocketTrackingSyncJob } from './app/cron/shiprocketTrackingSync';
import { startCatalogIntegrityJob } from './app/cron/catalogIntegrityJob';
import { startDbBackupJob } from './app/cron/dbBackupJob';

import compression from 'compression';
import logger from './app/utils/logger';
import { httpCacheMiddleware } from './app/middlewares/httpCache';

const app: Application = express();

app.set('trust proxy', 1);

app.use(compression());

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

const allowedOrigins = [
  'https://www.optimaconnect.in',
  'https://optimaconnect.in',
  'http://localhost:3000', // Development frontend
  'http://localhost:3001', // Alternative development port
  'http://localhost:3100', // Local production/Lighthouse test port
  'http://127.0.0.1:3000',
  'http://127.0.0.1:3001',
  'http://127.0.0.1:3100',
];

const corsOptions: CorsOptions = {

  origin: (origin, callback) => {

    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
  exposedHeaders: ['X-CSRF-Token'],
};

const CORS_EXEMPT_PATHS = ['/api/payment/callback', '/api/payment/webhook'];
const openCorsOptions: CorsOptions = {
  origin: true,
  credentials: false,
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

app.use((req: Request, res: Response, next: NextFunction) => {
  const options = CORS_EXEMPT_PATHS.some((p) => req.path.startsWith(p)) ? openCorsOptions : corsOptions;
  cors(options)(req, res, next);
});

app.use(express.json({
  limit: '1mb',
  verify: (req: any, _res, buf) => {
    req.rawBody = buf;
  },
}));
app.use(express.urlencoded({
  limit: '1mb',
  extended: true,
  parameterLimit: 1000,
}));
app.use(cookieParser());
app.use((req: Request, res: Response, next: NextFunction) => {
  if (!req.cookies?.ig_sid && !req.cookies?.[SID_COOKIE]) {
    res.cookie(SID_COOKIE, crypto.randomUUID(), {
      secure: config.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      ...(csrfCookieDomain ? { domain: csrfCookieDomain } : {}),
      httpOnly: true,
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
  }
  next();
});
app.use(cookieCsrf);

app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    res.header('Access-Control-Allow-Origin', origin);
    res.header('Access-Control-Allow-Credentials', 'true');
  }
  res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-CSRF-Token');
  res.header('Access-Control-Expose-Headers', 'X-CSRF-Token');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

app.use(
  session({
    name: 'ig_sid',
    secret: config.session_secret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: config.NODE_ENV === 'production', // HTTPS only
      httpOnly: true,
      maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
      sameSite: 'lax',
      path: '/',
      ...(csrfCookieDomain ? { domain: csrfCookieDomain } : {}),
    },
  })
);

app.use(passport.initialize());
app.use(passport.session());

app.use(async (req: Request, res: Response, next: NextFunction) => {
  if (mongoose.connection.readyState !== 1) {
    logger.error('📡 Database connection is not ready. Current state:', mongoose.connection.readyState);
    return res.status(503).json({
      success: false,
      message: 'Service Temporarily Unavailable: Database connection is not established.',
      status: 'Disconnected'
    });
  }
  next();
});

app.use(httpCacheMiddleware);

app.use('/api', router);

let openapiSpec: object | null = null;
try {
  const openapiPath = path.join(__dirname, '..', 'docs', 'openapi.json');
  openapiSpec = JSON.parse(fs.readFileSync(openapiPath, 'utf-8'));
} catch (err) {
  logger.warn(
    '⚠️  API docs unavailable — docs/openapi.json not found or invalid. Run `npm run docs:generate`.',
    err instanceof Error ? err.message : err
  );
}
if (openapiSpec && config.NODE_ENV !== 'production') {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openapiSpec));
}

if ((process.env.NODE_APP_INSTANCE ?? '0') === '0') {
  if (config.NODE_ENV === 'production') {
    startMonthlyTaxReportJob();
    startShiprocketTrackingSyncJob();
    startCatalogIntegrityJob();
  }
  if (process.env.DB_BACKUP_ENABLED === "true") startDbBackupJob();
}

app.get('/', (req: Request, res: Response) => {
  res.json({
    message: '🚀 Deployment Successful!....',
    status: 'OK',
    timestamp: new Date().toISOString(),
    environment: config.NODE_ENV,
    database: mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected'
  });
});

app.get('/api/health', (req: Request, res: Response) => {
  res.json({
    status: 'OK',
    message: 'API is working properly',
    timestamp: new Date().toISOString(),
    database: mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected'
  });
});

app.use(globalErrorHandler);
app.use(notFound);

export default app;
