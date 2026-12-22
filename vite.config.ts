import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Netuno ERP — Fiorini Comex',
        short_name: 'Netuno ERP',
        description: 'Gestão de processos de importação da Fiorini Comex',
        start_url: '/',
        display: 'standalone',
        background_color: '#fafafa',
        theme_color: '#171717',
        lang: 'pt-BR',
        icons: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: '/maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Fase 1: sem back-end real, então cachear o app shell (JS/CSS/HTML)
        // já é suficiente para navegar offline com os dados mockados.
        globPatterns: ['**/*.{js,css,html,png,svg,ico}'],
        // `/api` é a API (mesma origem): o service worker não responde com o app.
        navigateFallbackDenylist: [/^\/api(\/|$)/],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
