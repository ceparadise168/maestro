import { describe, it, expect, afterAll } from 'vitest';
import { LOCALES, setLocale } from '../../src/i18n/index.js';
import zh from '../../src/i18n/zh.js';
import { LESSONS, extraSongs, findLesson, resolvePiece } from '../../src/studio/content.js';
import { parseNotation, noteName, buildScore } from '../../src/studio/theory.js';
import { encodeHomework, decodeHomework } from '../../src/studio/share.js';
import { preferred } from '../../src/pages/lang.js';

const UI = Object.fromEntries(await Promise.all(LOCALES.map(async (l) => [l.id, (await import(`../../src/i18n/${l.id}.js`)).default])));
const COPY = Object.fromEntries(await Promise.all(LOCALES.map(async (l) => [l.id, (await import(`../../src/i18n/pages/${l.id}.js`)).default])));
afterAll(() => setLocale(zh));

/** 只看形狀：物件的鍵、陣列長度、函式的參數數量。 */
const shape = (v, path = '') => {
  if (typeof v === 'function') return [`${path}()${v.length}`];
  if (Array.isArray(v)) return v.flatMap((x, i) => shape(x, `${path}[${i}]`));
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => shape(x, `${path}.${k}`));
  return [`${path}:${typeof v}`];
};
const strings = (v) => (typeof v === 'string' ? [v] : typeof v === 'function' ? [String(v)] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);

describe('翻譯檔', () => {
  // 各地自選的曲子、當地鍵盤的鍵帽，本來就不一樣
  const LOCAL = /^\.(pieces|extra|lessons\.s-|keycap)/;
  const main = (d) => shape(d).filter((x) => !LOCAL.test(x)).sort();
  for (const { id } of LOCALES.slice(1)) {
    it(`${id}：介面文字一個都不缺`, () => { expect(main(UI[id])).toEqual(main(UI.zh)); });
    it(`${id}：沒有留下中文`, () => {
      const text = strings([UI[id], COPY[id]]).join('\n');
      if (id === 'ja') expect(text).not.toMatch(/[這們個彈點為嗎說還對讓聽]/);
      else if (id === 'ko') expect(text).not.toMatch(/[\u4e00-\u9fff]/);
      else expect(text).not.toMatch(/[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af\uff00-\uffef]/);
    });
  }
  it('法文的高標點前都是不換行空格', () => {
    const text = strings([{ ...UI.fr }, COPY.fr]).join('\n').replace(/https?:/g, '').replace(/\$\{[^}]*\}/g, '');
    expect(text.match(/.{0,20}[a-zà-ÿ»] ?[?!;»](?!\w)/g)?.filter((s) => !/=>|=|\(/.test(s)) || []).toEqual([]);
  });
});

describe('每種語言都能跑完整套課程', () => {
  for (const { id } of LOCALES) {
    it(id, () => {
      setLocale(UI[id]);
      expect(extraSongs().every(Boolean)).toBe(true);
      for (const l of [...LESSONS, ...extraSongs()]) {
        for (const t of [l.title, ...(LESSONS.includes(l) ? [l.why, ...l.tips] : [])]) expect(t, l.id).toBeTruthy();
        expect(buildScore(resolvePiece(findLesson(l.id).piece), l.hands).steps.length, l.id).toBeGreaterThan(3);
      }
    });
  }
});

describe('各地的音名', () => {
  const read = (text, pos) => parseNotation(text, pos).map((n) => n.degree);
  it('都讀得懂，而且寫得出來', () => {
    for (const text of ['C D E F G', 'Do Re Mi Fa Sol', 'Do Ré Mi Fa Sol', 'ド レ ミ ファ ソ', '도 레 미 파 솔', 'ドレミファソ', '도레미파솔', '１ ２ ３ ４ ５']) expect(read(text), text).toEqual([1, 2, 3, 4, 5]);
  });
  it('日文的長音符號和中點可以當延長、附點', () => { expect(parseNotation('ドーレ・ミ/｜ソ').map((n) => n.dur)).toEqual([2, 1.5, 0.5, 1]); });
  it('G 位置的 Sol La Si Do Re', () => {
    for (const text of ['G A B C D', 'Sol La Si Do Ré', 'ソ ラ シ ド レ', '솔 라 시 도 레']) { setLocale(UI.en); expect(read(text, 'G'), text).toEqual([1, 2, 3, 4, 5]); }
  });
  it('德文的 H 就是英文的 B；寫 B 會被擋下，因為那是降 B', () => {
    setLocale(UI.de);
    expect(read('G A H C D', 'G')).toEqual([1, 2, 3, 4, 5]);
    expect(() => read('G A B C D', 'G')).toThrow();
    expect(noteName(71)).toBe('H');
    setLocale(UI.en); expect(noteName(71)).toBe('B');
  });
});

describe('作業連結和語言無關', () => {
  const link = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  it('英文老師寫的 B，用德文介面也打得開', () => {
    setLocale(UI.en);
    const token = encodeHomework({ title: 'x', R: 'G A B. C/ | D--- ', position: 'G', hands: 'R', bpm: 66, times: 1 });
    for (const { id } of LOCALES) { setLocale(UI[id]); expect(decodeHomework(token).R, id).toBe('1 2 3. 4/ | 5---'); }
  });
  it('改版前發出去的連結照舊：G 位置的 C D E 是第 1、2、3 個音', () => {
    for (const { id } of LOCALES) { setLocale(UI[id]); expect(decodeHomework(link({ v: 1, t: 'x', r: 'C D E | Do- 5', p: 'G', h: 'R', b: 66, x: 1 })).R, id).toBe('1 2 3 | 1- 5'); }
  });
});

describe('建議語言', () => {
  it('照瀏覽器的偏好順序，沒有就不提示', () => {
    expect(preferred(['pt-BR', 'es-419', 'en'])).toBe('es');
    expect(preferred(['zh-TW'])).toBe('zh');
    expect(preferred(['it'])).toBeNull();
  });
});
