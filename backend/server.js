require('./src/config/env');
const http = require('http');
const app = require('./src/app');
const connectDB = require('./src/config/db');
const bootstrap = require('./src/bootstrap');
const { initSocket } = require('./src/socket');

(async () => {
  await connectDB();
  await bootstrap();                       // plans + super admin are created automatically on first start
  const server = http.createServer(app);
  initSocket(server);
  require('./src/controllers/platformx.controller').startSchedulers();
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') console.error(`\nPort ${process.env.PORT} is already in use. Change PORT in backend/.env (and VITE_PROXY_TARGET in frontend/.env to match).\n`);
    else console.error(e);
    process.exit(1);
  });
  server.listen(process.env.PORT, () => console.log(`TenantOS API running on http://localhost:${process.env.PORT}`));
})().catch((e) => { console.error(e.message); process.exit(1); });
