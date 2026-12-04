import { defineConfig } from 'vite';

export default defineConfig({
  // 相对路径：打包结果可以放在任意子目录下的静态托管上
  base: './',
  server: { host: true },
  preview: { host: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
