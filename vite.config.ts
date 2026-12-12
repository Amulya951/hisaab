/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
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
        theme_color: '#06110d',
        background_color: '#06110d',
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
        globPatterns: ['**/*.{js,css,html,png,svg,ico,webmanifest}'],
        navigateFallback: '/index.html',
      },
    }),
  ],
  test: {
    // lib/ is pure functions only, so no DOM environment is needed.
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
