import path from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    // A API só aceita escritas de origens conhecidas (por padrão, esta porta):
    // melhor falhar do que subir em outra e recusar toda gravação.
    port: 5173,
    strictPort: true,
    // Mesma origem para o cookie de sessão. O header `Origin` passa como veio (a API
    // o confere). O `vite preview` herda este proxy.
    proxy: {
      '/api': {
        target: loadEnv(mode, __dirname, 'API_').API_PROXY_ALVO || 'http://127.0.0.1:3000',
        changeOrigin: false,
      },
    },
  },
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
        // Só o app shell (JS/CSS/HTML): os dados vêm sempre da API.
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
}))
