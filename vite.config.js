import process from 'node:process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'offline-study',
      apply: 'build',
      writeBundle(options, bundle) {
        const assets = Object.keys(bundle)
          .filter((path) => /\.(css|js)$/.test(path))
          .map((path) => './' + path);
        const script = readFileSync('public/sw.js', 'utf8')
          .replace('/* assets */', JSON.stringify(assets).slice(1, -1))
          .replace(
            'spacedrep-v3',
            'spacedrep-v3-' + assets.find((path) => path.includes('/index-') && path.endsWith('.js')),
          );
        writeFileSync(resolve(options.dir, 'sw.js'), script);
      },
    },
  ],
  base: process.env.VERCEL ? '/' : process.env.VITE_BASE_PATH || '/SPS/',
});
