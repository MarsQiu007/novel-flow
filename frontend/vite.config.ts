import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  server: {
    host: process.env.VITE_HOST || '0.0.0.0', // 默认支持局域网访问
    port: Number(process.env.VITE_PORT) || 5173,
    strictPort: false, // 如果端口被占用，自动尝试下一个可用端口
    open: false, // 不自动打开浏览器
    cors: true, // 启用CORS
    // 开发环境代理配置
    proxy: {
      '/api': {
        target: process.env.VITE_API_URL || 'http://localhost:3000',
        changeOrigin: true,
        secure: false,
        configure: (_proxy, _options) => {
          // 添加代理日志
          _proxy.on('error', (err) => {
            console.log('proxy error', err);
          });
          _proxy.on('proxyReq', (_proxyReq, req) => {
            console.log('Sending Request to the Target:', req.url);
          });
          _proxy.on('proxyRes', (proxyRes, req) => {
            console.log('Received Response from the Target:', proxyRes.statusCode, req.url);
          });
        }
      }
    }
  }
})
