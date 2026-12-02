import { defineConfig } from 'vitest/config';

// base './' keeps asset URLs relative so the build works under a GitHub Pages project path (/repo/).
export default defineConfig({
  base: './',
  appType: 'mpa', // unknown paths (e.g. a city shard nobody has) are a real 404, not index.html
  build: {
    target: 'es2022',
    // a second entry: the service worker, written to the site root as sw.js (a fixed name, so it can be registered); the page's own files keep their hashed names
    rollupOptions: { input: { main: 'index.html', sw: 'src/pwa/sw.ts' }, output: { entryFileNames: chunk => (chunk.name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js') } }
  },
  test: { environment: 'node', include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'] }
});
