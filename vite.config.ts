import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',               // đường dẫn tương đối: thư mục dist kéo thả lên đâu cũng chạy
  plugins: [react(), tailwindcss()],
  build: { sourcemap: false, chunkSizeWarningLimit: 2000 },
  test: { environment: 'node' },
});
