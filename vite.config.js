import { defineConfig } from 'vite';

// base './' makes every asset path relative, so the built game works
// from any sub-folder (portals like CrazyGames host games in an iframe path).
export default defineConfig({
  base: './',
  server: { host: true }, // expose on LAN so a phone on the same Wi-Fi can open it
  build: {
    target: 'es2019',
    chunkSizeWarningLimit: 800,
  },
});
