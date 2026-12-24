/**
 * 重拍各語言的社群分享圖 public/og-<語言>.png（改過首頁標題之後才需要；中文版 og.png 另外保留）。
 *   npx vite build && npx vite preview --port 4173   然後   node tools/og.mjs
 */
import { createRequire } from 'node:module';
import { LOCALES } from '../src/i18n/index.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
for (const l of LOCALES.filter((x) => x.id !== 'zh')) {
  await p.goto(`http://localhost:4173${l.base}`, { waitUntil: 'networkidle' });
  await p.addStyleTag({ content: '.top nav, .lang-menu, .lang-hint, .try, .tap-me, .hero-text .row, .hero-text .note { display: none !important; } .top { padding: 24px 56px 0 !important; } .hero { padding: 0 56px !important; min-height: 560px; align-content: center; } .stage3d { margin: 0 -24px !important; }' });
  await p.evaluate(() => { document.fonts.ready; });
  await p.waitForTimeout(400);
  await p.screenshot({ path: `public/og-${l.id}.png` });
}
await b.close();
