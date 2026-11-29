import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import path from 'node:path';

const https = process.env.VITE_HTTPS === '1';

export default defineConfig({
  plugins: https ? [basicSsl()] : [],
  resolve: {
    alias: {
      '@vtuber-web/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    // Semua akses lewat origin web (http/https), jadi tidak ada mixed content.
    proxy: {
      '/api': { target: 'http://127.0.0.1:8788', changeOrigin: true },
      '/ws': { target: 'ws://127.0.0.1:8787', ws: true },
    },
  },
});
