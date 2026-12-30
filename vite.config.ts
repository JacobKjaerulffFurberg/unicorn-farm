import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths: works in the app and in a sub-folder (GitHub Pages: /unicorn-farm/).
  base: './',
  // The build's version stamp: the deploy sets BUILD_ID so the app and its update file agree.
  define: { __BUILD__: JSON.stringify(process.env.BUILD_ID ?? String(Date.now())) },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
