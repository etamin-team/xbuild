import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

export default defineConfig({
  plugins: [pluginReact()],
  html: {
    template: './index.html',
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    proxy: {
      '/api': { target: 'http://localhost:5090', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:5090', ws: true, changeOrigin: true },
      '/uploads': { target: 'http://localhost:5090', changeOrigin: true },
    },
  },
  dev: {
    // Preview proxy never finishes on-demand compile, so lazy routes hang on the spinner.
    lazyCompilation: false,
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
