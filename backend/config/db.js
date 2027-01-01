const mongoose = require('mongoose');
const env = require('./env');

mongoose.set('strictQuery', true);

let isConnected = false;
let listenersRegistered = false;

function registerConnectionListeners() {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on('connected', () => {
    isConnected = true;
    console.log(`[MongoDB] Connected to database: ${mongoose.connection.name}`);
  });

  mongoose.connection.on('disconnected', () => {
    isConnected = false;
    console.warn('[MongoDB] Disconnected.');
  });

  mongoose.connection.on('error', (err) => {
    isConnected = false;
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
    isConnected = true;
    return mongoose.connection;
  }

  registerConnectionListeners();

  const urlDbName = env.extractDbNameFromUrl(url);
  const options = {
    serverSelectionTimeoutMS: 10000,
  };
  // Only set dbName fallback when the connection URL does not specify a database path
  if (!urlDbName) {
    options.dbName = env.DEFAULT_MONGODB_DB_NAME;
  }

  await mongoose.connect(url, options);

  isConnected = true;
  return mongoose.connection;
}

async function disconnectMongoDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    isConnected = false;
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
    connected: isConnected && mongoose.connection.readyState === 1,
    state: states[mongoose.connection.readyState] || 'unknown',
    database: mongoose.connection.name || null,
  };
}

module.exports = {
  connectMongoDB,
  disconnectMongoDB,
  getMongoStatus,
};
