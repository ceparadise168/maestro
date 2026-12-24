/**
 * plan.js — 今天練什麼（純函數）。label 是 L.plan 的鍵。順序跟老師排的一樣：暖身 → 先修昨天卡住的 → 再學新的。
 */
import { LESSONS, findLesson } from './content.js';
import { dayKey } from './store.js';

export function nextLesson(state) {
  return LESSONS.find((l) => !state.passed[l.id]) || null;
}

export function todayPlan(state, now = new Date()) {
  const today = dayKey(now);
  const doneToday = (id) => state.log.some((l) => l.d === today && l.id === id);
  const next = nextLesson(state);
  const plan = [];
  const useLeft = state.passed.l8;
  if (state.log.length) {
    const id = !state.passed.l4 ? 'l1' : useLeft && now.getDate() % 2 ? 's-ringL' : 'l5';
    if (!next || next.id !== id) plan.push({ kind: 'warm', id, label: 'warm', min: 1, done: doneToday(id) });
  }
  const weak = state.weak.find((w) => findLesson(w.id)); // 老師作業的弱點不在課程清單裡
  if (weak) {
    plan.push({ kind: 'weak', id: weak.id, bar: weak.bar, label: 'weak', min: 2, done: false });
  } else {
    // 沒有弱點就複習最久沒碰的一課
    const passed = LESSONS.filter((l) => state.passed[l.id] && l.id !== 'l1' && l.id !== 'l5' && !plan.some((p) => p.id === l.id));
    const last = (id) => state.log.reduce((m, l) => (l.id === id ? l.d : m), '');
    const old = passed.sort((a, b) => last(a.id).localeCompare(last(b.id)))[0];
    if (old) plan.push({ kind: 'review', id: old.id, label: 'review', min: 2, done: doneToday(old.id) });
  }
  if (next) plan.push({ kind: 'new', id: next.id, label: state.log.some((l) => l.id === next.id) ? 'cont' : 'new', min: 5, done: false });
  return plan;
}
