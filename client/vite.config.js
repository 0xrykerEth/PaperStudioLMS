import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development, requests to /api are forwarded to the Express server.
// If the server isn't running, reply with a clear message instead of Vite's bare 500.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000',
        configure: (proxy) => {
          proxy.on('error', (err, _req, res) => {
            console.error(`[api] cannot reach http://127.0.0.1:5000 (${err.code || err.message}) — is the server running?`);
            if (res && !res.headersSent && typeof res.writeHead === 'function') {
              res.writeHead(502, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: "Can't reach the API server. Start it with `npm run dev` from the project folder." }));
            }
          });
        },
      },
    },
  },
});
