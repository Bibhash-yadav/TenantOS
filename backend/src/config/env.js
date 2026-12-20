const path = require('path');
const crypto = require('crypto');

require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const env = process.env;
const isProd = env.NODE_ENV === 'production';

const fatal = (msg) => { throw new Error(`[env] ${msg}`); };
const warn = (msg) => console.warn(`[env] ${msg}`);

// ---- Required in production, defaulted in development --------------------------------------------
const defaults = {
  PORT: '5050',
  MONGO_URI: 'mongodb://127.0.0.1:27017/tenantos',
  CLIENT_URL: 'http://localhost:5173',
};
for (const [key, value] of Object.entries(defaults)) {
  if (env[key]) continue;
  if (isProd && key !== 'PORT') fatal(`${key} must be set in production`);
  env[key] = value;
}

// ---- Secrets --------------------------------------------------------------------------------------
if (!env.JWT_SECRET || env.JWT_SECRET.length < 16) {
  if (isProd) fatal('JWT_SECRET must be set (at least 16 characters) in production');
  env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  warn('JWT_SECRET not set: using a temporary secret, so sessions end on every restart. Copy .env.example to .env.');
}



// ---- Sanity checks --------------------------------------------------------------------------------
const port = Number(env.PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) fatal(`PORT "${env.PORT}" is not a valid port number`);
if (!/^mongodb(\+srv)?:\/\//.test(env.MONGO_URI)) fatal('MONGO_URI must start with mongodb:// or mongodb+srv://');
if (isProd && !/^https:\/\//.test(env.CLIENT_URL.split(',')[0].trim())) warn('CLIENT_URL should use https in production');
