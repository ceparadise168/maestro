/**
 * tapDetector.js — 從手部關鍵點判斷「哪根手指敲了桌子」（純邏輯，無 DOM）。
 *
 * 一般鏡頭看不到指尖到底有沒有碰到桌面，所以不去猜接觸，而是看動作：
 *   抬起 → 快速落下 → 停住。
 * 訊號：指尖相對於指根的高度（以手掌寬為單位），整隻手平移會被抵消。
 * 五根手指一起落下（手腕晃動、放下整隻手）不算敲：落下幅度要明顯大過其他手指的中位數。
 * 相鄰手指會被牽動（抬 4 指時 3、5 指也會動），所以同一時間只認落下幅度最大的那根。
 */

const TIPS = [4, 8, 12, 16, 20];
const KNUCKLES = [5, 9, 13, 17];

export const TAP_DEFAULTS = {
  threshold: 0.13,      // 落下幅度門檻（掌寬）
  minSpeed: 0.9,        // 落下峰值速度門檻（掌寬 / 秒）
  peakWindow: 450,      // 只看最近多少 ms 內的最高點
  settleRatio: 0.35,    // 速度降到峰值的多少視為「停住」
  handRefractory: 95,   // 同一隻手換指的最短間隔 ms
  fingerRefractory: 130,// 同一指重複的最短間隔 ms
  warmup: 350,          // 手剛進畫面先不判
  maxHandSpeed: 2.2,    // 整隻手移動太快時不判（掌寬 / 秒）
  expectedBias: 1.3,    // 期待的那根手指，落下幅度的加權（抵消相鄰手指牽動）
};

const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** 掌寬（像素）；手掌側對鏡頭時掌寬會縮水，用掌長保底。 */
export function palmSize(lm) {
  return Math.max(dist(lm[5], lm[17]), 0.55 * dist(lm[0], lm[9]), 1e-6);
}

export function createTapDetector(options = {}) {
  const cfg = { ...TAP_DEFAULTS, ...options };
  const hands = { R: fresh(), L: fresh() };
  let thresholds = { R: null, L: null };
  let expected = { R: null, L: null };

  function fresh() {
    return { since: null, last: null, size: 0, center: null, handSpeed: 0, lastTap: -1e9, fingers: TIPS.map(() => ({ hist: [], peakV: 0, armed: true, valley: Infinity, floor: Infinity, lastTap: -1e9 })) };
  }

  function updateHand(hand, lm, t) {
    let st = hands[hand];
    if (!lm) {
      if (st.last !== null && t - st.last > 200) hands[hand] = fresh();
      return null;
    }
    if (st.last !== null && t - st.last > 600) st = hands[hand] = fresh();
    if (st.last !== null && t <= st.last) return null;
    const dt = st.last === null ? 0 : (t - st.last) / 1000;
    if (st.since === null) st.since = t;
    const size = palmSize(lm);
    st.size = st.size ? st.size + (size - st.size) * 0.15 : size;

    // 整隻手的移動速度（用指根，不受手指動作影響）
    const c = { x: 0, y: 0 };
    for (const k of KNUCKLES) { c.x += lm[k].x / 4; c.y += lm[k].y / 4; }
    if (st.center && dt) {
      const v = dist(c, st.center) / st.size / dt;
      st.handSpeed += (v - st.handSpeed) * 0.5;
    }
    st.center = c;
    st.last = t;

    const height = TIPS.map((i) => (c.y - lm[i].y) / st.size);
    let best = null;
    const drops = [0, 0, 0, 0, 0];
    height.forEach((s, i) => {
      const f = st.fingers[i];
      const prev = f.hist[f.hist.length - 1];
      f.hist.push({ t, s });
      while (f.hist.length && t - f.hist[0].t > cfg.peakWindow) f.hist.shift();
      if (!prev || !dt) { f.floor = s; return; }
      // 休息高度：往下立刻跟，往上慢慢跟
      f.floor = s < f.floor ? s : f.floor + (s - f.floor) * Math.min(1, dt * 0.6);
      const v = (prev.s - s) / dt; // 正 = 往下
      let peak = f.hist[0];
      for (const p of f.hist) if (p.s >= peak.s) peak = p;
      const drop = peak.s - s;
      drops[i] = drop;
      f.peakV = v > 0 ? Math.max(f.peakV, v) : 0;
      const T = (thresholds[hand] && thresholds[hand][i]) || cfg.threshold;
      if (!f.armed) {
        // 敲完要先抬起來一點，才能再敲
        f.valley = Math.min(f.valley, s);
        if (s - f.valley > T * 0.45) { f.armed = true; f.hist = [{ t, s }]; f.peakV = 0; }
        return;
      }
      if (drop < T || f.peakV < cfg.minSpeed || t - f.lastTap < cfg.fingerRefractory) return;
      // 停住了，或已經回到抬起之前的高度（不必多等一幀）
      const settled = v < f.peakV * cfg.settleRatio || s - f.floor < drop * 0.2;
      const deep = drop > T * 2.2; // 已經落得夠深，不必等停住，少一幀延遲
      if (!settled && !deep) return;
      const score = (drop / T) * (expected[hand] === i + 1 ? cfg.expectedBias : 1);
      if (!best || score > best.score) best = { i, drop, speed: f.peakV, score, s };
    });
    if (!best) return null;
    const bestT = (thresholds[hand] && thresholds[hand][best.i]) || cfg.threshold;
    if (best.drop - median(drops.filter((_, j) => j !== best.i)) < bestT * 0.5) return null;

    // 其他手指正落得更深 → 這根是被牽動的，等那一根
    for (let j = 0; j < 5; j++) {
      if (j === best.i || !st.fingers[j].armed || !st.fingers[j].hist.length) continue;
      const h = st.fingers[j].hist;
      const T = (thresholds[hand] && thresholds[hand][j]) || cfg.threshold;
      const drop = Math.max(...h.map((p) => p.s)) - h[h.length - 1].s;
      if (st.fingers[j].peakV > cfg.minSpeed && (drop / T) * (expected[hand] === j + 1 ? cfg.expectedBias : 1) > best.score) return null;
    }
    // 不論這一下算不算數，同手所有手指重新計算最高點，避免牽動的手指接著誤觸
    const allowed = t - st.since >= cfg.warmup && st.handSpeed < cfg.maxHandSpeed && t - st.lastTap >= cfg.handRefractory;
    st.fingers.forEach((f, j) => {
      const s = f.hist[f.hist.length - 1].s;
      f.hist = [{ t, s }];
      f.peakV = 0;
      if (j === best.i) { f.armed = false; f.valley = s; f.lastTap = t; }
    });
    if (!allowed) return null;
    st.lastTap = t;
    return { hand, finger: best.i + 1, t, drop: best.drop, strength: Math.min(1, 0.45 + best.speed / 12) };
  }

  return {
    /** @param {{R?:Array,L?:Array}} frame 每手 21 點，同一座標單位（x、y 等比例） */
    update(frame, t) {
      return ['R', 'L'].map((h) => updateHand(h, frame[h], t)).filter(Boolean);
    },
    /** 依校正時每根手指的實際幅度設門檻（無名指、小指通常抬得比較低）。 */
    setThresholds(hand, amplitudes) {
      thresholds = { ...thresholds, [hand]: amplitudes ? amplitudes.map((a) => (a ? Math.min(0.24, Math.max(0.08, a * 0.45)) : null)) : null };
    },
    setExpected(next) { expected = { R: null, L: null, ...next }; },
    reset() { hands.R = fresh(); hands.L = fresh(); },
  };
}
