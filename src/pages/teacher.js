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
  const previewMeta = h('p', { class: 'preview-meta', 'aria-live': 'polite' });
  const handsField = h('div', { class: 'row', role: 'group', 'aria-label': L.practice.which });
  const ideas = h('div', { class: 'teacher-tips' });
  $('f-song').parentElement.after(handsField);
  $('f-note').parentElement.after(ideas);
  preview.before(previewMeta);
  let selectedHand = null;
  let playing = 0;
  let endTimer = 0;

  function stop() {
    playing++;
    piano.stopAll();
    clearTimeout(endTimer);
    $('hear').textContent = hearLabel;
  }
  const hearLabel = $('hear').textContent;
  for (const id of ['f-bpm', 'f-times']) $(id).required = true;

  function lessonOptions() {
    const lesson = findLesson($('f-song').value);
    selectedHand = lesson?.hands;
    const split = lesson?.hands === 'both';
    handsField.hidden = !split;
    mount(handsField, split && ['both', 'L', 'R'].map((hand) => h('button', {
      type: 'button', class: 'seg', 'aria-pressed': String(hand === selectedHand),
      onclick: () => {
        selectedHand = hand;
        [...handsField.children].forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === L.hands[hand])));
        refresh();
      },
    }, L.hands[hand])));
    const tips = lesson?.tips || [];
    ideas.hidden = !tips.length;
    mount(ideas, tips.map((tip) => h('button', { type: 'button', class: 'tip-option', onclick: () => {
      const field = $('f-note');
      if (field.value.includes(tip)) return field.focus();
      if (field.value.length + tip.length + 1 <= field.maxLength) {
        field.value = [field.value.trim(), tip].filter(Boolean).join('\n');
        refresh();
      }
      field.focus();
    } }, h('b', { 'aria-hidden': 'true' }, '＋'), tip)));
  }

  mount($('f-song'), assignable().map((l) => h('option', { value: l.id }, T.option(l.title, L.hands[l.hands]))), h('option', { value: 'custom' }, T.custom));
  $('f-song').value = 'l4';

  lessonOptions();

  function current() {
    for (const id of ['f-bpm', 'f-times']) {
      const input = $(id);
      if (!input.validity.valid) throw new NotationError(input.parentElement.firstChild.textContent + ' · ' + input.validationMessage);
    }
    const id = $('f-song').value;
    const common = { bpm: Number($('f-bpm').value), times: Number($('f-times').value), note: $('f-note').value.trim(), who: $('f-who').value.trim() };
    if (id !== 'custom') {
      const l = findLesson(id);
      return { hw: { ...common, lessonId: l.id, title: l.title, hands: selectedHand }, piece: resolvePiece(l.piece), hands: selectedHand };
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

  function refresh(redrawOnly = false) {
    for (const id of ['f-bpm', 'f-times']) $(id).setAttribute('aria-invalid', String(!$(id).validity.valid));
    const note = $('f-note');
    [...ideas.children].forEach((button) => {
      const text = button.lastChild.textContent;
      button.disabled = note.value.includes(text) || (note.value.trim().length + text.length + 1 > note.maxLength);
    });
    $('custom').hidden = $('f-song').value !== 'custom';
    if (!redrawOnly) {
      stop();
      output.hidden = true;
    }
    try {
      const { piece, hands, hw } = current();
      const score = buildScore(piece, hands);
      if (!score.steps.length) throw new NotationError(T.noNotes);
      const seconds = Math.ceil((score.totalBeats + score.beatsPerBar) * 60 / hw.bpm);
      const clock = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
      previewMeta.textContent = [L.hands[hands], hw.bpm + ' BPM', '≈ ' + clock + ' × ' + hw.times].join('  ·  ');
      preview.hidden = false;
      mount(preview, createStaff(score, { width: Math.max(300, preview.clientWidth), hands, hints: 'finger' }).el);
      err.textContent = '';
      return true;
    } catch (e) {
      if (!(e instanceof NotationError)) throw e;
      preview.hidden = true;
      previewMeta.textContent = '';
      mount(preview);
      err.textContent = e.message;
      return false;
    }
  }

  $('f-song').addEventListener('change', () => {
    const id = $('f-song').value;
    lessonOptions();
    if (id !== 'custom') $('f-bpm').value = resolvePiece(findLesson(id).piece).bpm;
    refresh();
  });
  for (const id of ['f-r', 'f-l', 'f-pos', 'f-title', 'f-bpm', 'f-times', 'f-note', 'f-who']) $(id).addEventListener('input', () => refresh());
  let w = preview.clientWidth;
  window.addEventListener('resize', () => { if (Math.abs(w - preview.clientWidth) > 8) { w = preview.clientWidth; refresh(true); } });

  $('hear').addEventListener('click', async () => {
    if ($('hear').textContent !== hearLabel) return stop();
    if (!refresh()) return;
    const mine = ++playing;
    $('hear').textContent = L.song.stop;
    await piano.unlock();
    if (mine !== playing) return;
    const { piece, hands, hw } = current();
    const spb = 60 / hw.bpm;
    const t0 = piano.now() + 0.1;
    const score = buildScore(piece, hands);
    endTimer = setTimeout(stop, (score.totalBeats * spb + 0.4) * 1000);
    for (const s of score.steps) for (const n of s.notes) piano.play(n.midi, { when: t0 + s.beat * spb, dur: n.dur * spb * 0.95 });
  });

  window.addEventListener('pagehide', stop);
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
