// Builds the Express app WITHOUT starting a listener or connecting to Mongo,
// so integration tests can import it and drive it with supertest.
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { env } from './config/env.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true, // allow the httpOnly session cookie
    }),
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  if (!env.isTest) app.use(morgan('dev'));

  // Health check — used by Docker/Nginx and the Phase 0 smoke test.
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', service: 'finances-server', time: new Date().toISOString() });
  });

  // Phase 1+ routers get mounted here, e.g.:
  // app.use('/api/auth', authRouter);
  // app.use('/api/accounts', accountsRouter);

  app.use('/api', notFound);
  app.use(errorHandler);

  return app;
}

export default createApp;
