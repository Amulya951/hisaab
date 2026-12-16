/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  resolve: {
    alias: [
      // Firestore's 260 kB regex engine, used only by pipeline queries Hisaab never runs:
      // a small stand-in on the browser's RegExp (see the file; tests/re2js-shim.test.ts).
      { find: /^re2js$/, replacement: fileURLToPath(new URL('./src/vendor/re2js-lite.ts', import.meta.url)) },
    ],
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // New versions install silently in the background and apply on next launch.
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['icon.png', 'icons/favicon-32.png', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Hisaab',
        short_name: 'Hisaab',
        description: 'Split expenses with friends. Split without the paywall.',
        lang: 'en-IN',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        // Light --bg from src/index.css (a unit test keeps these in step).
        theme_color: '#fbf8f1',
        background_color: '#fbf8f1',
        categories: ['finance', 'utilities'],
        // All generated from the user-supplied public/icon.png (npm run icons).
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          // Maskable = Android may crop it to a circle/squircle. Safe because the
          // icon is full-bleed and the glyph's furthest point is ~36% of the
          // width from centre, inside the 40% safe-zone radius.
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache the whole app shell, so it opens with no network at all.
        // Data lives in localStorage, so offline is the normal state.
        globPatterns: ['**/*.{js,css,html,png,svg,ico,webmanifest,woff2}'],
        // The link-preview picture is for other sites' crawlers, not the app.
        globIgnores: ['**/node_modules/**/*', 'sw.js', 'workbox-*.js', 'og-card.png'],
        navigateFallback: '/index.html',
        // Files for crawlers must come from the server, never the app shell.
        navigateFallbackDenylist: [/^\/robots\.txt$/, /^\/sitemap\.xml$/, /^\/og-card\.png$/],
      },
    }),
  ],
  test: {
    // lib/ is pure functions only, so no DOM environment is needed.
    // tests/ holds checks on project files (e.g. colours stay in index.css).
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
  },
});
