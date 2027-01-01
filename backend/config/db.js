const mongoose = require('mongoose');
const env = require('./env');

mongoose.set('strictQuery', true);

let isConnected = false;

async function connectMongoDB(customUri) {
  const uri = customUri || env.MONGODB_URI;

  if (mongoose.connection.readyState === 1) {
    isConnected = true;
    return mongoose.connection;
  }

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

  await mongoose.connect(uri, {
    dbName: env.MONGODB_DB_NAME,
    serverSelectionTimeoutMS: 8000,
  });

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
