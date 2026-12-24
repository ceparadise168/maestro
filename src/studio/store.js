/** store.js — 練習紀錄。只存在這台裝置的瀏覽器裡，不上傳。 */
const KEY = 'maestro.v1';
const blank = () => ({ log: [], passed: {}, best: {}, weak: [], latency: null, calib: null, input: null, hw: null });

let cache = null;
export function load() {
  if (cache) return cache;
  try { cache = { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { cache = blank(); }
  return cache;
}
export function save(patch) {
  cache = { ...load(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* 私密瀏覽可能不給存，仍可繼續練 */ }
  return cache;
}

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** 純函數：把一次練習併進紀錄（方便測試）。 */
export function applyResult(state, r, now = new Date()) {
  const log = [...state.log, { d: dayKey(now), id: r.id, bpm: r.bpm || 0, acc: Math.round(r.accuracy * 100), on: Math.round((r.onTime ?? 1) * 100), sec: Math.round(r.seconds || 0), full: !!r.full }].slice(-400);
  const next = { ...state, log };
  if (r.full && r.pass) {
    next.passed = { ...state.passed, [r.id]: dayKey(now) };
    const b = state.best[r.id];
    if (!b || r.bpm > b.bpm) next.best = { ...state.best, [r.id]: { bpm: r.bpm } };
  }
  // 弱點清單：同一課同一小節只留一筆；練過就移除
  if (r.weakBar != null) next.weak = [{ id: r.id, bar: r.weakBar, bpm: r.bpm }, ...state.weak.filter((w) => !(w.id === r.id && w.bar === r.weakBar))].slice(0, 6);
  if (r.clearedBar != null) next.weak = state.weak.filter((w) => !(w.id === r.id && w.bar === r.clearedBar));
  return next;
}
export const record = (r) => save(applyResult(load(), r));
export const practiceDays = (state) => new Set(state.log.map((l) => l.d)).size;
