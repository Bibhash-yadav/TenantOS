const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
require('./models');
const sanitize = require('./middleware/sanitize');
const { notFound, errorHandler } = require('./middleware/error');
const routes = require('./routes');

const app = express();
app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(sanitize);
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));
app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false }), routes);
app.use(notFound);
app.use(errorHandler);

// Hourly: suspend companies whose plan has expired. Daily: subscription-expiry alerts
if (process.env.NODE_ENV !== 'test') setInterval(() => require('./utils/subscriptionGuard').sweep().catch(console.error), 3600 * 1000);
if (process.env.NODE_ENV !== 'test') setInterval(() => require('./controllers/subscription.controller').expiryAlerts().catch(console.error), 24 * 3600 * 1000);

module.exports = app;
