// Builds the Express app WITHOUT starting a listener or connecting to Mongo,
// so integration tests can import it and drive it with supertest.
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { env } from './config/env.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import authRouter from './routes/auth.js';
import accountsRouter from './routes/accounts.js';
import categoriesRouter from './routes/categories.js';
import transactionsRouter from './routes/transactions.js';
import billsRouter from './routes/bills.js';
import loansRouter from './routes/loans.js';
import reportsRouter from './routes/reports.js';
import importsRouter from './routes/imports.js';
import recurringRouter from './routes/recurring.js';
import darajaRouter from './routes/daraja.js';
import rulesRouter from './routes/rules.js';
import exportRouter from './routes/export.js';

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

  app.use('/api/auth', authRouter);
  app.use('/api/accounts', accountsRouter);
  app.use('/api/categories', categoriesRouter);
  app.use('/api/transactions', transactionsRouter);
  app.use('/api/bills', billsRouter);
  app.use('/api/loans', loansRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/imports', importsRouter);
  app.use('/api/recurring', recurringRouter);
  app.use('/api/daraja', darajaRouter);
  app.use('/api/rules', rulesRouter);
  app.use('/api/export', exportRouter);

  app.use('/api', notFound);
  app.use(errorHandler);

  return app;
}

export default createApp;
