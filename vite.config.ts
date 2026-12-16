import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  clearScreen: false,
  build: {
    // macOS 10.15 WKWebView (Safari 13) and Windows WebView2
    target: ['safari13', 'chrome90'],
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        chat: path.resolve(__dirname, 'chat.html'),
        peek: path.resolve(__dirname, 'peek.html'),
        menu: path.resolve(__dirname, 'menu.html'),
        write: path.resolve(__dirname, 'write.html'),
      },
    },
  },
  server: {
    port: 1420,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**', '**/dist/**'] },
  },
});
