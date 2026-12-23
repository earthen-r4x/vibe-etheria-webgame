import { defineConfig } from 'vite';

export default defineConfig({
  // Netlify needs '/', GitHub Pages and itch.io workflows pass VITE_BASE=./
  base: process.env.VITE_BASE ?? '/',
  server: {
    port: 5173,
  },
  preview: {
    port: 4173,
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    target: "es2022",
    chunkSizeWarningLimit: 900,
  },
});
