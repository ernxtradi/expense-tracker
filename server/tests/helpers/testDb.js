// Spins up an in-memory MongoDB for integration tests. Reuses the system-
// installed `mongod` when present (via MONGOMS_SYSTEM_BINARY) so CI/dev don't
// need to download a binary.
import fs from 'node:fs';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

const SYSTEM_MONGOD = '/usr/bin/mongod';
if (!process.env.MONGOMS_SYSTEM_BINARY && fs.existsSync(SYSTEM_MONGOD)) {
  process.env.MONGOMS_SYSTEM_BINARY = SYSTEM_MONGOD;
}

let mongod;

export async function setupTestDb() {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
}

export async function teardownTestDb() {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
}

export async function clearDb() {
  const { collections } = mongoose.connection;
  await Promise.all(Object.values(collections).map((c) => c.deleteMany({})));
}
