import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { makeRequireAuth } from './auth';
import type { Db } from './db';
import { errorHandler, notFoundHandler } from './http';
import { authRouter } from './routes/auth';
import { tasksRouter } from './routes/tasks';

export interface AppOptions {
  /** Máximo de tentativas em /auth por IP a cada 15 minutos. */
  authRateLimit?: number;
}

export function createApp(db: Db, options: AppOptions = {}) {
  const app = express();

  app.disable('x-powered-by');

  // Esta API só devolve JSON, então a CSP pode ser a mais restritiva possível.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
    }),
  );
  app.use(express.json({ limit: '10kb' }));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: options.authRateLimit ?? 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Muitas tentativas. Tente novamente mais tarde.' },
  });

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/auth', authLimiter, authRouter(db));
  app.use('/tasks', makeRequireAuth(db), tasksRouter(db));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
