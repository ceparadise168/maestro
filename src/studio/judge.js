/**
 * judge.js — 練習的判斷與診斷（純函數）。
 *
 * 診斷的原則跟老師上課一樣：一次只講一件最重要的事，而且要講得出下一步怎麼練。
 */
import { FINGER_NAMES, HAND_NAMES } from './theory.js';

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

const FINGER_TIPS = {
  1: '大拇指用側邊輕輕按，不要整根壓下去。',
  2: '食指先抬高一點再放下，其他手指不要動。',
  3: '中指抬起時，手腕保持不動。',
  4: '無名指本來就最難單獨抬起來，每個人都一樣。其他四指放鬆不動，單獨動無名指，慢慢做五下。',
  5: '小指容易整根躺平。讓它站在指尖上，手腕不要往外倒。',
};

/** 找出最值得先修的一件事。回傳 { kind, title, how, drill? }。 */
export function diagnose(r, score) {
  const bad = r.notes.filter((n) => n.state !== 'ok');
  const count = (list, f) => list.reduce((m, x) => m.set(f(x), (m.get(f(x)) || 0) + 1), new Map());
  const top = (m) => [...m.entries()].sort((a, b) => b[1] - a[1])[0];
  const bars = score.offsetMeasure || 0;
  const drill = (measure) => ({ from: measure, to: measure, bpm: Math.max(40, Math.round(r.bpm * 0.75)) });

  if (r.notes.length && r.notes.every((n) => n.state === 'miss')) {
    return { kind: 'silent', title: '這次幾乎沒有收到你的敲擊', how: '手指先抬高約兩公分再放下；或回到設定，重新確認鏡頭看得到十根手指。' };
  }
  const barErr = new Map();
  for (const n of bad) barErr.set(n.measure, (barErr.get(n.measure) || 0) + 1);

  // 1. 固定彈錯的手指
  const pair = top(count(bad.filter((n) => n.state === 'wrong'), (n) => `${n.hand}${n.finger}${n.got}`));
  if (pair && pair[1] >= 2) {
    const [h, want, got] = pair[0];
    const m = bad.find((n) => n.hand === h && n.finger === +want && n.got === +got).measure;
    return { kind: 'finger', title: `${HAND_NAMES[h]}該用 ${want} 指（${FINGER_NAMES[want]}）時，有 ${pair[1]} 次按成 ${got} 指`, how: FINGER_TIPS[want], drill: drill(m), hand: h, finger: +want };
  }
  // 2. 錯誤集中的小節
  if (r.accuracy < 0.9 && bad.length) {
    const [m, k] = top(barErr);
    const inBar = r.notes.filter((n) => n.measure === m).length;
    if (r.accuracy < 0.6) return { kind: 'tempo', title: '這個速度還太快', how: `先降到每分鐘 ${Math.max(40, Math.round(r.bpm * 0.75))} 拍，或回到「等你彈」把每個音找穩。慢慢彈對，比快快彈錯有用。`, slower: Math.max(40, Math.round(r.bpm * 0.75)) };
    return { kind: 'bar', title: `第 ${m + 1} 小節最需要練（${inBar} 個音漏了或錯了 ${k} 個）`, how: '先不要從頭彈。只練這一小節，放慢，連續三次彈對再接回去。', drill: drill(m) };
  }
  // 3. 長音沒數滿
  const ok = r.notes.filter((n) => n.state === 'ok');
  const afterLong = ok.filter((n) => { const p = r.notes.filter((q) => q.hand === n.hand && q.beat < n.beat).pop(); return p && p.dur >= 2; });
  const rushed = afterLong.filter((n) => n.timing === 'early');
  if (rushed.length >= 2 && rushed.length / afterLong.length >= 0.4) {
    return { kind: 'long', title: '長音後面的那個音，常常太早進來', how: '長音按住時，心裡照樣數「二、三、四」，數完才換下一個音。', drill: drill(rushed[0].measure) };
  }
  // 4. 越彈越快 / 越彈越慢
  if (ok.length >= 8) {
    const third = Math.floor(ok.length / 3);
    const mean = (a) => a.reduce((s, n) => s + n.err, 0) / a.length;
    const drift = mean(ok.slice(-third)) - mean(ok.slice(0, third));
    if (drift < -90) return { kind: 'rush', title: '越彈越快了', how: '彈的時候聽著節拍器，每小節第一拍跟它對齊。' };
    if (drift > 90) return { kind: 'drag', title: '越彈越慢，後面跟不上拍子', how: `先用每分鐘 ${Math.round(r.bpm * 0.85)} 拍練穩，再加回來。`, slower: Math.round(r.bpm * 0.85) };
  }
  // 5. 忽快忽慢
  if (r.onTime < 0.8) {
    const off = top(count(ok.filter((n) => n.timing !== 'on'), (n) => n.measure));
    return { kind: 'uneven', title: '音都對了，拍子還不太平均', how: '嘴巴跟著數「一、二、三、四」，手指跟著嘴巴走。', drill: off ? drill(off[0]) : undefined };
  }
  if (r.extra > Math.max(1, r.notes.length * 0.1)) {
    return { kind: 'extra', title: `多敲了 ${r.extra} 下`, how: '沒輪到的手指放鬆不動，只動要彈的那一根。' };
  }
  if (bars < 0) return null;
  return { kind: 'pass', title: '這個速度你已經彈穩了', how: `下一次把速度加到每分鐘 ${r.bpm + 8} 拍，或換下一課。`, faster: r.bpm + 8 };
}
