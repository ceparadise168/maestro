import '../design/index.css';
import { L } from '../i18n/index.js';
import { langHint } from './lang.js';
import { h, mount, out } from '../studio/dom.js';
import { assignable, encodeHomework, shareButton, copyText, appUrl } from '../studio/share.js';
import { buildScore, NotationError, parseNotation } from '../studio/theory.js';
import { resolvePiece, findLesson } from '../studio/content.js';
import { createStaff } from '../studio/staff.js';
import { createPiano } from '../studio/piano.js';

export function start() {
  const T = L.teacher;
  const piano = createPiano();
  const $ = (id) => document.getElementById(id);
  const form = $('hw-form');
  const preview = $('preview');
  const err = $('hw-error');
  const output = $('hw-out');

  mount($('f-song'), assignable().map((l) => h('option', { value: l.id }, T.option(l.title, L.hands[l.hands]))), h('option', { value: 'custom' }, T.custom));
  $('f-song').value = 'l4';

  function current() {
    const id = $('f-song').value;
    const common = { bpm: Number($('f-bpm').value) || 66, times: Number($('f-times').value) || 3, note: $('f-note').value.trim(), who: $('f-who').value.trim() };
    if (id !== 'custom') {
      const l = findLesson(id);
      return { hw: { ...common, lessonId: l.id, title: l.title, hands: l.hands }, piece: resolvePiece(l.piece), hands: l.hands };
    }
    const right = $('f-r').value.trim();
    const left = $('f-l').value.trim();
    if (!right && !left) throw new NotationError(T.empty);
    const hands = right && left ? 'both' : right ? 'R' : 'L';
    const piece = { R: right || undefined, L: left || undefined, position: $('f-pos').value };
    const beats = [right, left].map((x) => parseNotation(x, piece.position).totalBeats);
    if (right && left && beats[0] !== beats[1]) throw new NotationError(T.uneven(...beats));
    return { hw: { ...common, ...piece, title: $('f-title').value.trim() || L.route.defaultPiece, hands }, piece, hands };
  }

  function refresh() {
    $('custom').hidden = $('f-song').value !== 'custom';
    output.hidden = true;
    try {
      const { piece, hands } = current();
      const score = buildScore(piece, hands);
      if (!score.steps.length) throw new NotationError(T.noNotes);
      mount(preview, createStaff(score, { width: Math.max(300, preview.clientWidth), hands, hints: 'finger' }).el);
      err.textContent = '';
      return true;
    } catch (e) {
      if (!(e instanceof NotationError)) throw e;
      err.textContent = e.message;
      return false;
    }
  }

  $('f-song').addEventListener('change', () => {
    const id = $('f-song').value;
    if (id !== 'custom') $('f-bpm').value = resolvePiece(findLesson(id).piece).bpm;
    refresh();
  });
  for (const id of ['f-r', 'f-l', 'f-pos', 'f-title', 'f-bpm', 'f-times', 'f-note', 'f-who']) $(id).addEventListener('input', refresh);
  let w = preview.clientWidth;
  window.addEventListener('resize', () => { if (Math.abs(w - preview.clientWidth) > 8) { w = preview.clientWidth; refresh(); } });

  $('hear').addEventListener('click', async () => {
    if (!refresh()) return;
    await piano.unlock();
    piano.stopAll();
    const { piece, hands, hw } = current();
    const spb = 60 / hw.bpm;
    const t0 = piano.now() + 0.1;
    for (const s of buildScore(piece, hands).steps) for (const n of s.notes) piano.play(n.midi, { when: t0 + s.beat * spb, dur: n.dur * spb * 0.95 });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!refresh()) { err.focus(); return; }
    const { hw } = current();
    const url = appUrl(`#/hw=${encodeHomework(hw)}`);
    const msg = T.msg(hw.who, hw.title, hw.note, url);
    const ok = h('span', { class: 'note', 'aria-live': 'polite' });
    mount(output, h('h2', {}, T.ready), h('p', {}, T.readyHow),
      h('div', { class: 'row' }, shareButton(msg, T.send),
        h('button', { type: 'button', class: 'btn', onclick: async () => { ok.textContent = (await copyText(msg)) ? T.copied : T.copyFail; } }, T.copy), ok),
      h('p', { class: 'url' }, out(url, T.preview)));
    output.hidden = false;
    output.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  refresh();
  langHint();
}
