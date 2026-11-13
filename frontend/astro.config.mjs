import { defineConfig } from 'astro/config';

export default defineConfig({
  vite: {
    server: {
      // Forward API calls to the Express backend during `astro dev`
      proxy: {
        '/api': 'http://localhost:3000',
      },
    },
  },
});
