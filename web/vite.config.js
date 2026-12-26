import { defineConfig } from 'vite';

// /api/ta is the Tripadvisor proxy (Supabase Edge Function `tripadvisor`). Production gets the same path from the
// rewrite in deploy/vercel.json; robots.txt disallows /api/ as Tripadvisor's review policy requires.
const FUNCTIONS = 'https://grnxmkuacmbdloqzeyjl.supabase.co/functions/v1/tripadvisor';
const PHOTOS = 'https://grnxmkuacmbdloqzeyjl.supabase.co/functions/v1/city-photos';

export default defineConfig({
  server: {
    proxy: {
      '/api/ta': { target: FUNCTIONS, changeOrigin: true, rewrite: (p) => p.replace(/^\/api\/ta/, '') },
      '/api/photos': { target: PHOTOS, changeOrigin: true, rewrite: (p) => p.replace(/^\/api\/photos/, '') },
    },
  },
});
