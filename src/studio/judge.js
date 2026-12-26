/**
 * judge.js — 練習的判斷與診斷（純函數）。
 *
 * 診斷的原則跟老師上課一樣：一次只講一件最重要的事，而且要講得出下一步怎麼練。
 */
import { L } from '../i18n/index.js';
import { fingerName, handName } from './theory.js';

/** 「等你彈」：彈對才往下走，不計時。 */
export function createWaitSession(score) {
  let i = 0;
  let pending = new Set();
  const mistakes = [];
  const key = (h, f) => `${h}${f}`;
  const need = () => (score.steps[i] ? score.steps[i].notes.filter((n) => !pending.has(key(n.hand, n.finger))) : []);
  return {
    get index() { return i; },
    get done() { return i >= score.steps.length; },
    get mistakes() { return mistakes; },
    expected: need,
    input(hand, finger) {
      if (i >= score.steps.length) return { ok: false, done: true };
      // 雙手：一手已經對了、另一手沒被看到，使用者會兩手一起重彈，已經對的那手不算錯
      if (pending.has(key(hand, finger))) return { ok: true, advanced: false, done: false };
      const step = score.steps[i];
      const hit = need().find((n) => n.hand === hand && n.finger === finger);
      if (!hit) {
        const want = need().find((n) => n.hand === hand) || need()[0];
        mistakes.push({ index: step.srcIndex ?? step.index, measure: step.measure, hand, want: want.finger, wantHand: want.hand, got: finger });
        return { ok: false, want, done: false };
      }
      pending.add(key(hand, finger));
      if (!need().length) { i++; pending = new Set(); return { ok: true, advanced: true, done: i >= score.steps.length }; }
      return { ok: true, advanced: false, done: false };
    },
  };
}

const median = (a) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * 跟拍結果比對。
 * @param {object} score
 * @param {Array<{hand,finger,t}>} taps  t = 相對第一拍的 ms
 * @param {{bpm:number, latency?:number, autoLatency?:boolean}} opt
 *   latency:已知輸入延遲(ms)。autoLatency:鏡頭輸入時，用這次的中位數修正延遲。
 */
export function judgeTempo(score, taps, { bpm, latency = 0, autoLatency = false }) {
  const beatMs = 60000 / bpm;
  const events = [];
  for (const s of score.steps) for (const n of s.notes) events.push({ ...n, t: s.beat * beatMs, beat: s.beat, index: s.srcIndex ?? s.index, measure: s.measure });

  // 時間窗不能超過「與同手前後音的一半距離」，否則快的地方會配到隔壁的音
  const byHand = (h) => events.filter((e) => e.hand === h);
  for (const h of ['R', 'L']) {
    const list = byHand(h);
    list.forEach((e, k) => {
      const before = k ? (e.t - list[k - 1].t) / 2 : Infinity;
      const after = k < list.length - 1 ? (list[k + 1].t - e.t) / 2 : Infinity;
      e.early = Math.min(before, beatMs * 0.6, 420);
      e.late = Math.min(after, beatMs * 0.6, 420);
    });
  }
  const run = (lat) => {
    const pool = taps.map((p) => ({ ...p, c: p.t - lat, used: false }));
    const res = events.map((e) => ({ ...e, state: 'miss', err: null, got: null }));
    // 先配「音對、時間在窗內」，再把剩下的配成「彈錯指」
    for (const pass of ['ok', 'wrong']) {
      for (const e of res) {
        if (e.state !== 'miss') continue;
        let best = null;
        for (const p of pool) {
          if (p.used || p.hand !== e.hand || (pass === 'ok' && p.finger !== e.finger)) continue;
          const d = p.c - e.t;
          if (d < -e.early || d > e.late) continue;
          if (!best || Math.abs(d) < Math.abs(best.c - e.t)) best = p;
        }
        if (!best) continue;
        best.used = true;
        e.err = best.c - e.t;
        e.got = best.finger;
        e.state = pass === 'ok' ? 'ok' : 'wrong';
      }
    }
    return { res, extra: pool.filter((p) => !p.used).length };
  };

  let used = latency;
  let out = run(used);
  if (autoLatency) {
    const errs = out.res.filter((r) => r.state === 'ok').map((r) => r.err);
    if (errs.length >= 4) {
      const next = Math.max(-60, Math.min(400, used + median(errs)));
      const again = run(next);
      if (again.res.filter((r) => r.state === 'ok').length >= errs.length) { out = again; used = next; }
    }
  }
  // 準時的標準：四分之一拍或 110ms 取大（鏡頭本身有 1–2 幀的誤差）
  const tol = Math.max(110, Math.min(180, beatMs * 0.22));
  for (const r of out.res) if (r.state === 'ok') r.timing = r.err < -tol ? 'early' : r.err > tol ? 'late' : 'on';
  const n = out.res.length || 1;
  const ok = out.res.filter((r) => r.state === 'ok');
  return {
    notes: out.res,
    extra: out.extra,
    latency: used,
    accuracy: ok.length / n,
    onTime: ok.length ? ok.filter((r) => r.timing === 'on').length / ok.length : 0,
    bpm,
  };
}

