import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Base relativa: funciona en GitHub Pages (https://<usuario>.github.io/<repo>/)
// y en cualquier subcarpeta, porque la navegación interna usa hash (#/ruta).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks: {
          flow: ['@xyflow/react'],
          motion: ['motion'],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
