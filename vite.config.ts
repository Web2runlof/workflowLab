import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Base relativa: funciona en GitHub Pages (https://<usuario>.github.io/<repo>/)
// y en cualquier subcarpeta, porque la navegación interna usa hash (#/ruta).
//
// Entrada de desarrollo: dev.html (abre http://localhost:5173/dev.html).
// El index.html de la raíz es la versión COMPILADA que sirve GitHub Pages cuando
// la fuente es «main / (root)». Lo regenera scripts/publish-root.sh tras el build.
export default defineConfig({
  base: './',
  optimizeDeps: { entries: ['dev.html'] },
  server: { open: '/dev.html' },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: 'dev.html',
      output: { manualChunks: { flow: ['@xyflow/react'], motion: ['motion'] } },
    },
  },
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
