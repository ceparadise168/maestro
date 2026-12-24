import { defineConfig } from 'vite';
import { cpSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { writeSongs } from './tools/songs.mjs';

/** MediaPipe 的 wasm 自己托管,不靠 CDN(公司 / 學校網路常擋 CDN)。 */
function mediapipeWasm() {
  return {
    name: 'mediapipe-wasm',
    configResolved() {
      const from = resolve('node_modules/@mediapipe/tasks-vision/wasm');
      mkdirSync('public/mediapipe', { recursive: true });
      for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) cpSync(resolve(from, f), resolve('public/mediapipe', f));
    },
  };
}

const testing = !!process.env.VITEST;

// 多頁靜態網站:每一頁都是真正的 HTML,搜尋引擎不必執行 JS 就讀得到內容。
export default defineConfig({
  appType: 'mpa',
  plugins: testing ? [] : [mediapipeWasm()],
  server: { port: 5173, open: false },
  build: {
    target: 'es2020',
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      input: { home: 'index.html', teacher: 'teacher/index.html', guide: 'no-piano/index.html', design: 'design/index.html', air: 'air/index.html', ...(testing ? {} : writeSongs()) },
    },
  },
  test: { environment: 'node', include: ['test/**/*.test.js'] },
});
