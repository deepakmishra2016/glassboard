import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { corsOrigins, env } from './config/env';
import { errorHandler } from './middleware/error';
import { coordination } from './services/redis';
import { authRouter } from './modules/auth/auth.routes';
import { usersRouter } from './modules/users/users.routes';
import { friendsRouter } from './modules/friends/friends.routes';
import { roomsRouter } from './modules/rooms/rooms.routes';
import { gamesRouter } from './modules/games/games.routes';
import { gamificationRouter } from './modules/gamification/gamification.routes';
import { notificationsRouter } from './modules/notifications/notifications.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: corsOrigins,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  // Global rate limiter
  app.use(
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX_REQUESTS,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Too many requests, please slow down.' },
    }),
  );

  // Health & readiness probe
  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'glassboard-backend',
      redis: coordination.isRedisReady() ? 'connected' : 'memory-fallback',
      timestamp: new Date().toISOString(),
    });
  });

  // Stricter rate limit for auth endpoints
  const authLimiter = rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.AUTH_RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Try again shortly.' },
  });

  app.use('/api/v1/auth', authLimiter, authRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/friends', friendsRouter);
  app.use('/api/v1/rooms', roomsRouter);
  app.use('/api/v1/games', gamesRouter);
  app.use('/api/v1/gamification', gamificationRouter);
  app.use('/api/v1/notifications', notificationsRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint not found.' });
  });

  app.use(errorHandler);
  return app;
}
