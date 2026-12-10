import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://rm.ai.ruixxx.com/',
  build: { inlineStylesheets: 'never' },
  vite: {
    build: { assetsInlineLimit: 0 }
  }
});