export const isPass = (r) => r.accuracy >= 0.9 && r.onTime >= 0.8 && r.extra <= Math.max(1, r.notes.length * 0.1);

/** 找出最值得先修的一件事。回傳 { kind, title, how, drill? }。 */
export function diagnose(r, score) {
  const J = L.judge;
  const bad = r.notes.filter((n) => n.state !== 'ok');
  const count = (list, f) => list.reduce((m, x) => m.set(f(x), (m.get(f(x)) || 0) + 1), new Map());
  const top = (m) => [...m.entries()].sort((a, b) => b[1] - a[1])[0];
  const bars = score.offsetMeasure || 0;
  const drill = (measure) => ({ from: measure, to: measure, bpm: Math.max(40, Math.round(r.bpm * 0.75)) });

  if (r.notes.length && r.notes.every((n) => n.state === 'miss')) {
    return { kind: 'silent', title: J.silent[0], how: J.silent[1] };
  }
  const barErr = new Map();
  for (const n of bad) barErr.set(n.measure, (barErr.get(n.measure) || 0) + 1);

  // 1. 固定彈錯的手指
  const pair = top(count(bad.filter((n) => n.state === 'wrong'), (n) => `${n.hand}${n.finger}${n.got}`));
  if (pair && pair[1] >= 2) {
    const [h, want, got] = pair[0];
    const m = bad.find((n) => n.hand === h && n.finger === +want && n.got === +got).measure;
    return { kind: 'finger', title: J.finger(handName(h), fingerName(want), want, got, pair[1]), how: J.tips[want], drill: drill(m), hand: h, finger: +want };
  }
  // 2. 錯誤集中的小節
  if (r.accuracy < 0.9 && bad.length) {
    const [m, k] = top(barErr);
    const inBar = r.notes.filter((n) => n.measure === m).length;
    if (r.accuracy < 0.6) return { kind: 'tempo', title: J.fast[0], how: J.fast[1](Math.max(40, Math.round(r.bpm * 0.75))), slower: Math.max(40, Math.round(r.bpm * 0.75)) };
    return { kind: 'bar', title: J.bar[0](m + 1, inBar, k), how: J.bar[1], drill: drill(m) };
  }
  // 3. 長音沒數滿
  const ok = r.notes.filter((n) => n.state === 'ok');
  const afterLong = ok.filter((n) => { const p = r.notes.filter((q) => q.hand === n.hand && q.beat < n.beat).pop(); return p && p.dur >= 2; });
  const rushed = afterLong.filter((n) => n.timing === 'early');
  if (rushed.length >= 2 && rushed.length / afterLong.length >= 0.4) {
    return { kind: 'long', title: J.long[0], how: J.long[1], drill: drill(rushed[0].measure) };
  }
  // 4. 越彈越快 / 越彈越慢
  if (ok.length >= 8) {
    const third = Math.floor(ok.length / 3);
    const mean = (a) => a.reduce((s, n) => s + n.err, 0) / a.length;
    const drift = mean(ok.slice(-third)) - mean(ok.slice(0, third));
    if (drift < -90) return { kind: 'rush', title: J.rush[0], how: J.rush[1] };
    if (drift > 90) return { kind: 'drag', title: J.drag[0], how: J.drag[1](Math.round(r.bpm * 0.85)), slower: Math.round(r.bpm * 0.85) };
  }
  // 5. 忽快忽慢
  if (r.onTime < 0.8) {
    const off = top(count(ok.filter((n) => n.timing !== 'on'), (n) => n.measure));
    return { kind: 'uneven', title: J.uneven[0], how: J.uneven[1], drill: off ? drill(off[0]) : undefined };
  }
  if (r.extra > Math.max(1, r.notes.length * 0.1)) {
    return { kind: 'extra', title: J.extra[0](r.extra), how: J.extra[1] };
  }
  if (bars < 0) return null;
  return { kind: 'pass', title: J.pass[0], how: J.pass[1](r.bpm + 8), faster: r.bpm + 8 };
}


/** 同一個音連按幾次都算同一處，次數相同時保留先卡住的小節。 */
export function mostMissedMeasure(mistakes) {
  const byBar = new Map();
  for (const { measure, index } of mistakes) {
    if (!byBar.has(measure)) byBar.set(measure, new Set());
    byBar.get(measure).add(index);
  }
  return [...byBar].sort((a, b) => b[1].size - a[1].size)[0]?.[0];
}
