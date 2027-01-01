/**
 * Safe Live MongoDB Atlas + SQLite Verification Script
 * Never prints connection strings, usernames, or passwords.
 *
 * Usage:
 *   npm run verify:db              (runs checks and cleans up synthetic test doc)
 *   node scripts/verify_atlas.js --keep  (keeps synthetic test student in CollegePlacementDB.users for manual Atlas inspection)
 */
const mongoose = require('mongoose');
const env = require('../config/env');
const { connectMongoDB, disconnectMongoDB } = require('../config/db');
const { initSQLite, closeSQLite, getAsync } = require('../config/sqlite');
const User = require('../models/User');
const Student = require('../models/Student');
const { ROLES } = require('../utils/constants');

const keepRecord = process.argv.includes('--keep');

async function verifyDatabases() {
  console.log('\n=== Database Verification (Credentials Masked) ===\n');

  if (!env.MONGODB_URL) {
    console.error('[BLOCKED] backend/.env is missing MONGODB_URL.');
    process.exit(2);
  }
  if (env.MONGODB_URL.includes('<db_password>') || env.MONGODB_URL.includes('<username>') || env.MONGODB_URL.includes('<password>')) {
    console.error('[BLOCKED] backend/.env MONGODB_URL still contains placeholder text (e.g., <db_password>).');
    console.error('Update backend/.env privately with your real MongoDB Atlas password, then re-run: npm run verify:db');
    process.exit(2);
  }

  try {
    await initSQLite();
    const driveRow = await getAsync('SELECT COUNT(*) AS count FROM drives');
    const actRow = await getAsync('SELECT COUNT(*) AS count FROM activity');
    console.log(`[PASS] SQLite connected (${driveRow.count} drives, ${actRow.count} activity logs)`);

    await connectMongoDB();
    const db = mongoose.connection.db;
    console.log(`[PASS] MongoDB connected to database: ${mongoose.connection.name}`);

    const collections = await db.listCollections().toArray();
    const names = collections.map((c) => c.name).sort();
    console.log(`[INFO] Existing collections: ${names.length ? names.join(', ') : '(none yet)'}`);

    // Ensure unique indexes are synced
    await Promise.all([User.init(), Student.init()]);
    console.log('[PASS] Unique indexes verified on users.email and students.rollNumber');

    // Synthetic student registration verification
    const suffix = Date.now().toString().slice(-6);
    const email = `atlas_verify_${suffix}@synthetic.edu`;
    const roll = `VER${suffix}`;
    const rawPassword = `Verify@${suffix}`;

    const passwordHash = await User.hashPassword(rawPassword);
    const user = await User.create({
      name: 'Synthetic Verify Student',
      email,
      passwordHash,
      role: ROLES.STUDENT,
      isActive: true,
    });

    const student = await Student.create({
      user: user._id,
      rollNumber: roll,
      branch: 'CSE',
      cgpa: 8.5,
      passingYear: 2027,
      activeBacklogs: 0,
      isVerified: false,
    });

    // Confirm stored hash is bcrypt, not plaintext
    const storedUser = await User.findById(user._id).select('+passwordHash');
    if (!storedUser || !storedUser.passwordHash.startsWith('$2') || storedUser.passwordHash === rawPassword) {
      throw new Error('Password hash verification failed — expected bcrypt hash.');
    }
    console.log('[PASS] Synthetic user saved to users collection with bcrypt password hash');

    // Confirm login credential verification
    const ok = await storedUser.comparePassword(rawPassword);
    const bad = await storedUser.comparePassword('WrongPassword!1');
    if (!ok || bad) {
      throw new Error('Login password comparison check failed.');
    }
    console.log('[PASS] Credential verification passed (valid accepted, invalid rejected)');

    // Confirm duplicate email rejection via unique index
    let duplicateRejected = false;
    try {
      await User.create({
        name: 'Duplicate Check',
        email,
        passwordHash,
        role: ROLES.STUDENT,
      });
    } catch (err) {
      if (err && err.code === 11000) duplicateRejected = true;
    }
    if (!duplicateRejected) {
      throw new Error('Duplicate email was not rejected by MongoDB unique index.');
    }
    console.log('[PASS] Duplicate email rejected with MongoDB error 11000');

    // Confirm document is visible directly in raw collection
    const rawDoc = await db.collection('users').findOne({ email }, { projection: { passwordHash: 0 } });
    if (!rawDoc) {
      throw new Error('Document not found in raw users collection.');
    }
    console.log(`[PASS] Confirmed document in ${mongoose.connection.name}.users (id: ${rawDoc._id}, role: ${rawDoc.role})`);

    if (!keepRecord) {
      await Student.deleteOne({ _id: student._id });
      await User.deleteOne({ _id: user._id });
      console.log('[INFO] Cleaned up synthetic test record (--keep to leave it for manual Atlas UI inspection)');
    } else {
      console.log(`[INFO] Kept synthetic test record: ${email} (roll: ${roll})`);
    }

    console.log('\nALL LIVE DATABASE VERIFICATION CHECKS PASSED!\n');
  } finally {
    await Promise.allSettled([disconnectMongoDB(), closeSQLite()]);
  }
}

verifyDatabases().catch((err) => {
  console.error('\n[FAIL] Verification failed:', err.message);
  process.exit(1);
});
