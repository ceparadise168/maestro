import '../design/index.css';
import { L } from '../i18n/index.js';
import { langHint } from './lang.js';
import { mount } from '../studio/dom.js';
import { findLesson, resolvePiece } from '../studio/content.js';
import { buildScore } from '../studio/theory.js';
import { createStaff } from '../studio/staff.js';
import { createPiano } from '../studio/piano.js';

export function start() {
  // 沒有 JS 也看得到完整的譜；這裡只加上「聽一次」和跟著走的游標。
  const box = document.querySelector('[data-song]');
  const btn = document.querySelector('[data-play]');
  const { piece: id, hands } = findLesson(box.dataset.song);
  const piece = resolvePiece(id);
  const score = buildScore(piece, hands);
  const piano = createPiano();
  let timers = [];
  let staff = null;
  let run = 0;

  function stop() {
    run++;
    timers.forEach(clearTimeout);
    timers = [];
    piano.stopAll();
    staff?.setCurrent(-1);
    btn.textContent = L.song.play;
  }

  btn.addEventListener('click', async () => {
    if (btn.textContent !== L.song.play) return stop();
    const mine = ++run;
    btn.textContent = L.song.stop;
    await piano.unlock();
    if (mine !== run) return;
    const shown = [...box.children].find((el) => el.offsetParent);
    staff = createStaff(score, { width: shown.matches('.wide') ? 640 : 330, hands, hints: 'full' });
    mount(shown, staff.el);
    const beat = 60 / piece.bpm;
    const t0 = piano.now() + 0.2;
    const perf0 = piano.toPerf(t0) - performance.now();
    for (const s of score.steps) {
      for (const n of s.notes) piano.play(n.midi, { when: t0 + s.beat * beat, dur: n.dur * beat * 0.95 });
      timers.push(setTimeout(() => staff.setCurrent(s.index), perf0 + s.beat * beat * 1000));
    }
    timers.push(setTimeout(stop, perf0 + score.totalBeats * beat * 1000 + 400));
  });
  btn.hidden = false;
  langHint();
}
