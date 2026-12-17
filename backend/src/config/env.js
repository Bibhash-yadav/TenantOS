// Loads backend/.env (regardless of the current working directory) and applies safe dev defaults,
// so the server starts even if .env was not created yet.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const crypto = require('crypto');
const prod = process.env.NODE_ENV === 'production';

process.env.PORT = process.env.PORT || '5050';
process.env.MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/tenantos';
process.env.CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
process.env.SUPER_ADMIN_EMAIL = process.env.SUPER_ADMIN_EMAIL || 'superadmin@tenantos.com';
process.env.SUPER_ADMIN_PASSWORD = process.env.SUPER_ADMIN_PASSWORD || 'SuperAdmin@123';
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
  if (prod) throw new Error('JWT_SECRET must be set (min 16 chars) in production');
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  console.warn('[env] JWT_SECRET not set - using a temporary dev secret (logins reset on restart). Create backend/.env from .env.example.');
}
