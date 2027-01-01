const { createApp } = require('../backend/server');
const { connectMongoDB, getMongoStatus } = require('../backend/config/db');
const { initSQLite, getSQLiteStatus } = require('../backend/config/sqlite');

const app = createApp();
let initPromise = null;

async function ensureDatabases() {
  const mongoOk = getMongoStatus().connected;
  const sqliteOk = getSQLiteStatus().connected;
  if (mongoOk && sqliteOk) return;

  if (!initPromise) {
    initPromise = (async () => {
      await initSQLite();
      if (!process.env.MONGODB_URI) {
        throw new Error('MONGODB_URI environment variable is not set in Vercel Project Settings.');
      }
      await connectMongoDB();
    })().finally(() => {
      initPromise = null;
    });
  }
  await initPromise;
}

module.exports = async function handler(req, res) {
  try {
    await ensureDatabases();
  } catch (err) {
    console.error('[VercelAPI] Startup error:', err.message);
    return res.status(503).json({
      success: false,
      message: `Backend database unavailable: ${err.message}`,
      hint: 'Verify MONGODB_URI and JWT_SECRET are set in Vercel Environment Variables and 0.0.0.0/0 is allowed in MongoDB Atlas Network Access.',
    });
  }
  return app(req, res);
};
