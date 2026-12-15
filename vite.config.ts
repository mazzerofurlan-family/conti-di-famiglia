import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Il sito vive su https://<account>.github.io/conti-di-famiglia/
const base = '/conti-di-famiglia/'

export default defineConfig({
  base,
  server: { watch: { usePolling: true, interval: 300 } }, // utile se la cartella è su un disco di rete
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'favicon.svg'],
      manifest: {
        name: 'Conti di Famiglia',
        short_name: 'Conti',
        description: 'Entrate, uscite e spese detraibili della famiglia, sincronizzate tra i vostri telefoni.',
        lang: 'it',
        start_url: base,
        scope: base,
        id: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f4f6f5',
        theme_color: '#0f766e',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['config.json'],
        navigateFallback: `${base}index.html`,
        runtimeCaching: [
          {
            // la configurazione deve essere sempre aggiornata
            urlPattern: ({ url }) => url.pathname.endsWith('/config.json'),
            handler: 'NetworkFirst',
            options: { cacheName: 'config', networkTimeoutSeconds: 3 },
          },
        ],
      },
    }),
  ],
})
