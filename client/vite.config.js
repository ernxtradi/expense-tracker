import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The client talks to the API on PORT 4000 in dev; requests to /api are proxied
// so the browser stays same-origin (important for the WebAuthn/session cookie).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
    // Allow importing the sibling @finances/shared workspace package.
    fs: { allow: ['..'] },
  },
});
