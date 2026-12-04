import { defineConfig } from 'vite';

// Relative Pfade, damit das Spiel unter jedem Unterpfad läuft (GitHub Pages, Artifact).
export default defineConfig({
  base: './',
  build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 800 },
  server: { host: true, port: 5590 },
});
