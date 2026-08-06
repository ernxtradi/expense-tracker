// Server entrypoint: connect to Mongo, then start the HTTP listener.
import { createApp } from './app.js';
import { connectDb } from './config/db.js';
import { env } from './config/env.js';
import { startScheduler } from './jobs/scheduler.js';

async function start() {
  await connectDb();
  const app = createApp();
  app.listen(env.PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`[finances] server listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });
  startScheduler(); // daily overdue/recurring upkeep
}

start().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[finances] failed to start:', err);
  process.exit(1);
});
