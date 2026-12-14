import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves this project at /Argenta-/.
export default defineConfig({
  plugins: [react()],
  base: '/Argenta-/',
});
