import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.VITE_PROXY_TARGET || 'http://localhost:5050';   // must match backend PORT
  return {
    plugins: [react()],
    server: { port: 5173, proxy: { '/api': target, '/socket.io': { target, ws: true } } },
  };
});
