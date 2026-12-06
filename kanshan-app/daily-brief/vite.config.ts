import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/daily-brief/',
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        entryFileNames: 'assets/daily-brief.js',
        chunkFileNames: 'assets/daily-brief-[name].js',
        assetFileNames: (assetInfo) =>
          assetInfo.names?.some((n) => n.endsWith('.css'))
            ? 'assets/daily-brief.css'
            : 'assets/[name][extname]',
      },
    },
  },
});
