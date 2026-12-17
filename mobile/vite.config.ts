import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  base: '/m/',
  plugins: [vue()],
  server: {
    proxy: {
      '/api': { target: process.env.YM_API_TARGET || 'http://127.0.0.1:8787' },
      '/admin': { target: process.env.YM_ADMIN_TARGET || 'http://127.0.0.1:3006' }
    }
  }
})
