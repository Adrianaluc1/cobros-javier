import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const ahora = new Date(Date.now() - 5 * 3600e3).toISOString()
export default defineConfig({
  define: { __VERSION__: JSON.stringify(ahora.slice(8, 10) + '/' + ahora.slice(5, 7) + ' ' + ahora.slice(11, 16)) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png}'], maximumFileSizeToCacheInBytes: 4 * 1024 * 1024 },
      manifest: {
        name: 'Cobros', short_name: 'Cobros', lang: 'es-CO', start_url: '/', display: 'standalone',
        background_color: '#f8fafc', theme_color: '#0f172a',
        icons: [{ src: 'icono.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
      },
    }),
  ],
})
