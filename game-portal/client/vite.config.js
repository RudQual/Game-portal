import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const shared = fileURLToPath(new URL('../shared', import.meta.url));
const client = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@shared': shared } },
  server: {
    port: 3000,
    proxy: { '/api': 'http://localhost:5000' }, // the browser talks to one address; Vite forwards /api
    fs: { allow: [client, shared] }
  }
});
