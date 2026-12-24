import { describe, it, expect } from 'vitest';
import { parseNotation, buildScore, relay, sliceScore, NotationError } from '../../src/studio/theory.js';
import { PIECES, LESSONS, EXTRA_SONGS, resolvePiece, findLesson } from '../../src/studio/content.js';
import { createWaitSession, judgeTempo, diagnose, isPass } from '../../src/studio/judge.js';
import { assignHands } from '../../src/studio/handModel.js';
import { encodeHomework, decodeHomework, encodeReport, decodeReport, musicbox } from '../../src/studio/share.js';
import { applyResult } from '../../src/studio/store.js';
import { todayPlan } from '../../src/studio/plan.js';
import { handAt } from './hands.js';

const blank = { log: [], passed: {}, best: {}, weak: [] };

describe('簡譜', () => {
  it('時值', () => {
    expect(parseNotation('3. 2/ 2- 0 1').map((n) => [n.degree, n.beat, n.dur])).toEqual([[3, 0, 1.5], [2, 1.5, 0.5], [2, 2, 2], [1, 5, 1]]);
    expect(parseNotation('1 - - |C').map((n) => [n.degree, n.dur])).toEqual([[1, 3], [1, 1]]);
  });
  it('看不懂就丟出說得清楚的錯誤', () => { expect(() => parseNotation('1 6')).toThrow(NotationError); });
  it('兩手接力：拆成左右手，合起來一次一個音，順序不變', () => {
    const p = relay('g a/ b/ C- | 0 D. E/ e');
    expect([p.R, p.L]).toEqual(['0 0/ 0/ 1- | 0 2. 3/ 0', '3 4/ 5/ 0- | 0 0. 0/ 1']);
    expect(buildScore(p).steps.map((s) => s.notes.map((n) => [n.hand, n.finger, n.midi]))).toEqual([[['L', 3, 55]], [['L', 2, 57]], [['L', 1, 59]], [['R', 1, 60]], [['R', 2, 62]], [['R', 3, 64]], [['L', 5, 52]]]);
  });
  it('左手方向相反', () => { expect(buildScore({ L: '1 5' }).steps.map((s) => [s.notes[0].finger, s.notes[0].midi])).toEqual([[5, 48], [1, 55]]); });
});

describe('教材', () => {
  it('每一首左右手拍數一致、剛好填滿小節', () => {
    for (const [id, p] of Object.entries(PIECES)) {
      if (p.random) continue;
      if (p.R && p.L) expect(parseNotation(p.R).totalBeats, id).toBe(parseNotation(p.L).totalBeats);
      for (const h of ['R', 'L']) if (p[h]) p[h].split('|').forEach((bar, i) => expect(parseNotation(bar).totalBeats, `${id}.${h} 第${i + 1}小節`).toBe(p.beatsPerBar || 4));
    }
  });
  it('每一課都能展開成樂譜', () => {
    for (const l of [...LESSONS, ...EXTRA_SONGS]) expect(buildScore(resolvePiece(l.piece), l.hands).steps.length, l.id).toBeGreaterThan(4);
    expect(findLesson('nope')).toBe(null);
  });
});

const ode = buildScore(PIECES.odeR, 'R');
const perfect = (score, bpm, f = (n, e) => e) => score.steps.flatMap((s) => s.notes.map((n) => f(n, { hand: n.hand, finger: n.finger, t: (s.beat * 60000) / bpm }, s))).filter(Boolean);

describe('等你彈', () => {
  it('錯了停在原地,雙手要都到才前進', () => {
    const s = createWaitSession(buildScore(PIECES.ode, 'both'));
    expect(s.input('R', 4).ok).toBe(false);
    expect(s.input('R', 3)).toMatchObject({ ok: true, advanced: false });
    expect(s.input('L', 5)).toMatchObject({ ok: true, advanced: true });
    expect(s.index).toBe(1);
    expect(s.mistakes).toMatchObject([{ want: 3, got: 4 }]);
  });
});

describe('跟拍判斷', () => {
  it('完美演奏通過', () => {
    const r = judgeTempo(ode, perfect(ode, 80), { bpm: 80 });
    expect(r.accuracy).toBe(1); expect(isPass(r)).toBe(true); expect(diagnose(r, ode).kind).toBe('pass');
  });
  it('鏡頭固定延遲 150ms 會被扣掉', () => {
    const r = judgeTempo(ode, perfect(ode, 80, (n, e) => ({ ...e, t: e.t + 150 })), { bpm: 80, autoLatency: true });
    expect(r.latency).toBeCloseTo(150, 0); expect(isPass(r)).toBe(true);
  });
  it('指出 4 指老是按成 3 指,並給出單小節練習', () => {
    const r = judgeTempo(ode, perfect(ode, 80, (n, e) => ({ ...e, finger: e.finger === 4 ? 3 : e.finger })), { bpm: 80 });
    const d = diagnose(r, ode);
    expect(d.kind).toBe('finger'); expect(d.title).toContain('4 指'); expect(d.title).toContain('3 指'); expect(d.drill.from).toBe(0);
  });
  it('指出錯誤集中的小節', () => {
    const r2 = judgeTempo(ode, perfect(ode, 80, (n, e, s) => (s.measure === 2 ? null : e)), { bpm: 80 });
    expect(diagnose(r2, ode)).toMatchObject({ kind: 'bar', drill: { from: 2, to: 2 } });
  });
  it('長音沒數滿', () => {
    const s = buildScore(PIECES.long, 'R');
    const r = judgeTempo(s, perfect(s, 66, (n, e) => (e.t ? { ...e, t: e.t - 250 } : e)), { bpm: 66 });
    expect(diagnose(r, s).kind).toBe('long');
  });
  it('越彈越快', () => {
    const s = buildScore(PIECES.steady, 'R');
    const r = judgeTempo(s, perfect(s, 66, (n, e) => ({ ...e, t: e.t * 0.977 })), { bpm: 66 });
    expect(diagnose(r, s).kind).toBe('rush');
  });
  it('完全沒敲到,不會說成彈太快', () => { expect(diagnose(judgeTempo(ode, [], { bpm: 80 }), ode).kind).toBe('silent'); });
  it('單小節切片保留原本的音符編號', () => {
    const s = sliceScore(ode, 1, 1);
    expect(s.steps[0]).toMatchObject({ index: 0, beat: 0, srcIndex: 4 });
  });
});

