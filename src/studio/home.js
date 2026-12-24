/** home.js — 首頁的互動：不必開鏡頭的試彈、今天的練習、課程列表。 */
import { h, mount } from './dom.js';
import { LESSONS, EXTRA_SONGS, findLesson } from './content.js';
import { buildScore, midiFor, solfegeOf } from './theory.js';
import { PIECES } from './content.js';
import { KEYMAP } from './stage.js';
import { load, dayKey, practiceDays } from './store.js';
import { todayPlan } from './plan.js';

/**
 * 首屏試彈：點小怪，十五下就是一句歡樂頌。
 * `stage()` 回傳 3D 舞台；還沒載入或不支援時是 null，聲音與進度照樣運作。
 */
export function createTryout(root, piano, stage = () => null) {
  const steps = buildScore(PIECES.odeR, 'R').steps.slice(0, 15);
  const fingers = [...root.querySelectorAll('[data-finger]')];
  const line = root.querySelector('[data-try-line]');
  const bar = root.querySelector('[data-try-bar]');
  const auto = root.querySelector('[data-try-auto]');
  mount(bar, steps.map((s) => h('i', { 'data-f': s.notes[0].finger })));
  let i = 0;
  let timers = [];
  const paint = () => {
    const want = !timers.length && i < steps.length ? steps[i].notes[0].finger : 0;
    fingers.forEach((g) => g.classList.toggle('want', Number(g.dataset.finger) === want));
    [...bar.children].forEach((d, k) => d.classList.toggle('on', k < i));
    stage()?.want(want);
  };
  const sing = (f) => { piano.play(midiFor('R', f)); stage()?.sing(f); };
  const done = () => { line.textContent = '這就是貝多芬的〈歡樂頌〉。換你的手指上場。'; };
  const stopAuto = () => { timers.forEach(clearTimeout); timers = []; auto.textContent = '聽牠們唱'; };
  function hit(f) {
    piano.unlock();
    if (timers.length) { stopAuto(); i = 0; }
    else if (i >= steps.length) i = 0;
    sing(f);
    const right = steps[i].notes[0].finger === f;
    if (right) i++;
    const name = solfegeOf(midiFor('R', f));
    if (i === steps.length) done();
    else line.textContent = right ? `${name}！再 ${steps.length - i} 下` : `這是 ${name}。找正在搖的那一隻`;
    paint();
  }
  auto.addEventListener('click', async () => {
    if (timers.length) { stopAuto(); i = 0; paint(); return; }
    auto.textContent = '停';
    i = 0;
    line.textContent = '一隻小怪，就是你的一根手指。';
    timers = [0];
    paint();
    await piano.unlock();
    if (!timers.length) return;
    timers = steps.map((s, k) => setTimeout(() => {
      sing(s.notes[0].finger);
      i = k + 1;
      if (i === steps.length) { stopAuto(); done(); }
      paint();
    }, 150 + s.beat * 480));
  });
  fingers.forEach((g) => {
    const f = Number(g.dataset.finger);
    g.addEventListener('pointerdown', (e) => { if (e.button === 0) hit(f); });
    g.addEventListener('click', (e) => { if (e.detail === 0) hit(f); }); // 鍵盤 Enter / 空白鍵、輔助工具
  });
  window.addEventListener('keydown', (e) => {
    if (document.body.dataset.view !== 'home' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const m = KEYMAP[e.code];
    if (m && m[0] === 'R') hit(m[1]);
  });
  paint();
  return { stop() { if (timers.length) { stopAuto(); i = 0; paint(); } }, paint };
}

const planHref = (p) => `#/l/${p.id}${p.bar != null ? `/${p.bar + 1}` : ''}`;

export function renderToday(root) {
  const s = load();
  if (!s.log.length) { root.hidden = true; return; }
  const plan = todayPlan(s);
  const today = dayKey();
  const min = Math.round(s.log.filter((l) => l.d === today).reduce((m, l) => m + l.sec, 0) / 60);
  const first = plan.find((p) => !p.done) || plan[plan.length - 1];
  root.hidden = false;
  root.parentElement.prepend(root); // 回來練琴的人，第一眼就看到今天要練什麼
  mount(root, h('div', { class: 'in' },
    h('h2', {}, '今天的練習'),
    h('p', { class: 'note' }, `練過 ${practiceDays(s)} 天${min ? `，今天已經練了 ${min} 分鐘` : ''}。每天十分鐘，比週末一次練一小時有用。`),
    h('ol', { class: 'plan' }, plan.map((p) => {
      const l = findLesson(p.id);
      return h('li', { class: p.done ? 'done' : '' }, h('a', { href: planHref(p) }, h('span', { class: 'plan-k' }, p.label), h('span', { class: 'plan-t' }, l.title, p.bar != null && `，第 ${p.bar + 1} 小節`), h('span', { class: 'note' }, p.done ? '練過了' : `約 ${p.min} 分鐘`)));
    })),
    first && h('p', {}, h('a', { class: 'cta', href: planHref(first) }, '開始今天的練習'))));
}

export function renderLessons(root) {
  const s = load();
  const item = (l, n) => h('li', {}, h('a', { href: `#/l/${l.id}` },
    h('span', { class: `chip num${s.passed[l.id] ? ' done' : ''}`, 'aria-hidden': 'true' }, s.passed[l.id] ? '✓' : n),
    h('span', {}, h('b', {}, l.title), h('span', { class: 'note' }, s.best[l.id] ? `最快彈穩：${s.best[l.id].bpm}` : { R: '右手', L: '左手', both: '雙手' }[l.hands]))));
  const stages = [...new Set(LESSONS.map((l) => l.stage))];
  mount(root,
    stages.map((st) => h('div', { class: 'stage-group' }, h('h3', {}, st), h('ol', { class: 'lessons' }, LESSONS.filter((l) => l.stage === st).map((l) => item(l, String(LESSONS.indexOf(l) + 1)))))),
    h('div', { class: 'stage-group' }, h('h3', {}, '想彈就彈'), h('ul', { class: 'lessons' }, EXTRA_SONGS.map((l) => item(l, '♪')))));
}
