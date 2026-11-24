import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { firmwareMock } from './mock/firmwareMock.ts'

// Der Mock antwortet auf /sand_*, /command und /upload wie die Firmware.
// Er wird nur im Dev-Server aktiv (npm run dev), nicht im Build.
export default defineConfig({
  // Die Firmware liefert den Build unter `/app/` aus. Relative Asset-Pfade
  // sorgen dafuer, dass JS/CSS von dort statt von der Root geladen werden.
  base: './',
  plugins: [react(), firmwareMock()],
  server: {
    port: 5173,
  },
})
