import { defineConfig } from 'vite';

export default defineConfig({
  // 相对路径打包，确保部署至根域名或任意子路径（GitHub Pages / CDN 子目录 / Nginx）均零 404
  base: './',
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
});
