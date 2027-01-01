const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const env = require('./config/env');
const { connectMongoDB, disconnectMongoDB, getMongoStatus } = require('./config/db');
const { initSQLite, closeSQLite, getSQLiteStatus } = require('./config/sqlite');
const { apiLimiter } = require('./middleware/rateLimiter');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const studentRoutes = require('./routes/studentRoutes');
const companyRoutes = require('./routes/companyRoutes');
const jobRoutes = require('./routes/jobRoutes');
const applicationRoutes = require('./routes/applicationRoutes');
const driveRoutes = require('./routes/driveRoutes');
const reportRoutes = require('./routes/reportRoutes');
const offerRoutes = require('./routes/offerRoutes');
const notificationRoutes = require('./routes/notificationRoutes');

function createApp() {
  const app = express();

  app.disable('x-powered-by');
  if (env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  // Security headers configured to allow our local frontend scripts/styles/SVG charts cleanly
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'", 'http://localhost:*', 'http://127.0.0.1:*'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  // CORS configuration (restrict dev origins to localhost/127.0.0.1 instead of wildcard)
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.CLIENT_ORIGINS.includes(origin)) {
          return callback(null, true);
        }
        if (env.NODE_ENV === 'development' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
          return callback(null, true);
        }
        if (process.env.VERCEL && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS policy.'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  // Logging & body parsing
  if (env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // Rate limiting on API routes
  app.use('/api', apiLimiter);

  // On Vercel serverless, lazily initialize SQLite (/tmp) and MongoDB Atlas before handling /api requests
  if (process.env.VERCEL) {
    let vercelInitPromise = null;
    app.use('/api', async (_req, res, next) => {
      if (getMongoStatus().connected && getSQLiteStatus().connected) {
        return next();
      }
      try {
        if (!vercelInitPromise) {
          vercelInitPromise = (async () => {
            await initSQLite();
            if (!env.MONGODB_URL) {
              throw new Error('MONGODB_URL environment variable is not set in Vercel Project Settings.');
            }
            if (!env.SECRET_KEY || env.SECRET_KEY.length < 16) {
              throw new Error('SECRET_KEY environment variable is not set in Vercel Project Settings (minimum 16 characters).');
            }
            await connectMongoDB();
          })().finally(() => {
            vercelInitPromise = null;
          });
        }
        await vercelInitPromise;
        return next();
      } catch (err) {
        console.error('[Vercel] DB init failed:', err.message);
        return res.status(503).json({
          success: false,
          message: `Backend database unavailable: ${err.message}`,
          hint: 'Set MONGODB_URL and SECRET_KEY in Vercel Project Settings -> Environment Variables and allow 0.0.0.0/0 in MongoDB Atlas Network Access.',
        });
      }
    });
  }

  // Health endpoint showing status of both MongoDB & SQLite
  app.get('/api/health', (_req, res) => {
    const mongo = getMongoStatus();
    const sqlite = getSQLiteStatus();
    const healthy = mongo.connected && sqlite.connected;
    return res.status(healthy ? 200 : 503).json({
      success: healthy,
      status: healthy ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      databases: {
        mongodb: mongo,
        sqlite,
      },
    });
  });

  // Mount REST API routes
  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/students', studentRoutes);
  app.use('/api/companies', companyRoutes);
  app.use('/api/jobs', jobRoutes);
  app.use('/api/applications', applicationRoutes);
  app.use('/api/drives', driveRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/offers', offerRoutes);
  app.use('/api/notifications', notificationRoutes);

  // Unknown API routes return consistent JSON 404
  app.use('/api/*', notFoundHandler);

  // Serve frontend static assets cleanly (note: uploads/resumes is NEVER mounted publicly!)
  if (fs.existsSync(env.FRONTEND_DIR)) {
    app.use(express.static(env.FRONTEND_DIR));
    app.get('/', (_req, res) => {
      res.sendFile(path.join(env.FRONTEND_DIR, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.json({
        success: true,
        message: 'College Placement Management System API is running.',
        docs: '/api/health',
      });
    });
  }

  // Fallback error handlers
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

async function startServer() {
  try {
    if (!env.SECRET_KEY || env.SECRET_KEY.length < 16) {
      throw new Error('SECRET_KEY is missing or too short (minimum 16 characters). Check backend/.env.');
    }
    if (!env.MONGODB_URL) {
      throw new Error('MONGODB_URL is missing. Check backend/.env.');
    }
    await initSQLite();
    await connectMongoDB();

    const app = createApp();
    const server = app.listen(env.PORT, () => {
      console.log('======================================================');
      console.log(` College Placement Management System running`);
      console.log(` Portal URL : http://localhost:${env.PORT}`);
      console.log(` API Base   : http://localhost:${env.PORT}/api`);
      console.log(` Health     : http://localhost:${env.PORT}/api/health`);
      console.log('======================================================');
    });

    const shutdown = async (signal) => {
      console.log(`\n[Server] Received ${signal}. Shutting down gracefully...`);
      server.close(async () => {
        await Promise.allSettled([disconnectMongoDB(), closeSQLite()]);
        console.log('[Server] Closed all connections cleanly.');
        process.exit(0);
      });
      setTimeout(() => process.exit(1), 8000).unref();
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    return server;
  } catch (err) {
    console.error('[StartupError] Failed to start server:', err.message);
    if (err.message.includes('ECONNREFUSED') || err.message.includes('connect')) {
      console.error(
        '\n[Tip] MongoDB is not reachable at MONGODB_URL. Please check your MongoDB Atlas URI and IP whitelist in backend/.env.\nSee README.md for step-by-step setup instructions.'
      );
    }
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

const exportedApp = process.env.VERCEL ? createApp() : {};
exportedApp.createApp = createApp;
exportedApp.startServer = startServer;

module.exports = exportedApp;
