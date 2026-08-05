// Admin CLI for passkey management / lockout recovery. Run from the repo root:
//   npm run enroll -w server                          # list users + devices
//   npm run enroll -w server -- --prune <email> <deviceName>   # remove a device
//
// Lockout recovery (lost device): set ALLOW_REGISTRATION=true in .env, restart
// the server, register a new passkey from the login screen, then set it back to
// false. Use --prune here afterwards to drop the lost device's credential.
import { connectDb, disconnectDb } from '../config/db.js';
import { User } from '../models/User.js';

async function main() {
  const args = process.argv.slice(2);
  await connectDb();

  if (args[0] === '--prune') {
    const [, email, deviceName] = args;
    if (!email || !deviceName) {
      console.error('Usage: --prune <email> <deviceName>');
      process.exitCode = 1;
      return;
    }
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      console.error(`No user with email ${email}`);
      process.exitCode = 1;
      return;
    }
    const before = user.credentials.length;
    user.credentials = user.credentials.filter((c) => c.deviceName !== deviceName);
    if (user.credentials.length === before) {
      console.error(`No device named "${deviceName}" for ${email}`);
      process.exitCode = 1;
      return;
    }
    await user.save();
    console.log(`Removed "${deviceName}". ${email} now has ${user.credentials.length} device(s).`);
    return;
  }

  const users = await User.find().lean();
  if (users.length === 0) {
    console.log('No users yet. First registration will bootstrap the owner account.');
    return;
  }
  for (const u of users) {
    console.log(`\n${u.email}${u.isOwner ? ' (owner)' : ''} — ${u.displayName}`);
    (u.credentials || []).forEach((c) => {
      console.log(`  • ${c.deviceName}  (added ${new Date(c.createdAt).toLocaleDateString()})`);
    });
    if (!u.credentials?.length) console.log('  • no devices registered');
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => disconnectDb());
