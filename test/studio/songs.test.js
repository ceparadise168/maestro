import { describe, it, expect } from 'vitest';
import { LOCALES, setLocale } from '../../src/i18n/index.js';
import { findLesson, resolvePiece } from '../../src/studio/content.js';
import { buildScore } from '../../src/studio/theory.js';
import { drawStaff, renderSite, sitemap, stripBar } from '../../tools/site.mjs';

const load = async (id) => ({ ui: (await import(`../../src/i18n/${id}.js`)).default, copy: (await import(`../../src/i18n/pages/${id}.js`)).default });
const LANGS = await Promise.all(LOCALES.map(async (l) => ({ ...l, ...(await load(l.id)) })));
const pages = renderSite();
const pick = (html, re) => html.match(re)?.[1];

describe('靜態頁', () => {
  const all = Object.entries(pages);
  it('sitemap 列出每一頁，和 canonical 一致', () => {
    const map = [...sitemap(pages).matchAll(/<loc>([^<]+)/g)].map((m) => m[1]);
    expect(map.sort()).toEqual(all.map(([, h]) => pick(h, /rel="canonical" href="([^"]+)"/)).sort());
    expect(new Set(map).size).toBe(map.length);
  });
  it('標題和描述不重複，也沒有漏掉的值', () => {
    for (const re of [/<title>(.*?)<\/title>/, /name="description" content="(.*?)"/]) expect(new Set(all.map(([, h]) => pick(h, re))).size).toBe(all.length);
    for (const [f, h] of all) expect(h, f).not.toMatch(/undefined|NaN|\[object|=>/);
  });
  it('hreflang 互相對應，指到的頁面都存在', () => {
    const alts = Object.fromEntries(all.map(([, h]) => [pick(h, /rel="canonical" href="([^"]+)"/), [...h.matchAll(/rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => `${m[1]} ${m[2]}`)]));
    for (const [url, list] of Object.entries(alts)) {
      expect(list.some((x) => x.endsWith(` ${url}`)), url).toBe(true);
      for (const x of list) expect(alts[x.split(' ')[1]], `${url} → ${x}`).toEqual(list);
    }
  });
  it('站內連結都指到產生的頁面', () => {
    const known = new Set(all.map(([f]) => `/${f.replace('index.html', '')}`));
    for (const [f, h] of all) for (const [, href] of h.matchAll(/<a [^>]*href="(\/[^"#]*)/g)) expect(known.has(href), `${f} → ${href}`).toBe(true);
  });
});

describe('曲譜頁', () => {
  it('譜直接寫在 HTML 裡，寬、窄各一份', () => {
    for (const l of LANGS) {
      setLocale(l.ui);
      for (const s of l.copy.songs) {
        const notes = buildScore(resolvePiece(findLesson(s.lesson).piece), findLesson(s.lesson).hands).steps.length;
        expect(pages[`${l.base.slice(1)}songs/${s.slug}/index.html`].match(/class="note"><(line|ellipse)/g).length, `${l.id} ${s.slug}`).toBe(notes * 2);
      }
    }
  });
  it('音延長到下一小節時不畫休止符；真的空的小節只畫一個', () => {
    const rests = (R) => drawStaff(buildScore({ R }), { width: 640, hands: 'R', hints: 'none' }).match(/class="ink"/g).length - 1; // 扣掉譜號
    expect(rests('1-------')).toBe(0);
    expect(rests('1--- | 0---')).toBe(1);
    expect(rests('1--- | 0 0 1-')).toBe(2);
  });
  it('簡譜寫法', () => { expect(stripBar('3. 2/ 2-')).toBe('<span>3·</span> <u>2</u> <span>2 –</span>'); });
  it('文案說的重複小節和樂譜相符（各語言的旋律版本不同）', () => {
    const REPEATS = {
      ode: [[1, 5, 3]], jingle: [[1, 9, 6]], moon: [[1, 5, 4]], hot: [[1, 2, 1], [1, 4, 1]], bun: [[1, 5, 2], [3, 4, 1]], bee: [[1, 5, 2], [1, 13, 2]],
      cuckoo: [[1, 2, 1], [8, 9, 2]], dodo: [[1, 5, 2]], twinkle: [[1, 9, 4], [5, 7, 2]], london: [[1, 5, 2], [2, 4, 1]], macdonald: [[1, 5, 3], [1, 13, 3]],
      entchen: [[3, 5, 2]], pollitos: [[2, 4, 1]], frog: [[5, 6, 1], [2, 8, 1]],
    };
    const LOCAL = { ja: { bee: [[5, 13, 4]] }, ko: { bee: [[1, 13, 2]] } };
    for (const l of LANGS) {
      setLocale(l.ui);
      for (const s of l.copy.songs) {
        const piece = resolvePiece(findLesson(s.lesson).piece);
        const bars = (piece.line || piece.R).split('|').map((b) => b.trim());
        expect(bars[s.hard.bar - 1], `${l.id} ${s.slug}`).toBeTruthy();
        for (const [a, b, n] of LOCAL[l.id]?.[s.key] || REPEATS[s.key] || []) expect(bars.slice(a - 1, a - 1 + n), `${l.id} ${s.slug} ${a}→${b}`).toEqual(bars.slice(b - 1, b - 1 + n));
        if (s.key === 'ode') { const d = bars.join(' ').match(/[1-5]/g).map(Number); expect(Math.max(...d.slice(1).map((x, i) => Math.abs(x - d[i])))).toBe(1); }
      }
    }
  });
});
