/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    // La carpeta android/ cambia al compilar la APK y provocaría recargas.
    watch: { ignored: ['**/android/**'] },
  },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: {
    environment: 'node',
    // SEED=1 ejecuta solo los generadores de datos iniciales (src/dev/*.seed.ts, fuera de git).
    include: process.env.SEED ? ['src/dev/*.seed.ts'] : ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
  },
})
