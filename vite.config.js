import { defineConfig } from 'vite';

// base './' makes every asset path relative, so the built game works
// from any sub-folder (portals like CrazyGames host games in an iframe path).
export default defineConfig({
  base: './',
  // Build time, used to version the service worker (a new build = a fresh cache).
  define: { __BUILD__: JSON.stringify(Date.now().toString(36)) },
  server: {
    host: true, // expose on LAN so a phone on the same Wi-Fi can open it
    // The leaderboard API runs in Cloudflare Pages Functions. Locally, run
    // `npx wrangler pages dev dist --port 8788` and the dev server forwards /api to it.
    proxy: { '/api': 'http://localhost:8788' },
  },
  build: {
    target: 'es2019',
    chunkSizeWarningLimit: 800,
  },
});
