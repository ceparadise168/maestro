/**
 * content.js — 曲目與課程（教材的單一來源）。
 *
 * 編排原則（老師視角）：
 *  - 一課只多一個新東西，而且說清楚「為什麼要練這個」。
 *  - 先手指、再節奏、再旋律、再左手、最後才雙手；雙手先反向（兩手同指號）再各走各的。
 *  - 最後換到 G 位置，避免學生以為「1 指永遠是 Do」。
 *  - 超出五個音的名曲用「接力」位置（theory.js 的 M）：兩手靠在一起輪流彈，一次還是只彈一個音。
 * 旋律皆為公版民謠或古典主題。文字（曲名、為什麼練、提醒）在 src/i18n/，這裡只放和語言無關的東西。
 */

import { L } from '../i18n/index.js';
import { relay } from './theory.js';

export const PIECES = {
  wake: { R: '1- 2- | 3- 4- | 5- 4- | 3- 2- | 1---', L: '1- 2- | 3- 4- | 5- 4- | 3- 2- | 1---', bpm: 60 },
  steady: { R: '1 1 1 1 | 2 2 2 2 | 3 3 3 3 | 1---', bpm: 66 },
  hotcross: { R: '3 2 1- | 3 2 1- | 1/ 1/ 1/ 1/ 2/ 2/ 2/ 2/ | 3 2 1-', L: '3 2 1- | 3 2 1- | 1/ 1/ 1/ 1/ 2/ 2/ 2/ 2/ | 3 2 1-', bpm: 66 },
  long: { R: '1--- | 3--- | 5- 3- | 1--- | 2- 4- | 3- 2- | 1---', bpm: 66 },
  ode: { by: 'beethoven', R: '3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 3. 2/ 2- | 3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 2. 1/ 1-', L: '1--- | 5--- | 1--- | 5--- | 1--- | 5--- | 1--- | 5- 1-', bpm: 76 },
  odeR: { by: 'beethoven', R: '3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 3. 2/ 2- | 3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 2. 1/ 1-', bpm: 76 },
  ring: { R: '3 4 3 4 | 5 4 5 4 | 3 4 5 4 | 3---', L: '3 2 3 2 | 1 2 1 2 | 3 2 1 2 | 3---', bpm: 60 },
  skips: { R: '1 3 2 4 | 3 5 4 2 | 1 3 5 3 | 1---', L: '1 3 2 4 | 3 5 4 2 | 1 3 5 3 | 1---', bpm: 63 },
  bee: { by: 'german', R: '5 3 3- | 4 2 2- | 1 2 3 4 | 5 5 5- | 5 3 3- | 4 2 2- | 1 3 5 5 | 1--- | 2 2 2 2 | 2 3 4- | 3 3 3 3 | 3 4 5- | 5 3 3- | 4 2 2- | 1 3 5 5 | 1---', bpm: 80 },
  // 同一段德國旋律，日本（ちょうちょう）和韓國（나비야）的唱法多了連彈，而且停在 Mi
  beeJa: { by: 'german', R: '5 3 3- | 4 2 2- | 1 2 3 4 | 5 5 5- | 5 3 3 3 | 4 2 2 2 | 1 3 5 5 | 3 3 3- | 2 2 2 2 | 2 3 4- | 3 3 3 3 | 3 4 5- | 5 3 3 3 | 4 2 2 2 | 1 3 5 5 | 3 3 3-', bpm: 80 },
  beeKo: { by: 'german', R: '5 3 3- | 4 2 2- | 1 2 3 4 | 5 5 5- | 5 3 3 3 | 4 2 2- | 1 3 5 5 | 3 3 3- | 2 2 2 2 | 2 3 4- | 3 3 3 3 | 3 4 5- | 5 3 3- | 4 2 2- | 1 3 5 5 | 3 3 3-', bpm: 80 },
  bun: { by: 'bohemian', R: '5 4 3- | 2/ 3/ 4/ 2/ 1- | 3/ 4/ 5/ 3/ 2/ 3/ 4/ 2/ | 3/ 4/ 5/ 3/ 2/ 3/ 4/ 2/ | 5 4 3- | 2/ 3/ 4/ 2/ 1-', bpm: 66 },
  mary: { by: 'american', R: '3 2 1 2 | 3 3 3- | 2 2 2- | 3 5 5- | 3 2 1 2 | 3 3 3 3 | 2 2 3 2 | 1---', bpm: 80 },
  maryL: { by: 'american', L: '3 2 1 2 | 3 3 3- | 2 2 2- | 3 5 5- | 3 2 1 2 | 3 3 3 3 | 2 2 3 2 | 1---', bpm: 72 },
  maryG: { by: 'american', position: 'G', R: '3 2 1 2 | 3 3 3- | 2 2 2- | 3 5 5- | 3 2 1 2 | 3 3 3 3 | 2 2 3 2 | 1---', bpm: 76 },
  // メリーさんのひつじ、비행기：第 6 小節唱三個音
  mary3: { by: 'american', R: '3 2 1 2 | 3 3 3- | 2 2 2- | 3 5 5- | 3 2 1 2 | 3 3 3- | 2 2 3 2 | 1---', bpm: 80 },
  mary3L: { by: 'american', L: '3 2 1 2 | 3 3 3- | 2 2 2- | 3 5 5- | 3 2 1 2 | 3 3 3- | 2 2 3 2 | 1---', bpm: 72 },
  mary3G: { by: 'american', position: 'G', R: '3 2 1 2 | 3 3 3- | 2 2 2- | 3 5 5- | 3 2 1 2 | 3 3 3- | 2 2 3 2 | 1---', bpm: 76 },
  mirror: { R: '1 2 3 4 | 5 4 3 2 | 1 3 5 3 | 1---', L: '5 4 3 2 | 1 2 3 4 | 5 3 1 3 | 5---', bpm: 60 },
  jingle: { by: 'pierpont', R: '3 3 3- | 3 3 3- | 3 5 1. 2/ | 3--- | 4 4 4. 4/ | 4 3 3 3/ 3/ | 3 2 2 3 | 2- 5- | 3 3 3- | 3 3 3- | 3 5 1. 2/ | 3--- | 4 4 4. 4/ | 4 3 3 3/ 3/ | 5 5 4 2 | 1---', bpm: 88 },
  moon: { by: 'french', R: '1 1 1 2 | 3- 2- | 1 3 2 2 | 1--- | 1 1 1 2 | 3- 2- | 1 3 2 2 | 1---', bpm: 80 },
  saints: { by: 'spiritual', R: '0 1 3 4 | 5--- | 0 1 3 4 | 5--- | 0 1 3 4 | 5- 3- | 1- 3- | 2--- | 0 3 3 2 | 1-- 1 | 3- 5 5 | 4- 3 4 | 5- 3- | 1- 2- | 1---', bpm: 92 },
  // 三拍子
  cuckoo: { by: 'german', beatsPerBar: 3, R: '5 3- | 5 3- | 2 1 2 | 1-- | 2 2 3 | 4- 2 | 3 3 4 | 5- 3 | 5- 3 | 5- 3 | 4 3 2 | 1--', bpm: 88 },
  dodo: { by: 'french', beatsPerBar: 3, R: '3- 2 | 1- 1 | 2 1 2 | 3- 1 | 3- 2 | 1- 1 | 2 3 2 | 1--', bpm: 80 },
  rhody: { by: 'american', R: '3- 3 2 | 1- 1- | 2- 2 4 | 3 2 1- | 5- 5 4 | 3- 1 1 | 2 4 3 2 | 1---', bpm: 84 },
  // 兩手接力。tonic 是主音，中文的簡譜要用它換算
  twinkle: { by: 'french', tonic: 'G', ...relay('g g D D | E E D- | C C b b | a a g- | D D C C | b b a- | D D C C | b b a- | g g D D | E E D- | C C b b | a a g-'), bpm: 80 },
  london: { by: 'english', tonic: 'G', ...relay('D. E/ D C | b C D- | a b C- | b C D- | D. E/ D C | b C D- | a- D- | b g--'), bpm: 84 },
  macdonald: { by: 'american', tonic: 'C', ...relay('C C C g | a a g- | E E D D | C-- g | C C C g | a a g- | E E D D | C-- g/ g/ | C C C g/ g/ | C C C- | C/ C/ C C/ C/ C | C/ C/ C/ C/ C C | C C C g | a a g- | E E D D | C---'), bpm: 88 },
  entchen: { by: 'german', tonic: 'G', ...relay('g a b C | D- D- | E E E E | D--- | E E E E | D--- | C C C C | b- b- | D D D D | g---'), bpm: 92 },
  pollitos: { by: 'parraguez', tonic: 'G', ...relay('g a b C | D- D- | E E E E | D- D- | C C C C | b- b- | a a a a | g- g-'), bpm: 92 },
  frog: { by: 'german', tonic: 'G', ...relay('g a b C | b a g- | b C D E | D C b- | g 0 g 0 | g 0 g 0 | g/ g/ a/ a/ b/ b/ C/ C/ | b a g-'), bpm: 80 },
  read: { random: { hand: 'R', bars: 4 }, bpm: 60 },
  readL: { random: { hand: 'L', bars: 4 }, bpm: 60 },
};

