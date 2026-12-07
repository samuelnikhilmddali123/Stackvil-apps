import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { errorHandler } from './middleware/error.js';
import authRoutes from './routes/auth.js';
import categoriesRoutes from './routes/categories.js';
import softwareRoutes from './routes/software.js';
import downloadsRoutes from './routes/downloads.js';
import statsRoutes from './routes/stats.js';
import storageRoutes from './routes/storage.js';
import foldersRoutes from './routes/folders.js';

export function createApp(options = {}) {
  const { onRequestInit = null, getInitError = null } = options;
  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = env.clientUrl
    ? env.clientUrl.split(',').map((o) => o.trim()).filter(Boolean)
    : [];

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes('*')) {
          return callback(null, true);
        }
        if (allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        try {
          const { hostname, protocol } = new URL(origin);
          if (protocol === 'https:' && (hostname === 'stackvil.com' || hostname.endsWith('.stackvil.com'))) {
            return callback(null, true);
          }
        } catch {
          // Ignore malformed origin
        }
        return callback(new Error(`CORS origin not allowed: ${origin}`));
      },
      credentials: true,
      exposedHeaders: ['Content-Disposition', 'Content-Length', 'X-File-Sha256'],
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(cookieParser());

  if (typeof onRequestInit === 'function') {
    app.use(async (req, _res, next) => {
      try {
        await onRequestInit(req);
        return next();
      } catch (err) {
        err.statusCode = err.statusCode || 503;
        return next(err);
      }
    });
  }

  const frontendDist = path.join(env.repoRoot, 'frontend', 'dist');
  const serveFrontend = process.env.SERVE_FRONTEND === 'true' && fs.existsSync(frontendDist);

  if (!serveFrontend) {
    app.get('/', (_req, res) => {
      res.json({
        service: 'Software Hub API',
        status: 'ok',
        health: '/api/health',
      });
    });
  }

  app.get('/api/health', (_req, res) => {
    const initError = typeof getInitError === 'function' ? getInitError() : null;
    res.json({
      ok: mongoose.connection.readyState === 1,
      storageProvider: env.storageProvider,
      dbConnected: mongoose.connection.readyState === 1,
      hasMongoUri: Boolean(env.mongodbUri),
      initError,
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/categories', categoriesRoutes);
  app.use('/api/software', softwareRoutes);
  app.use('/api/downloads', downloadsRoutes);
  app.use('/api/stats', statsRoutes);
  app.use('/api/storage', storageRoutes);
  app.use('/api/folders', foldersRoutes);

  if (serveFrontend) {
    const indexHtmlPath = path.join(frontendDist, 'index.html');
    app.use(
      express.static(frontendDist, {
        index: false,
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      if (req.path.startsWith('/assets/') || path.extname(req.path)) {
        return res.status(404).type('text/plain').send('Not found');
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      return res.sendFile(indexHtmlPath);
    });
  }

  app.use(errorHandler);
  return app;
}
