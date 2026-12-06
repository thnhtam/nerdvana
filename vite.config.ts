import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import type { Plugin } from 'vite';

// Chính sách bảo mật nội dung (CSP) cho bản build: trang chỉ được chạy mã và tải dữ liệu từ chính nó
// (cùng blob:/data: do app tự tạo). Không kết nối tới máy chủ nào khác, nên dù sách tải lên có chứa
// nội dung độc hại thì cũng không chạy được script lạ hay gửi dữ liệu ra ngoài.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "connect-src 'self' blob: data:",
  "img-src 'self' blob: data:",
  "media-src 'self' blob: mediastream:",
  "font-src 'self' blob: data:",
  "style-src 'self' 'unsafe-inline'",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');
const securityMeta = (): Plugin => ({
  name: 'nerdvana-security-meta',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
  ],
});

export default defineConfig({
  base: './',               // đường dẫn tương đối: thư mục dist kéo thả lên đâu cũng chạy
  plugins: [react(), tailwindcss(), securityMeta()],
  build: { sourcemap: false, chunkSizeWarningLimit: 2000 },
  test: { environment: 'node' },
});
