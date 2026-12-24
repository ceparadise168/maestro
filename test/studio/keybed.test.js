import { describe, it, expect } from 'vitest';
import { fitKeybed, keyQuads, createKeybedAnchor } from '../../src/studio/keybed.js';
import { handAt } from './hands.js';

const inside = (p, poly) => poly.reduce((c, a, i) => { const b = poly[(i + 1) % poly.length]; return (a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x ? !c : c; }, false);

describe('桌面琴鍵', () => {
  for (const side of ['R', 'L']) for (const pos of ['C', 'G']) {
    it(`${side} ${pos}：每根指尖都在自己的鍵上`, () => {
      const lm = handAt({ side });
      const { white, black } = keyQuads(fitKeybed(lm), side, pos, 'front');
      white.forEach((k, i) => expect(inside(lm[4 + i * 4], k.poly), `${i + 1} 指`).toBe(true));
      expect(black.length).toBe(3);
    });
  }
  it('抬手指時琴鍵不動；整隻手移開並停住才跟過去', () => {
    const a = createKeybedAnchor();
    const x0 = a.update(handAt(), 0).x;
    for (let t = 33; t < 600; t += 33) a.update(handAt({ lifts: [0, 0, 0.3, 0.1, 0] }), t);
    expect(a.update(handAt(), 633).x).toBeCloseTo(x0, 1);
    for (let t = 666; t < 2600; t += 33) a.update(handAt({ cx: 300 }), t);
    expect(a.update(handAt({ cx: 300 }), 2633).x).toBeCloseTo(x0 + 100, 0);
  });
});
