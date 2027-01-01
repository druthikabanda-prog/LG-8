const path = require('path');
const dotenv = require('dotenv');

// Load backend/.env before reading any environment variables
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_VERCEL = Boolean(process.env.VERCEL);
// Academic demonstration mode removes manual verification blockages while keeping RBAC & real DB intact.
// Set DEMO_MODE=false in production to enforce manual Placement Officer approvals.
const DEMO_MODE = process.env.DEMO_MODE !== 'false';
const PORT = Number.parseInt(process.env.PORT, 10) || 5000;

const MONGODB_URL = String(process.env.MONGODB_URL || '').trim();
const SECRET_KEY = String(process.env.SECRET_KEY || '').trim();

const DEFAULT_MONGODB_DB_NAME = 'CollegePlacementDB';

function extractDbNameFromUrl(url) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const dbPath = (parsed.pathname || '').replace(/^\/+/, '').trim();
    return dbPath || null;
  } catch {
    return null;
  }
}

const MONGODB_DB_NAME = extractDbNameFromUrl(MONGODB_URL) || DEFAULT_MONGODB_DB_NAME;

// Non-sensitive defaults (no extra .env entries required)
const CLIENT_ORIGINS = [
  `http://localhost:${PORT}`,
  `http://127.0.0.1:${PORT}`,
  'http://localhost:5500',
  'http://127.0.0.1:5500',
];

if (process.env.VERCEL_URL) {
  CLIENT_ORIGINS.push(`https://${process.env.VERCEL_URL}`);
}

const SQLITE_DB_PATH = IS_VERCEL
  ? path.join('/tmp', 'placement_register.sqlite')
  : path.resolve(__dirname, '..', 'sqlite', 'placement_register.sqlite');

const RESUME_UPLOAD_DIR = IS_VERCEL
  ? path.join('/tmp', 'uploads', 'resumes')
  : path.resolve(__dirname, '..', 'uploads', 'resumes');

const OFFER_UPLOAD_DIR = IS_VERCEL
  ? path.join('/tmp', 'uploads', 'offers')
  : path.resolve(__dirname, '..', 'uploads', 'offers');

const FRONTEND_DIR = path.resolve(__dirname, '..', '..', 'frontend');

module.exports = {
  NODE_ENV,
  IS_VERCEL,
  DEMO_MODE,
  PORT,
  MONGODB_URL,
  MONGODB_DB_NAME,
  DEFAULT_MONGODB_DB_NAME,
  SECRET_KEY,
  JWT_EXPIRES_IN: '1d',
  CLIENT_ORIGINS,
  MAX_RESUME_SIZE_BYTES: 2 * 1024 * 1024,
  RATE_LIMIT_WINDOW_MS: 15 * 60 * 1000,
  RATE_LIMIT_MAX_REQUESTS: 300,
  AUTH_RATE_LIMIT_MAX_REQUESTS: 30,
  RESUME_UPLOAD_DIR,
  OFFER_UPLOAD_DIR,
  FRONTEND_DIR,
  SQLITE_DB_PATH,
  extractDbNameFromUrl,
};
