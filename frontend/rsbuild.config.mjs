import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

export default defineConfig({
  plugins: [pluginReact()],
  html: {
    template: './index.html',
  },
  server: {
    port: 3000,
    proxy: {
      '/api': { target: 'http://localhost:5090', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:5090', ws: true, changeOrigin: true },
      '/uploads': { target: 'http://localhost:5090', changeOrigin: true },
    },
  },
  source: {
    entry: { index: './src/main.jsx' },
  },
  tools: {
    postcss: {
      postcssOptions: {
        plugins: [
          require('@tailwindcss/postcss')(),
          require('autoprefixer')(),
        ],
      },
    },
  },
});
