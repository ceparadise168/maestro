import '../design/index.css';
import { L, base } from '../i18n/index.js';
import { langHint } from './lang.js';
import { createPiano } from '../studio/piano.js';
import { createTryout, renderToday, renderLessons } from '../studio/home.js';
import { openPractice } from '../studio/practice.js';
import { renderReport } from '../studio/report.js';
import { findLesson } from '../studio/content.js';
import { decodeHomework, decodeReport } from '../studio/share.js';
import { h, mount } from '../studio/dom.js';

/** HTML 先設定好語言再呼叫。 */
export function start() {
  const piano = createPiano();
  const landing = document.getElementById('landing');
  const app = document.getElementById('app');
  const title = document.title;
  let close = null;
  let homeScroll = 0;

  const broken = (what) => mount(app, h('div', { class: 'narrow' }, h('h1', {}, L.route.broken), h('p', {}, L.route.brokenHow(what)), h('p', {}, h('a', { class: 'btn', href: '#/' }, L.route.home))));

  function route() {
    close?.();
    close = null;
    let hash = location.hash.slice(1);
    try { hash = decodeURIComponent(hash); } catch { /* 網址裡有壞掉的 % */ }
    const isApp = /^\/(l\/|keys|start|hw=|report=)/.test(hash);
    if (isApp && !landing.hidden) homeScroll = scrollY;
    landing.hidden = isApp;
    app.hidden = !isApp;
    document.body.dataset.view = isApp ? 'app' : 'home';
    app.replaceChildren();
    if (!isApp) {
      document.title = title;
      renderToday(document.getElementById('today'));
      renderLessons(document.getElementById('lesson-list'));
      if (hash && !hash.startsWith('/')) document.getElementById(hash)?.scrollIntoView();
      else scrollTo(0, homeScroll);
      return;
    }
    tryout.stop();
    scrollTo(0, 0);
    if (hash === '/keys') {
      const lesson = findLesson('l1');
      document.title = `${lesson.title}|Maestro`;
      close = openPractice({ root: app, piano, lesson, start: { keys: true } });
    } else if (hash.startsWith('/start')) {
      const l = findLesson('l4');
      document.title = `${L.route.docFirst}|Maestro`;
      close = openPractice({ root: app, piano, lesson: { ...l, title: L.route.firstTitle, why: null }, start: { first: true } });
    } else if (hash.startsWith('/hw=')) {
      const hw = decodeHomework(hash.slice(4));
      if (!hw) return broken(L.route.hw);
      const base = hw.lessonId ? findLesson(hw.lessonId) : null;
      document.title = `${L.route.docHw(hw.title)}|Maestro`;
      const lesson = base ? { ...base, hands: hw.hands === 'both' || base.hands !== 'both' ? base.hands : hw.hands, why: null }
        : { id: `hw-${hw.title}`, title: hw.title, custom: { R: hw.R, L: hw.L, position: hw.position, bpm: hw.bpm }, hands: hw.R && hw.L ? 'both' : hw.R ? 'R' : 'L', hints: 'finger' };
      close = openPractice({ root: app, piano, lesson, homework: hw });
    } else if (hash.startsWith('/report=')) {
      const r = decodeReport(hash.slice(8));
      if (!r) return broken(L.route.report);
      document.title = `${L.route.docReport(r.title)}|Maestro`;
      renderReport(app, r);
    } else {
      const [, , id, bar] = hash.split('/');
      const l = findLesson(id);
      if (!l) { location.hash = '#/'; return; }
      document.title = `${l.title}|Maestro`;
      close = openPractice({ root: app, piano, lesson: l, start: bar ? { bar: Math.max(0, parseInt(bar, 10) - 1 || 0) } : {} });
    }
  }

  let clay = null;
  const tryout = createTryout(document.getElementById('tryout'), piano, () => clay);
  // 3D 等畫面先出來再載；省流量模式、沒有 WebGL 就停在同角度的圖片
  const box = document.getElementById('stage3d');
  function loadClay() {
    if (clay || landing.hidden || navigator.connection?.saveData) return;
    import('../studio/heroStage.js').then(({ createHeroStage }) => { clay = createHeroStage(box); tryout.paint(); }).catch(() => {});
  }
  window.addEventListener('hashchange', () => { route(); loadClay(); });
  route();
  (window.requestIdleCallback || setTimeout)(loadClay);
  langHint();
}
