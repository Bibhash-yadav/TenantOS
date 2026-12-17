require('./config/env');
const connectDB = require('./config/db');
const bootstrap = require('./bootstrap');
(async () => { await connectDB(); await bootstrap(); console.log('Seed complete'); process.exit(0); })().catch((e) => { console.error(e.message); process.exit(1); });
