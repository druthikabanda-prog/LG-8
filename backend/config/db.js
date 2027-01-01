const mongoose = require('mongoose');
const env = require('./env');

mongoose.set('strictQuery', true);

// Global cache survives warm Vercel serverless invocations without creating duplicate connections
const cache = globalThis.__campusMongoCache || (globalThis.__campusMongoCache = {
  conn: null,
  promise: null,
  listenersRegistered: false,
});

function registerConnectionListeners() {
  if (cache.listenersRegistered) return;
  cache.listenersRegistered = true;

  mongoose.connection.on('connected', () => {
    console.log(`[MongoDB] Connected to database: ${mongoose.connection.name}`);
  });

  mongoose.connection.on('disconnected', () => {
    cache.conn = null;
    console.warn('[MongoDB] Disconnected.');
  });

  mongoose.connection.on('error', (err) => {
    cache.conn = null;
    console.error('[MongoDB] Connection error:', err.message);
  });
}

async function connectMongoDB(customUrl) {
  const url = String(customUrl !== undefined ? customUrl : env.MONGODB_URL || '').trim();

  if (!url) {
    throw new Error('MONGODB_URL is not configured. Add MONGODB_URL to backend/.env (or Vercel Environment Variables).');
  }
  if (!/^mongodb(\+srv)?:\/\//i.test(url)) {
    throw new Error('Invalid MONGODB_URL scheme. Expected connection string to start with "mongodb://" or "mongodb+srv://".');
  }

  if (mongoose.connection.readyState === 1) {
    cache.conn = mongoose.connection;
    return mongoose.connection;
  }

  registerConnectionListeners();

  if (!cache.promise) {
    const urlDbName = env.extractDbNameFromUrl(url);
    const options = {
      serverSelectionTimeoutMS: 10000,
      maxPoolSize: env.IS_VERCEL ? 5 : 10,
    };
    // Only set dbName fallback when the connection URL does not specify a database path
    if (!urlDbName) {
      options.dbName = env.DEFAULT_MONGODB_DB_NAME;
    }

    cache.promise = mongoose
      .connect(url, options)
      .then((m) => {
        cache.conn = m.connection;
        return m.connection;
      })
      .catch((err) => {
        cache.promise = null;
        cache.conn = null;
        throw err;
      });
  }

  const conn = await cache.promise;
  cache.promise = null;
  return conn;
}

async function disconnectMongoDB() {
  cache.promise = null;
  cache.conn = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

function getMongoStatus() {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return {
    connected: mongoose.connection.readyState === 1,
    state: states[mongoose.connection.readyState] || 'unknown',
    database: mongoose.connection.name || null,
  };
}

module.exports = {
  connectMongoDB,
  disconnectMongoDB,
  getMongoStatus,
};
