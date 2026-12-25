import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@customer': path.resolve(__dirname, 'client/src/customer'),
      '@owner': path.resolve(__dirname, 'client/src/owner'),
    },
  },
  build: {
    rollupOptions: {
      input: {
        customer: path.resolve(__dirname, 'client/public/index.html'),
        owner: path.resolve(__dirname, 'client/public/index.html'),
      },
    },
  },
});