/** 標題、說明、作者依目前語言取，所以用 getter，不在載入時就固定下來。 */
const lesson = (o) => Object.defineProperties(o, {
  title: { enumerable: true, get: () => L.lessons[o.id].title },
  why: { enumerable: true, get: () => L.lessons[o.id].why },
  tips: { enumerable: true, get: () => L.lessons[o.id].tips },
});

/** hints: full = 指號 + 音名；finger = 只有指號；none = 只看五線譜。stage 對應 L.stages。 */
export const LESSONS = [
  { id: 'l1', piece: 'wake', hands: 'R', stage: 'right', hints: 'full' },
  { id: 'l2', piece: 'steady', hands: 'R', stage: 'right', hints: 'full' },
  { id: 'l3', piece: 'long', hands: 'R', stage: 'right', hints: 'full' },
  { id: 'l4', piece: 'odeR', hands: 'R', stage: 'first', hints: 'full' },
  { id: 'l5', piece: 'ring', hands: 'R', stage: 'first', hints: 'finger' },
  { id: 'l6', piece: 'bee', hands: 'R', stage: 'first', hints: 'finger' },
  { id: 'l7', piece: 'read', hands: 'R', stage: 'read', hints: 'none' },
  { id: 'l8', piece: 'wake', hands: 'L', stage: 'left', hints: 'full' },
  { id: 'l9', piece: 'maryL', hands: 'L', stage: 'left', hints: 'finger' },
  { id: 'l10', piece: 'mirror', hands: 'both', stage: 'both', hints: 'finger' },
  { id: 'l11', piece: 'ode', hands: 'both', stage: 'both', hints: 'finger' },
  { id: 'l12', piece: 'maryG', hands: 'R', stage: 'move', hints: 'finger' },
].map(lesson);

