const path = require('path');
const crypto = require('crypto');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_VERCEL = Boolean(process.env.VERCEL);
const PORT = Number.parseInt(process.env.PORT, 10) || 5000;

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.trim().length < 16) {
  if (NODE_ENV === 'production' && !IS_VERCEL) {
    throw new Error('JWT_SECRET must be set and at least 16 characters long in production.');
  }
  // Ephemeral fallback ONLY when JWT_SECRET has not been configured yet
  jwtSecret = crypto.randomBytes(48).toString('hex');
  console.warn(
    '[WARN] JWT_SECRET not found in environment. Using an ephemeral runtime secret. Set JWT_SECRET for persistent sessions.'
  );
}

const allowedOrigins = (
  process.env.CLIENT_ORIGIN ||
  `http://localhost:${PORT},http://127.0.0.1:${PORT},http://localhost:5500,http://127.0.0.1:5500`
)
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

if (process.env.VERCEL_URL) {
  allowedOrigins.push(`https://${process.env.VERCEL_URL}`);
}

const sqliteRawPath = process.env.SQLITE_DB_PATH || './sqlite/placement_register.sqlite';
const SQLITE_DB_PATH = IS_VERCEL
  ? path.join('/tmp', 'placement_register.sqlite')
  : path.isAbsolute(sqliteRawPath)
    ? sqliteRawPath
    : path.resolve(__dirname, '..', sqliteRawPath);

const RESUME_UPLOAD_DIR = IS_VERCEL
  ? path.join('/tmp', 'uploads', 'resumes')
  : path.resolve(__dirname, '..', 'uploads', 'resumes');
const FRONTEND_DIR = path.resolve(__dirname, '..', '..', 'frontend');

const MONGODB_DB_NAME = (process.env.MONGODB_DB_NAME || 'CollegePlacementDB').trim() || 'CollegePlacementDB';

module.exports = {
  NODE_ENV,
  PORT,
  MONGODB_URI: process.env.MONGODB_URI || `mongodb://127.0.0.1:27017/${MONGODB_DB_NAME}`,
  MONGODB_DB_NAME,
  SQLITE_DB_PATH,
  JWT_SECRET: jwtSecret,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '1d',
  CLIENT_ORIGINS: allowedOrigins,
  MAX_RESUME_SIZE_BYTES: Number.parseInt(process.env.MAX_RESUME_SIZE_BYTES, 10) || 2 * 1024 * 1024,
  RATE_LIMIT_WINDOW_MS: Number.parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000,
  RATE_LIMIT_MAX_REQUESTS: Number.parseInt(process.env.RATE_LIMIT_MAX_REQUESTS, 10) || 300,
  AUTH_RATE_LIMIT_MAX_REQUESTS: Number.parseInt(process.env.AUTH_RATE_LIMIT_MAX_REQUESTS, 10) || 30,
  RESUME_UPLOAD_DIR,
  FRONTEND_DIR,
};
