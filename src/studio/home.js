/** home.js — 首頁的互動：不必開鏡頭的試彈、今天的練習、課程列表。 */
import { L } from '../i18n/index.js';
import { h, mount } from './dom.js';
import { LESSONS, extraSongs, findLesson } from './content.js';
import { buildScore, midiFor, noteName } from './theory.js';
import { PIECES } from './content.js';
import { KEYMAP, KEYCAP } from './stage.js';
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
  const original = line.textContent;
  const keyGuide = h('div', { class: 'try-keys', 'aria-hidden': 'true' }, fingers.map((g) => {
    const finger = Number(g.dataset.finger);
    const key = 'R' + finger;
    return h('span', {}, h('kbd', {}, L.keycap[key] || KEYCAP[key]), noteName(midiFor('R', finger)));
  }));
  bar.after(keyGuide);
  const paint = () => {
    const want = !timers.length && i < steps.length ? steps[i].notes[0].finger : 0;
    fingers.forEach((g) => g.classList.toggle('want', Number(g.dataset.finger) === want));
    [...bar.children].forEach((d, k) => d.classList.toggle('on', k < i));
    [...keyGuide.children].forEach((g, k) => g.classList.toggle('current', k + 1 === want));
    stage()?.want(want);
  };
  const sing = (f) => { piano.play(midiFor('R', f)); stage()?.sing(f); };
  const done = () => { line.textContent = L.home.done; };
  const stopAuto = () => { timers.forEach(clearTimeout); timers = []; auto.textContent = L.home.listen; };
  function hit(f) {
    piano.unlock();
    if (timers.length) { stopAuto(); i = 0; }
    else if (i >= steps.length) i = 0;
    sing(f);
    const right = steps[i].notes[0].finger === f;
    if (right) i++;
    const name = noteName(midiFor('R', f));
    if (i === steps.length) done();
    else line.textContent = right ? L.home.right(name, steps.length - i) : L.home.wrong(name);
    paint();
  }
  auto.addEventListener('click', async () => {
    if (timers.length) { stopAuto(); i = 0; line.textContent = original; paint(); return; }
    auto.textContent = L.home.stop;
    i = 0;
    line.textContent = L.home.auto;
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
  return { stop() { if (timers.length) { stopAuto(); i = 0; line.textContent = original; paint(); } }, paint };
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
    h('h2', {}, L.home.today),
    h('p', { class: 'note' }, L.home.days(practiceDays(s), min)),
    h('ol', { class: 'plan' }, plan.map((p) => {
      const l = findLesson(p.id);
      return h('li', { class: p.done ? 'done' : '' }, h('a', { href: planHref(p) }, h('span', { class: 'plan-k' }, L.plan[p.label]), h('span', { class: 'plan-t' }, l.title, p.bar != null && L.home.bar(p.bar + 1)), h('span', { class: 'note' }, p.done ? L.home.did : L.home.about(p.min))));
    })),
    first && h('p', {}, h('a', { class: 'cta', href: planHref(first) }, L.home.start))));
}

export function renderLessons(root) {
  const s = load();
  const item = (l, n) => h('li', {}, h('a', { href: `#/l/${l.id}` },
    h('span', { class: `chip num${s.passed[l.id] ? ' done' : ''}`, 'aria-hidden': 'true' }, s.passed[l.id] ? L.done : n),
    h('span', {}, h('b', {}, l.title), h('span', { class: 'note' }, s.best[l.id]?.bpm ? L.home.best(s.best[l.id].bpm) : L.hands[l.hands]))));
  const stages = [...new Set(LESSONS.map((l) => l.stage))];
  mount(root,
    stages.map((st) => h('div', { class: 'stage-group' }, h('h3', {}, L.stages[st]), h('ol', { class: 'lessons' }, LESSONS.filter((l) => l.stage === st).map((l) => item(l, String(LESSONS.indexOf(l) + 1)))))),
    h('div', { class: 'stage-group' }, h('h3', {}, L.home.free), h('ul', { class: 'lessons' }, extraSongs().map((l) => item(l, '♪')))));
}
