import { defineConfig } from 'astro/config';

export default defineConfig({
  // GitHub Pages serves the site under /<repo-name>/; the Pages workflow sets BASE_PATH.
  // Docker and local builds leave it unset, so the site is served from /.
  base: process.env.BASE_PATH || '/',
  vite: {
    server: {
      // Forward API calls to the Express backend during `astro dev`
      proxy: {
        '/api': 'http://localhost:3000',
      },
    },
  },
});