describe('左右手判斷', () => {
  const R = handAt({ side: 'R', cx: 150 }); const L = handAt({ side: 'L', cx: 450 });
  it('雙手：只有一手被判到時，兩手一起重彈不算錯', () => {
    const w = createWaitSession(buildScore({ R: '1 2 3 4', L: '1 2 3 4' }, 'both'));
    w.input('R', 1);
    expect(w.input('R', 1).ok).toBe(true);
    expect(w.input('L', 5).advanced).toBe(true); // 左手 C 位置的 Do 是小指
    expect(w.mistakes).toEqual([]);
  });
  it('手舉在空中、指尖朝上時，靠模型標籤仍認得是在對面拍', () => {
    const up = handAt({ side: 'R' }).map((p) => ({ x: p.x, y: 400 - p.y })); // 右手掌心朝鏡頭
    const a = assignHands([up], null, null, ['R']);
    expect(a.view).toBe('front'); expect(Object.keys(a.hands)).toEqual(['R']);
    expect(assignHands([up], null, null, ['L']).view).toBe('user'); // 從自己這側拍左手手背
  });
  it('單手的課：畫面裡只有一隻手就當成要練的那隻', () => {
    expect(Object.keys(assignHands([handAt({ side: 'L' })], 'front', 'R', ['L']).hands)).toEqual(['R']);
  });
  it('鏡頭在對面', () => {
    const a = assignHands([L, R]);
    expect(a.view).toBe('front'); expect(a.hands.R).toBe(R); expect(a.hands.L).toBe(L);
    expect(Object.keys(assignHands([R]).hands)).toEqual(['R']); expect(Object.keys(assignHands([L]).hands)).toEqual(['L']);
  });
  it('鏡頭在自己這一側(整個畫面轉 180 度)', () => {
    const flip = (lm) => lm.map((p) => ({ x: 600 - p.x, y: 400 - p.y }));
    const a = assignHands([flip(R)]);
    expect(a.view).toBe('user'); expect(Object.keys(a.hands)).toEqual(['R']);
  });
});

describe('作業與回報連結', () => {
  it('來回一致,含中文', () => {
    const hw = { title: '生日歌片段', R: '1 1 2 1', hands: 'R', bpm: 60, note: '第 2 小節放慢', who: '小明', times: 3 };
    expect(decodeHomework(encodeHomework(hw))).toMatchObject(hw);
    const rep = { title: 'a', date: '2026-12-24', accuracy: 92, onTime: 80, bpm: 60, tries: 4, minutes: 6, finding: 'x', bars: [100, 50] };
    expect(decodeReport(encodeReport(rep))).toMatchObject(rep);
  });
  it('壞掉的網址回 null', () => {
    expect(decodeHomework('abc')).toBe(null); expect(decodeHomework('')).toBe(null);
    for (const v of [1, 2, 3]) expect(decodeHomework(Buffer.from(JSON.stringify({ v, t: 'x', r: v === 3 ? '1 2' : '9 9', h: 'R', b: 60 })).toString('base64url')), `v${v}`).toBe(null);
    expect(() => encodeHomework({ title: 'x', R: '9 9', hands: 'R', bpm: 60 })).toThrow();
  });
  it('官網連結的錨點放在參數後面', () => { expect(musicbox('/#tuition', 'x')).toBe('https://musicboxpiano.com/?utm_source=maestro&utm_medium=referral&utm_campaign=x#tuition'); });
});

describe('今日練習', () => {
  it('第一次來只有一課', () => { expect(todayPlan(blank).map((p) => p.id)).toEqual(['l1']); });
  it('先修弱點再學新的;弱點過關後移除', () => {
    let s = applyResult(blank, { id: 'l1', bpm: 60, accuracy: 1, full: true, pass: true });
    s = applyResult(s, { id: 'l2', bpm: 66, accuracy: 0.7, full: true, pass: false, weakBar: 1 });
    expect(todayPlan(s).map((p) => p.kind)).toEqual(['warm', 'weak', 'new']);
    s = applyResult(s, { id: 'l2', bpm: 50, accuracy: 1, clearedBar: 1 });
    expect(s.weak).toEqual([]);
  });
});
