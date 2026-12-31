import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  base: '/flowboard/',
  build: { outDir: 'dist/board-min', emptyOutDir: true, rollupOptions: { input: 'index.board.html' } },
});
