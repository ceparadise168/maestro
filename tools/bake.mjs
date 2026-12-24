/**
 * 重拍黏土圖片（改過 src/studio/clay.js 之後才需要）。
 *   npx vite --port 5199   然後   node tools/bake.mjs
 * 需要全域或本地的 playwright，以及 ffmpeg。
 */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || 'public/clay';
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
p.on('pageerror', (e) => console.error(String(e)));
await p.goto('http://localhost:5199/tools/bake.html');
await p.waitForFunction('window.ready', null, { timeout: 60000 });
const save = (name, url, args) => {
  writeFileSync(`${out}/_t.png`, Buffer.from(url.split(',')[1], 'base64'));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${out}/_t.png`, '-c:v', 'libwebp', ...args, `${out}/${name}.webp`]);
};
for (let i = 1; i <= 5; i++) {
  save(`${i}`, await p.evaluate((n) => window.creature(n, {}), i), ['-quality', '86']);
  save(`${i}-sing`, await p.evaluate((n) => window.creature(n, { sing: 1, press: 0.3 }), i), ['-quality', '86']);
}
save('stage', await p.evaluate(() => window.diorama(1400, 1000)), ['-quality', '84']);
save('logo', await p.evaluate(() => window.head(1, 184)), ['-quality', '90']);
writeFileSync('public/favicon.png', Buffer.from((await p.evaluate(() => window.head(1, 192))).split(',')[1], 'base64'));
rmSync(`${out}/_t.png`);
await b.close();
