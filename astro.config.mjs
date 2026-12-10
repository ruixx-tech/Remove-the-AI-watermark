import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://text-cleaner.ruixxx.com/',
  build: { inlineStylesheets: 'never' },
  vite: {
    build: { assetsInlineLimit: 0 }
  }
});
