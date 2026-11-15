import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { firmwareMock } from './mock/firmwareMock.ts'

// Der Mock antwortet auf /sand_*, /command und /upload wie die Firmware.
// Er wird nur im Dev-Server aktiv (npm run dev), nicht im Build.
export default defineConfig({
  plugins: [react(), firmwareMock()],
  server: {
    port: 5173,
    // Der Tisch sendet keine CORS-Header. Damit die App im Dev-Betrieb trotzdem
    // gegen den echten ESP32 sprechen kann, laeuft /table ueber diesen Proxy.
    // Ziel per Umgebungsvariable setzen: VITE_TABLE_URL=http://192.168.0.42
    proxy: {
      '/table': {
        target: process.env.VITE_TABLE_URL ?? 'http://192.168.0.1',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/table/, ''),
      },
    },
  },
})
