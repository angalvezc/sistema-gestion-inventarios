import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En desarrollo (npm run dev) Vite reenvía /api al API Gateway, igual que hace
// server.js en producción y el Ingress en Kubernetes: el navegador siempre llama
// a su mismo origen y nunca a un microservicio.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.GATEWAY_URL || 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
});
