import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const apiTarget = process.env.WB_API_TARGET || 'http://127.0.0.1:8787'
const apiProxy = {
  '/api': {
    target: apiTarget,
    changeOrigin: true
  }
}

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: apiProxy
  },
  preview: {
    host: '127.0.0.1',
    port: 5173,
    proxy: apiProxy
  },
  build: {
    chunkSizeWarningLimit: 2200
  }
})
