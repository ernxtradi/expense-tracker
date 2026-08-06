// Optional daily tick so overdue bills and recurring income are kept current
// even when nobody opens the dashboard. Started from index.js, not app.js, so
// tests never spawn timers. Maintenance is idempotent, so on-read + this tick
// can't double-generate.
import { User } from '../models/User.js';
import { runMaintenance } from '../services/maintenanceService.js';

const DAY_MS = 24 * 60 * 60 * 1000;

async function tick() {
  const users = await User.find().select('_id').lean();
  for (const u of users) {
    try {
      await runMaintenance(u._id);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`[maintenance] user ${u._id} failed:`, err.message);
    }
  }
}

export function startScheduler() {
  tick(); // run once on boot
  const handle = setInterval(tick, DAY_MS);
  handle.unref?.(); // don't keep the process alive just for this
  return handle;
}
