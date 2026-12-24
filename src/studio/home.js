/** home.js — 首頁的互動：不必開鏡頭的試彈、今天的練習、課程列表。 */
import { h, mount } from './dom.js';
import { LESSONS, EXTRA_SONGS, findLesson } from './content.js';
import { buildScore, midiFor, solfegeOf } from './theory.js';
import { PIECES } from './content.js';
import { KEYMAP } from './stage.js';
import { load, dayKey, practiceDays } from './store.js';
import { todayPlan } from './plan.js';

/** 首屏試彈：照著發亮的手指點，十五下就是一句歡樂頌。 */
export function createTryout(root, piano) {
  const steps = buildScore(PIECES.odeR, 'R').steps.slice(0, 15);
  const fingers = [...root.querySelectorAll('[data-finger]')];
  const line = root.querySelector('[data-try-line]');
  const bar = root.querySelector('[data-try-bar]');
  let i = 0;
  const paint = () => {
    fingers.forEach((g) => g.classList.toggle('want', i < steps.length && Number(g.dataset.finger) === steps[i].notes[0].finger));
    bar.style.transform = `scaleX(${i / steps.length})`;
  };
  function hit(f) {
    piano.unlock().then?.(() => {});
    const midi = midiFor('R', f);
    piano.play(midi);
    const g = fingers.find((x) => Number(x.dataset.finger) === f);
    g.classList.remove('hit');
    void g.getBoundingClientRect();
    g.classList.add('hit');
    if (i >= steps.length) return;
    if (steps[i].notes[0].finger === f) i++;
    if (i === steps.length) line.textContent = '你剛剛彈了貝多芬的〈歡樂頌〉。現在換成真的手，在桌上彈。';
    else line.textContent = i === 0 ? `${solfegeOf(midi)}。先點發亮的那根手指` : `${solfegeOf(midi)}（${f} 指），再 ${steps.length - i} 下`;
    paint();
  }
  fingers.forEach((g) => {
    const f = Number(g.dataset.finger);
    g.addEventListener('pointerdown', (e) => { e.preventDefault(); hit(f); });
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hit(f); } });
  });
  const onKey = (e) => {
    if (document.body.dataset.view !== 'home' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const m = KEYMAP[e.code];
    if (m && m[0] === 'R') hit(m[1]);
  };
  window.addEventListener('keydown', onKey);
  paint();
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
  mount(root,
    h('h2', {}, '今天的練習'),
    h('p', { class: 'note' }, `練過 ${practiceDays(s)} 天${min ? `，今天已經練了 ${min} 分鐘` : ''}。每天十分鐘，比週末一次練一小時有用。`),
    h('ol', { class: 'plan' }, plan.map((p) => {
      const l = findLesson(p.id);
      return h('li', { class: p.done ? 'done' : '' }, h('a', { href: planHref(p) }, h('span', { class: 'plan-k' }, p.label), h('span', { class: 'plan-t' }, l.title, p.bar != null && `，第 ${p.bar + 1} 小節`), h('span', { class: 'note' }, p.done ? '練過了' : `約 ${p.min} 分鐘`)));
    })),
    first && h('p', {}, h('a', { class: 'cta', href: planHref(first) }, '開始今天的練習')));
}

export function renderLessons(root) {
  const s = load();
  const item = (l, n) => h('li', {}, h('a', { href: `#/l/${l.id}` },
    h('span', { class: 'num', 'aria-hidden': 'true' }, s.passed[l.id] ? '✓' : n),
    h('span', {}, h('b', {}, l.title), h('span', { class: 'note' }, s.best[l.id] ? `最快彈穩：${s.best[l.id].bpm}` : { R: '右手', L: '左手', both: '雙手' }[l.hands]))));
  const stages = [...new Set(LESSONS.map((l) => l.stage))];
  mount(root,
    stages.map((st) => h('div', { class: 'stage-group' }, h('h3', {}, st), h('ol', { class: 'lessons' }, LESSONS.filter((l) => l.stage === st).map((l) => item(l, String(LESSONS.indexOf(l) + 1)))))),
    h('div', { class: 'stage-group' }, h('h3', {}, '想彈就彈'), h('ul', { class: 'lessons' }, EXTRA_SONGS.map((l) => item(l, '♪')))));
}
