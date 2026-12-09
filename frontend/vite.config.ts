import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/app/',
  plugins: [react()],
  server: {
    proxy: {
      '/api/': {
        target: process.env.GATEWAY_URL ?? 'http://127.0.0.1:8081',
        rewrite: (path) => path.slice('/api'.length),
      },
    },
  },
})
