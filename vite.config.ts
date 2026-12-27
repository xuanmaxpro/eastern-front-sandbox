import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5173,
    // 某些 Windows 工具在原子写文件时会生成名为 .xxx.tmpdir 的临时目录；
    // 忽略它们可避免 chokidar 在目录被删除的瞬间抛出 EBUSY。
    watch: {
      ignored: ['**/.*.tmpdir/**', '**/.tmp-build/**', '**/artifacts/**', '**/test-results/**'],
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    // 把地图与 React 运行时拆成可长期缓存的 vendor chunk；同时把单块告警阈值调到合理范围。
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      input: { main: 'index.html', lab: 'lab/index.html', sim: 'sim/index.html' },
      output: {
        manualChunks: {
          'vendor-maplibre': ['maplibre-gl'],
          'vendor-react': ['react', 'react-dom', 'zustand', 'lucide-react'],
        },
      },
    },
  },
});
