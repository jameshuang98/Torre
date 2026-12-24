import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Served from "/" by default. For a GitHub Pages project site, build with
  // BASE_PATH=/Torre/ so assets and routes resolve under that folder.
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
  test: {
    environment: 'node',
    css: true, // otherwise a stylesheet imported with ?raw is empty
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
  },
});
