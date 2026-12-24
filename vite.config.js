import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        terms: resolve(__dirname, 'terms.html'),
        vendorTerms: resolve(__dirname, 'vendor-terms.html'),
        admin: resolve(__dirname, 'admin.html'),
        payment: resolve(__dirname, 'payment.html'),
      },
    },
  },
});
