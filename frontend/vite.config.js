import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Big third-party libraries go into their own long-cached chunks and are fetched only by the pages that use them.
const vendorChunk = (id) => {
  if (!id.includes('node_modules')) return undefined;
  if (/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|@remix-run)\//.test(id)) return 'react';
  if (/node_modules\/(recharts|recharts-scale|d3-[^/]+|victory-vendor|react-smooth|react-transition-group|lodash|fast-equals|eventemitter3|tiny-invariant|clsx|decimal\.js-light|internmap)\//.test(id)) return 'charts';
  if (/node_modules\/(socket\.io-client|socket\.io-parser|engine\.io-client|engine\.io-parser|@socket\.io|xmlhttprequest-ssl|debug|ms)\//.test(id)) return 'socket';
  if (/node_modules\/(qrcode|dijkstrajs|pngjs)\//.test(id)) return 'qr';
  return undefined;
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.VITE_PROXY_TARGET || 'http://localhost:5050';   // must match backend PORT
  return {
    plugins: [react()],
    server: { port: 5173, proxy: { '/api': target, '/socket.io': { target, ws: true } } },
    build: {
      target: 'es2020',
      cssCodeSplit: true,
      chunkSizeWarningLimit: 700,
      rollupOptions: { output: { manualChunks: vendorChunk } },
    },
  };
});
