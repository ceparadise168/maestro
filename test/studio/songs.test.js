import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { SONG_PAGES } from '../../src/studio/songPages.js';
import { findLesson, resolvePiece } from '../../src/studio/content.js';
import { buildScore } from '../../src/studio/theory.js';
import { jianpuBar, renderSongs } from '../../tools/songs.mjs';

const pages = renderSongs();
const barsOf = (s) => resolvePiece(findLesson(s.lesson).piece).R.split('|').map((b) => b.trim());

describe('曲譜頁', () => {
  it('sitemap 列出每一頁，和 canonical 一致', () => {
    const map = [...readFileSync('public/sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)/g)].map((m) => m[1]).filter((u) => u.includes('/songs/'));
    const canon = Object.values(pages).map((html) => html.match(/rel="canonical" href="([^"]+)"/)[1]);
    expect(map.sort()).toEqual(canon.sort());
  });
  it('標題、描述不重複，譜直接寫在 HTML 裡', () => {
    const all = Object.values(pages);
    for (const re of [/<title>(.*?)<\/title>/, /name="description" content="(.*?)"/]) expect(new Set(all.map((h) => h.match(re)[1])).size).toBe(all.length);
    for (const s of SONG_PAGES) {
      const html = pages[`songs/${s.slug}/index.html`];
      const notes = buildScore(resolvePiece(findLesson(s.lesson).piece), 'R').steps.length;
      expect(html.match(/class="note"><(line|ellipse)/g).length, s.slug).toBe(notes * 2); // 寬、窄兩種版面
      expect(html).not.toMatch(/undefined|NaN/);
    }
  });
  it('簡譜寫法', () => { expect(jianpuBar('3. 2/ 2-')).toBe('<span>3·</span> <u>2</u> <span>2 –</span>'); });
  it('文案說的重複小節和樂譜相符', () => {
    const b = Object.fromEntries(SONG_PAGES.map((s) => [s.slug, barsOf(s)]));
    const same = (slug, a, c, n) => expect(b[slug].slice(a - 1, a - 1 + n), slug).toEqual(b[slug].slice(c - 1, c - 1 + n));
    same('ode-to-joy', 1, 5, 3);
    same('jingle-bells', 1, 9, 6);
    same('au-clair-de-la-lune', 1, 5, 4);
    same('hot-cross-buns', 1, 2, 1); same('hot-cross-buns', 1, 4, 1);
    same('little-bee', 1, 5, 2); same('little-bee', 1, 13, 2);
    const deg = resolvePiece('odeR').R.match(/[1-5]/g).map(Number);
    expect(Math.max(...deg.slice(1).map((d, i) => Math.abs(d - deg[i])))).toBe(1);
    for (const s of SONG_PAGES) expect(b[s.slug][s.hard.bar - 1], s.slug).toBeTruthy();
  });
});
