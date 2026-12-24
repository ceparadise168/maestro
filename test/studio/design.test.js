import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { COLOR } from '../../src/design/tokens.js';

const read = (p) => readFileSync(p, 'utf8');
const vars = Object.fromEntries([...read('src/design/tokens.css').matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('design system', () => {
  it('canvas 與 3D 用的顏色和 tokens.css 一致', () => {
    for (const [k, v] of Object.entries(COLOR)) expect(vars[k], k).toBe(v);
  });
  it('tokens.css 以外不寫色碼', () => {
    for (const f of ['base', 'components', 'screens']) expect(read(`src/design/${f}.css`).match(/#[0-9a-fA-F]{3,8}\b/g), f).toBeNull();
    for (const f of readdirSync('src/studio').filter((x) => x.endsWith('.js') && x !== 'clay.js')) expect(read(`src/studio/${f}`).match(/['"`]#[0-9a-fA-F]{6}['"`]|rgba?\(/g), f).toBeNull();
  });
  it('文字對比達 WCAG AA', () => {
    const pairs = [
      ...['cream', 'white', 'pink', 'cyan', 'cyan-2', 'f1', 'f2', 'f3', 'f4', 'f5', 'fix-2', 'grape-2'].map((bg) => ['plum', bg]),
      ...['cream', 'white'].flatMap((bg) => ['plum-2', 'fix', 'timing', 'grape'].map((fg) => [fg, bg])),
      ['white', 'grape'], ['cream', 'plum'], ['cream', 'fix'],
    ];
    for (const [fg, bg] of pairs) expect(contrast(vars[fg], vars[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
  });
});
