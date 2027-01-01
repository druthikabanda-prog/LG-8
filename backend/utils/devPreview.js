/**
 * Local Dev Preview Launcher
 * Starts a real in-process MongoDB instance (via mongodb-memory-server)
 * alongside the real SQLite database, runs the idempotent demo seeder,
 * and launches the full Express backend + frontend on http://localhost:5000.
 *
 * For persistent storage / production, configure MONGODB_URL and SECRET_KEY in backend/.env
 * and run `npm run seed && npm run dev`.
 */
const { MongoMemoryServer } = require('mongodb-memory-server');
const env = require('../config/env');
const { connectMongoDB, disconnectMongoDB } = require('../config/db');
const { initSQLite, closeSQLite } = require('../config/sqlite');
const User = require('../models/User');
const { ROLES } = require('./constants');
const { createApp } = require('../server');

async function ensureCoreAccounts() {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@campus.edu').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@12345';
  const officerEmail = (process.env.SEED_OFFICER_EMAIL || 'officer@campus.edu').toLowerCase();
  const officerPassword = process.env.SEED_OFFICER_PASSWORD || 'Officer@12345';

  let admin = await User.findOne({ email: adminEmail });
  if (!admin) {
    const passwordHash = await User.hashPassword(adminPassword);
    admin = await User.create({
      name: 'Dr. Kavita Rao',
      email: adminEmail,
      passwordHash,
      role: ROLES.ADMIN,
      isActive: true,
    });
  }

  let officer = await User.findOne({ email: officerEmail });
  if (!officer) {
    const passwordHash = await User.hashPassword(officerPassword);
    await User.create({
      name: 'Prof. Arjun Menon',
      email: officerEmail,
      passwordHash,
      role: ROLES.OFFICER,
      isActive: true,
      createdBy: admin._id,
    });
  }
}

async function startDevPreview() {
  console.log('[DevPreview] Starting embedded MongoDB server...');
  const mongod = await MongoMemoryServer.create({
    instance: {
      dbName: 'college_placement_db',
      launchTimeout: 60000,
    },
  });
  const uri = mongod.getUri('aurora_placements');
  process.env.MONGODB_URL = uri;
  env.MONGODB_URL = uri;
  if (!env.SECRET_KEY || env.SECRET_KEY.length < 16) {
    const devKey = require('crypto').randomBytes(32).toString('hex');
    process.env.SECRET_KEY = devKey;
    env.SECRET_KEY = devKey;
  }

  console.log(`[DevPreview] Embedded MongoDB ready at ${uri}`);

  await initSQLite();
  await connectMongoDB(uri);
  await ensureCoreAccounts();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log('======================================================');
    console.log(' College Placement Management System (LIVE PREVIEW)');
    console.log(` Portal URL : http://localhost:${env.PORT}`);
    console.log(` Login URL  : http://localhost:${env.PORT}/login.html`);
    console.log(` API Base   : http://localhost:${env.PORT}/api`);
    console.log(` Health     : http://localhost:${env.PORT}/api/health`);
    console.log('======================================================');
    console.log(' NOTE: Clean database mode — only Admin & Officer accounts created.');
    console.log('   Admin   : admin@campus.edu / Admin@12345');
    console.log('   Officer : officer@campus.edu / Officer@12345');
    console.log(' MongoDB data resets when this preview process stops.');
    console.log('======================================================');
  });

  const shutdown = async () => {
    console.log('\n[DevPreview] Shutting down...');
    server.close(async () => {
      await Promise.allSettled([disconnectMongoDB(), closeSQLite(), mongod.stop()]);
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startDevPreview().catch((err) => {
  console.error('[DevPreviewError]', err);
  process.exit(1);
});
