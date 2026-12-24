import { describe, it, expect } from 'vitest';
import { createTapDetector } from '../../src/studio/tapDetector.js';
import { handAt, liftCurve, COUPLE, rng } from './hands.js';

function play(seq, { fps = 30, amp = 0.32, noise = 0.012, seed = 7, drift = 0, expected = false, side = 'R' } = {}) {
  const det = createTapDetector();
  const r = rng(seed);
  const n = () => (r() + r() + r() - 1.5) * noise * 80 * 1.6;
  const out = [];
  const end = seq[seq.length - 1].t + 600;
  for (let t = 0; t < end; t += 1000 / fps) {
    const lifts = [0, 0, 0, 0, 0];
    for (const s of seq) {
      const h = liftCurve(t, s.t, amp * (s.finger >= 4 ? 0.75 : 1));
      if (h) COUPLE[s.finger - 1].forEach((c, i) => { lifts[i] += h * c; });
    }
    if (expected) { const nx = seq.find((s) => s.t > t - 60); det.setExpected({ [side]: nx ? nx.finger : null }); }
    const lm = handAt({ side, cx: 200 + drift * t, lifts }).map((p) => ({ x: p.x + n(), y: p.y + n() }));
    out.push(...det.update({ [side]: lm }, t));
  }
  return out;
}
/** 在空中彈：手指往下按再彈回來，整隻手同時在飄、上下晃。 */
function playInAir(seq, { fps = 30, amp = 0.32, seed = 1 } = {}) {
  const det = createTapDetector();
  const r = rng(seed);
  const n = () => (r() + r() + r() - 1.5) * 1.5;
  const dip = (d) => (d < -120 || d > 260 ? 0 : d < 0 ? Math.sin(((d + 120) / 120) * (Math.PI / 2)) : d < 50 ? 1 : 1 - (d - 50) / 210);
  const out = [];
  for (let t = 0; t < seq[seq.length - 1].t + 700; t += 1000 / fps) {
    const pitch = 0.05 * Math.sin(t / 227 + seed);
    const lifts = [pitch, pitch, pitch, pitch, pitch];
    let bob = 0;
    for (const s of seq) { const h = amp * (s.finger >= 4 ? 0.75 : 1) * dip(t - s.t); COUPLE[s.finger - 1].forEach((c, i) => { lifts[i] -= h * c; }); bob += h * 15; }
    const nx = seq.find((s) => s.t > t - 60);
    det.setExpected({ R: nx ? nx.finger : null });
    const lm = handAt({ cx: 200 + 24 * Math.cos(t / 530), cy: 200 + 24 * Math.sin(t / 455 + seed) + bob, lifts });
    out.push(...det.update({ R: lm.map((p) => ({ x: p.x + n(), y: p.y + n() })) }, t));
  }
  return out.map((x) => x.finger);
}
const melody = [3, 3, 4, 5, 5, 4, 3, 2, 1, 1, 2, 3, 3, 2, 2].map((finger, i) => ({ finger, t: 1200 + i * 600 }));

describe('tapDetector', () => {
  it('30fps 有雜訊與相鄰牽動時,歡樂頌每個音都判對', () => {
    for (let seed = 1; seed <= 8; seed++) expect(play(melody, { seed }).map((x) => x.finger)).toEqual(melody.map((m) => m.finger));
  });
  it('左手也一樣', () => {
    expect(play(melody, { side: 'L' }).map((x) => x.finger)).toEqual(melody.map((m) => m.finger));
  });
  it('觸發時間落在實際碰桌 -60 到 +80ms 之間', () => {
    const got = play(melody);
    got.forEach((g, i) => { expect(g.t - melody[i].t).toBeGreaterThan(-60); expect(g.t - melody[i].t).toBeLessThan(80); });
  });
  it('手放著不動、只有雜訊,不會誤觸', () => {
    for (let seed = 1; seed <= 10; seed++) expect(play([{ finger: 1, t: 30000 }], { amp: 0, seed })).toEqual([]);
  });
  it('整隻手慢慢平移不會誤觸', () => {
    expect(play([{ finger: 1, t: 4000 }], { amp: 0, drift: 0.03 })).toEqual([]);
  });
  it('八分音符速度(300ms 一下)不漏', () => {
    const fast = [1, 2, 3, 4, 5, 4, 3, 2, 1].map((finger, i) => ({ finger, t: 1200 + i * 300 }));
    expect(play(fast, { fps: 60 }).map((x) => x.finger)).toEqual(fast.map((m) => m.finger));
  });
  it('手剛進畫面的前 350ms 不判', () => {
    expect(play([{ finger: 2, t: 250 }])).toEqual([]);
  });
  it('期待提示不會把清楚的錯指改成對的', () => {
    const det = createTapDetector();
    const out = [];
    for (let t = 0; t < 2000; t += 33) {
      det.setExpected({ R: 4 });
      const h = liftCurve(t, 1200, 0.32);
      out.push(...det.update({ R: handAt({ lifts: COUPLE[2].map((c) => c * h) }) }, t));
    }
    expect(out.map((x) => x.finger)).toEqual([3]);
  });
  it('手懸在空中、整隻手在飄也判得對', () => {
    for (const fps of [10, 15, 30]) for (let seed = 1; seed <= 4; seed++) expect(playInAir(melody, { fps, seed }), `${fps}fps #${seed}`).toEqual(melody.map((m) => m.finger));
  });
  it('手懸在空中飄、但沒有彈，不會誤觸', () => {
    for (let seed = 1; seed <= 6; seed++) expect(playInAir(melody, { amp: 0, seed })).toEqual([]);
  });
});
