/**
 * keybed.js — 畫在桌面上的琴鍵（純幾何）。
 *
 * 琴鍵來找你的手：手放穩後，依五根指尖排出五個白鍵，之後就固定在桌面上；
 * 手移開一段距離、又停下來，琴鍵才會跟過去。判斷彈了哪個音靠的是手指，不是座標。
 */
import { POSITIONS } from './theory.js';
import { palmSize } from './tapDetector.js';

const TIPS = [4, 8, 12, 16, 20];

/**
 * 由指尖算出琴鍵。每個白鍵的邊界取相鄰指尖的中點，所以指尖一定落在自己的鍵上，
 * 不會出現「手指明明在這裡，琴鍵卻畫在旁邊」。
 */
export function fitKeybed(lm) {
  const S = palmSize(lm);
  const tips = TIPS.map((i) => lm[i]);
  // 橫向：食指到小指的連線，傾斜最多 12 度（單看 2D 畫面，太斜的琴鍵會不像躺在桌上）
  const d = { x: tips[4].x - tips[1].x, y: tips[4].y - tips[1].y };
  const sign = d.x < 0 ? -1 : 1;
  const tilt = Math.max(-0.21, Math.min(0.21, Math.atan2(d.y, Math.abs(d.x) || 1)));
  const ux = sign * Math.cos(tilt); const uy = Math.sin(tilt);
  let vx = -uy; let vy = ux;
  const kx = (lm[5].x + lm[17].x) / 2; const ky = (lm[5].y + lm[17].y) / 2;
  const cx = (tips[1].x + tips[4].x) / 2; const cy = (tips[1].y + tips[4].y) / 2;
  if (vx * (cx - kx) + vy * (cy - ky) < 0) { vx = -vx; vy = -vy; }
  const along = tips.map((p) => (p.x - cx) * ux + (p.y - cy) * uy);
  const depth = tips.map((p) => (p.x - cx) * vx + (p.y - cy) * vy);
  const mid = (i) => (along[i] + along[i + 1]) / 2;
  const edges = [along[0] - (mid(0) - along[0]), mid(0), mid(1), mid(2), mid(3), along[4] + (along[4] - mid(3))];
  return { x: cx, y: cy, ux, uy, vx, vy, e0: edges[0], e1: edges[1], e2: edges[2], e3: edges[3], e4: edges[4], e5: edges[5], near: Math.min(...depth) - S * 0.35, far: Math.max(...depth) + S * 0.3, size: S };
}

/**
 * 還沒看到手的時候，琴鍵先擺在畫面中下方等著。
 * 這樣一打開鏡頭就有琴鍵，也看得出手該放哪裡。
 */
export function restKeybed(W, H, hand, view, both = false) {
  const front = view !== 'user';
  const right = hand === 'R';
  const w = W * (both ? 0.4 : 0.56);
  // 影像未鏡像：對面拍時，右手在影像左邊、大拇指朝右
  const x = both ? W * (right === front ? 0.26 : 0.74) : W / 2;
  const ux = right === front ? -1 : 1;
  const e = [0, 1, 2, 3, 4, 5].map((i) => (i / 5 - 0.5) * w);
  return { x, y: H * 0.66, ux, uy: 0, vx: 0, vy: front ? 1 : -1, e0: e[0], e1: e[1], e2: e[2], e3: e[3], e4: e[4], e5: e[5], near: -H * 0.2, far: H * 0.2, size: w * 0.4 };
}

const mix = (a, b, k) => {
  const o = {};
  for (const key of Object.keys(b)) o[key] = a[key] + (b[key] - a[key]) * k;
  return o;
};

/** 讓琴鍵黏在桌面上：手停穩才重新對位。 */
export function createKeybedAnchor() {
  let cur = null;
  let target = null;
  let lastRaw = null;
  let stillSince = 0;
  return {
    update(lm, t) {
      if (!lm) return cur;
      const raw = fitKeybed(lm);
      if (!cur) { cur = raw; target = raw; lastRaw = raw; stillSince = t; return cur; }
      const S = raw.size;
      const moved = Math.hypot(raw.x - lastRaw.x, raw.y - lastRaw.y) > S * 0.06;
      if (moved) { stillSince = t; lastRaw = raw; }
      const off = Math.hypot(raw.x - target.x, raw.y - target.y) > S * 0.28 || Math.abs((raw.e5 - raw.e0) - (target.e5 - target.e0)) > S * 0.4;
      if (off && t - stillSince > 260) target = raw;
      cur = mix(cur, target, 0.25);
      return cur;
    },
    reset() { cur = target = lastRaw = null; },
  };
}

/** 白鍵上靠指尖側的一點，給還沒套到手指上的小怪站。 */
export function keySpot(bed, finger) {
  const a = (bed[`e${finger - 1}`] + bed[`e${finger}`]) / 2;
  const v = bed.near + (bed.far - bed.near) * 0.7;
  return { x: bed.x + bed.ux * a + bed.vx * v, y: bed.y + bed.uy * a + bed.vy * v };
}

/** 白鍵與黑鍵的四邊形。view = front 時，離鏡頭近的那端（指尖側）畫大一點。 */
export function keyQuads(bed, hand, position, view) {
  const [n, f0] = view === 'front' ? [0.93, 1.06] : [1.06, 0.93];
  const edges = [bed.e0, bed.e1, bed.e2, bed.e3, bed.e4, bed.e5];
  const pt = (a, k) => { // k:0 = 手腕側，1 = 指尖側
    const x = a * (n + (f0 - n) * k);
    const v = bed.near + (bed.far - bed.near) * k;
    return { x: bed.x + bed.ux * x + bed.vx * v, y: bed.y + bed.uy * x + bed.vy * v };
  };
  const quad = (a, b, v0, v1) => [pt(a, v0), pt(b, v0), pt(b, v1), pt(a, v1)];
  const white = [];
  const black = [];
  const midi = POSITIONS[position][hand];
  for (let f = 1; f <= 5; f++) {
    white.push({ finger: f, midi: midi[f - 1], poly: quad(edges[f - 1], edges[f], 0, 1) });
    // 全音之間才有黑鍵；只當作認鍵盤的參考，會被手蓋住，跟真的琴一樣
    if (f < 5 && Math.abs(midi[f] - midi[f - 1]) === 2) {
      const w = Math.min(Math.abs(edges[f + 1] - edges[f]), Math.abs(edges[f] - edges[f - 1])) * 0.28 * Math.sign(edges[f + 1] - edges[f]);
      black.push({ poly: quad(edges[f] - w, edges[f] + w, 0.5, 1) });
    }
  }
  return { white, black };
}