/** 不在課程裡、想彈就彈的曲子。每種語言列哪幾首、什麼順序，看 L.extra。 */
export const EXTRA_SONGS = [
  { id: 's-jingle', piece: 'jingle', hands: 'R', hints: 'finger' },
  { id: 's-mary', piece: 'mary', hands: 'R', hints: 'finger' },
  { id: 's-moon', piece: 'moon', hands: 'R', hints: 'finger' },
  { id: 's-hot', piece: 'hotcross', hands: 'R', hints: 'finger' },
  { id: 's-saints', piece: 'saints', hands: 'R', hints: 'finger' },
  { id: 's-ringL', piece: 'ring', hands: 'L', hints: 'finger' },
  { id: 's-skips', piece: 'skips', hands: 'R', hints: 'finger' },
  { id: 's-readL', piece: 'readL', hands: 'L', hints: 'none' },
  { id: 's-bun', piece: 'bun', hands: 'R', hints: 'finger' },
  { id: 's-cuckoo', piece: 'cuckoo', hands: 'R', hints: 'finger' },
  { id: 's-dodo', piece: 'dodo', hands: 'R', hints: 'finger' },
  { id: 's-rhody', piece: 'rhody', hands: 'R', hints: 'finger' },
  { id: 's-twinkle', piece: 'twinkle', hands: 'both', hints: 'finger' },
  { id: 's-london', piece: 'london', hands: 'both', hints: 'finger' },
  { id: 's-macdonald', piece: 'macdonald', hands: 'both', hints: 'finger' },
  { id: 's-entchen', piece: 'entchen', hands: 'both', hints: 'finger' },
  { id: 's-pollitos', piece: 'pollitos', hands: 'both', hints: 'finger' },
  { id: 's-frog', piece: 'frog', hands: 'both', hints: 'finger' },
].map(lesson);
export const extraSongs = () => L.extra.map((id) => EXTRA_SONGS.find((l) => l.id === id));

export const findLesson = (id) => LESSONS.find((l) => l.id === id) || EXTRA_SONGS.find((l) => l.id === id) || null;

/** 看譜題目：相鄰音差不超過三度起跳、不連續重複，最後回到主音。 */
export function randomPiece({ hand, bars }, rnd = Math.random) {
  const out = [];
  let prev = 1 + Math.floor(rnd() * 5);
  for (let i = 0; i < bars * 4; i++) {
    let next;
    do next = 1 + Math.floor(rnd() * 5); while (next === prev || Math.abs(next - prev) > 3);
    out.push(next);
    prev = next;
  }
  return { [hand]: out.join(' ') };
}

export function resolvePiece(pieceId, rnd) {
  const raw = PIECES[L.pieces[pieceId] || pieceId]; // 同一首歌在各地的唱法可能不同
  const p = raw.by ? { ...raw, by: L.by[raw.by] } : raw;
  return p.random ? { ...p, ...randomPiece(p.random, rnd) } : p;
}
