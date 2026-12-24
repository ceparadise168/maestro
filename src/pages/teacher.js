import '../studio/studio.css';
import { h, mount, out } from '../studio/dom.js';
import { assignable, encodeHomework, lineShare, appUrl } from '../studio/share.js';
import { buildScore, NotationError, parseNotation } from '../studio/theory.js';
import { resolvePiece, findLesson } from '../studio/content.js';
import { createStaff } from '../studio/staff.js';
import { createPiano } from '../studio/piano.js';

const piano = createPiano();
const $ = (id) => document.getElementById(id);
const form = $('hw-form');
const preview = $('preview');
const err = $('hw-error');
const output = $('hw-out');

mount($('f-song'), assignable().map((l) => h('option', { value: l.id }, `${l.title}(${{ R: '右手', L: '左手', both: '雙手' }[l.hands]})`)), h('option', { value: 'custom' }, '自己打旋律…'));
$('f-song').value = 'l4';

function current() {
  const id = $('f-song').value;
  const common = { bpm: Number($('f-bpm').value) || 66, times: Number($('f-times').value) || 3, note: $('f-note').value.trim(), who: $('f-who').value.trim() };
  if (id !== 'custom') {
    const l = findLesson(id);
    return { hw: { ...common, lessonId: l.id, title: l.title, hands: l.hands }, piece: resolvePiece(l.piece), hands: l.hands };
  }
  const R = $('f-r').value.trim();
  const L = $('f-l').value.trim();
  if (!R && !L) throw new NotationError('請在右手或左手打上旋律');
  const hands = R && L ? 'both' : R ? 'R' : 'L';
  const piece = { R: R || undefined, L: L || undefined, position: $('f-pos').value };
  if (R && L && parseNotation(R).totalBeats !== parseNotation(L).totalBeats) throw new NotationError(`兩手拍數不一樣：右手 ${parseNotation(R).totalBeats} 拍，左手 ${parseNotation(L).totalBeats} 拍`);
  return { hw: { ...common, ...piece, title: $('f-title').value.trim() || '老師出的曲子', hands }, piece, hands };
}

function refresh() {
  $('custom').hidden = $('f-song').value !== 'custom';
  output.hidden = true;
  try {
    const { piece, hands } = current();
    const score = buildScore(piece, hands);
    if (!score.steps.length) throw new NotationError('還沒有任何音符');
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
  const msg = `${hw.who ? `${hw.who}的` : ''}鋼琴作業：${hw.title}\n${hw.note ? `${hw.note}\n` : ''}點開就能練，沒有琴也可以在桌上彈：\n${url}`;
  const ok = h('span', { class: 'note', 'aria-live': 'polite' });
  mount(output, h('h2', {}, '作業好了'), h('p', {}, '學生點開連結就能練，不用註冊。練完按「回報給老師」，你會收到一則訊息和一個連結。'),
    h('div', { class: 'row' }, h('a', { class: 'cta', href: lineShare(msg), target: '_blank', rel: 'noopener' }, '用 LINE 傳給學生'),
      h('button', { type: 'button', class: 'btn', onclick: async () => { try { await navigator.clipboard.writeText(msg); ok.textContent = '已複製'; } catch { ok.textContent = '複製失敗，請長按下面的連結'; } } }, '複製訊息'), ok),
    h('p', { class: 'url' }, out(url, '先用學生的角度打開看看')));
  output.hidden = false;
  output.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
});
refresh();
