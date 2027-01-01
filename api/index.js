let app = null;
let env = null;
let connectMongoDB = null;
let getMongoStatus = null;
let initSQLite = null;
let getSQLiteStatus = null;
let initPromise = null;

function loadModules() {
  if (app) return;
  env = require('../backend/config/env');
  const serverMod = require('../backend/server');
  const dbMod = require('../backend/config/db');
  const sqliteMod = require('../backend/config/sqlite');
  connectMongoDB = dbMod.connectMongoDB;
  getMongoStatus = dbMod.getMongoStatus;
  initSQLite = sqliteMod.initSQLite;
  getSQLiteStatus = sqliteMod.getSQLiteStatus;
  app = typeof serverMod === 'function' ? serverMod : serverMod.createApp();
}

async function ensureDatabases() {
  const mongoOk = getMongoStatus().connected;
  const sqliteOk = getSQLiteStatus().connected;
  if (mongoOk && sqliteOk) return;

  if (!initPromise) {
    initPromise = (async () => {
      await initSQLite();
      if (!env.MONGODB_URL) {
        throw new Error('MONGODB_URL environment variable is not set in Vercel Project Settings.');
      }
      if (!env.SECRET_KEY || env.SECRET_KEY.length < 16) {
        throw new Error('SECRET_KEY environment variable is not set in Vercel Project Settings (minimum 16 characters).');
      }
      await connectMongoDB();
    })().finally(() => {
      initPromise = null;
    });
  }
  await initPromise;
}

module.exports = async function handler(req, res) {
  const reqUrl = String(req.url || '/');
  const isApi = reqUrl === '/api' || reqUrl.startsWith('/api/');

  try {
    loadModules();
    if (isApi) {
      await ensureDatabases();
    }
  } catch (err) {
    console.error('[VercelAPI] Startup error:', err.stack || err.message);
    return res.status(503).json({
      success: false,
      message: `Backend initialization error: ${err.message}`,
      hint: 'Verify MONGODB_URL and SECRET_KEY are set in Vercel Environment Variables and 0.0.0.0/0 is allowed in MongoDB Atlas Network Access.',
    });
  }

  return app(req, res);
};
