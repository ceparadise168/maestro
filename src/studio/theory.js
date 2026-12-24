/**
 * theory.js — 五指位置、簡譜解析、事件展開（純函數）。
 *
 * 核心前提：初學第一個月，手固定在「五指位置」不移動，所以「一根手指 = 一個琴鍵」。
 * 鏡頭因此只需要回答「哪根手指敲了桌子」，不必猜指尖落在桌面的哪個座標。
 */

import { L } from '../i18n/index.js';

/**
 * 各位置每根手指對應的 MIDI。索引 = 指號 - 1(1 = 大拇指)。
 * M（接力）：兩手大拇指靠在一起，十根手指管連續十個白鍵。旋律超出五個音時，兩手輪流彈，手還是不用移動。
 */
export const POSITIONS = {
  C: { R: [60, 62, 64, 65, 67], L: [55, 53, 52, 50, 48] },
  G: { R: [67, 69, 71, 72, 74], L: [50, 48, 47, 45, 43] },
  M: { R: [60, 62, 64, 65, 67], L: [59, 57, 55, 53, 52] },
};

const LETTERS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const fingerName = (f) => L.fingers[f];
export const handName = (h) => L.hands[h];

export const letterOf = (midi) => LETTERS[midi % 12];
/** 音名依語言習慣：台灣、西語用 Do Re Mi，英語用 C D E，日語 ドレミ，韓語 도레미。 */
export const noteName = (midi) => L.notes[letterOf(midi)[0]];

/** 指號 → MIDI。 */
export function midiFor(hand, finger, position = 'C') {
  return POSITIONS[position][hand][finger - 1];
}

/** 音級（1–5，由低到高）→ 指號。右手 1→1 指；左手 1→5 指。 */
export const degreeToFinger = (hand, degree) => (hand === 'R' ? degree : 6 - degree);

/**
 * 老師可以直接打自己習慣的音名：C D E、Do Re Mi、ドレミ、도레미都收。
 * 音名是固定的音，所以在 G 位置，G（Sol）才是第 1 個音；數字則永遠是「第幾個音」。
 */
const NAMES = [
  ['c', 'd', 'e', 'f', 'g', 'a', 'b'],
  ['c', 'd', 'e', 'f', 'g', 'a', 'h'], // 德語的 H 就是 B；德語的 B 是降 B，不在五個音裡
  ['do', 're', 'mi', 'fa', 'sol', 'la', 'si'],
  ['do', 'ré', 'mi', 'fa', 'sol', 'la', 'si'],
  ['ド', 'レ', 'ミ', 'ファ', 'ソ', 'ラ', 'シ'],
  ['도', '레', '미', '파', '솔', '라', '시'],
];
const NAME_RE = NAMES.flat().sort((a, b) => b.length - a.length).join('|');
const degreeOf = (name, position) => {
  const low = name.toLowerCase();
  if (low === 'b' && L.notes.B === 'H') return 9;
  const i = NAMES.map((n) => n.indexOf(low)).find((k) => k >= 0);
  return ((i - (position === 'G' ? 4 : 0) + 7) % 7) + 1;
};
const TOKEN = new RegExp(`^([0-5]|${NAME_RE})(-*)(\\/?)(\\.?)$`, 'i');
const TOKEN_DOT = new RegExp(`^([0-5]|${NAME_RE})(\\.?)$`, 'i');

/** 接力旋律的寫法：小寫 e f g a b 是左手（Mi 到 Si），大寫 C D E F G 是右手（Do 到 Sol）。 */
const RELAY = 'efgabCDEFG';
export const relayNote = (ch) => { const i = RELAY.indexOf(ch); return { hand: i < 5 ? 'L' : 'R', degree: (i % 5) + 1 }; };

/** 把一條接力旋律拆成左右手，沒輪到的那隻手補上一樣長的休止。 */
export function relay(line) {
  const part = (hand) => line.replace(/[a-gC-G]/g, (ch) => { const n = relayNote(ch); return n.hand === hand ? n.degree : 0; });
  return { position: 'M', line, R: part('R'), L: part('L') };
}

export class NotationError extends Error {}

/** 統一全形字、長音符號、附點；日韓習慣連著寫（ドレミ、도레미），所以在每個音前補空格。 */
const tidy = (text) => String(text || '').normalize('NFKC').replace(/[—–ー-]/g, '-').replace(/・/g, '.').replace(/ファ|[ドレミソラシ도레미파솔라시]/g, ' $&');

/** 把音名換成數字，存檔和分享時用：數字在每種語言、每個位置的意思都一樣。 */
export const toDegrees = (text, position = 'C') => {
  parseNotation(text, position); // 讀不懂就在這裡丟出錯誤
  return tidy(text).replace(new RegExp(NAME_RE, 'gi'), (name) => degreeOf(name, position)).replace(/ +/g, ' ').trim();
};

/**
 * 解析簡譜字串。
 *   1–5 音級（也接受音名，見 NAMES）、0 休止；`-` 延長一拍；`/` 半拍；`.` 附點；`|` 小節線（可省略）。
 *   例：`3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 3. 2/ 2-`
 * @returns {Array<{degree:number, beat:number, dur:number}>} 不含休止的音符
 */
export function parseNotation(text, position = 'C') {
  const src = tidy(text).replace(/\|/g, ' ').trim();
  if (!src) return [];
  const notes = [];
  let beat = 0;
  for (const tok of src.split(/[\s,\uFF0C]+/)) {
    if (!tok) continue;
    if (/^-+$/.test(tok)) {
      // 獨立的 "-":延長前一個音
      if (!notes.length) throw new NotationError(L.notation.dash);
      const last = notes[notes.length - 1];
      if (Math.abs(last.beat + last.dur - beat) < 1e-6) last.dur += tok.length;
      beat += tok.length;
      continue;
    }
    const m = TOKEN.exec(tok) || TOKEN_DOT.exec(tok);
    const degree = m && (/\d/.test(m[1]) ? Number(m[1]) : degreeOf(m[1], position));
    if (!m || degree > 5) throw new NotationError(L.notation.unknown(tok));
    let dur = 1 + (tok.match(/-/g) || []).length;
    if (tok.includes('/')) dur /= 2;
    if (tok.includes('.')) dur *= 1.5;
    if (degree > 0) notes.push({ degree, beat, dur });
    beat += dur;
  }
  notes.totalBeats = beat;
  return notes;
}

/**
 * 把一首曲子展開成依時間排序的「步」。同一拍點左右手一起彈的音屬於同一步。
 * @param {{R?:string, L?:string, position?:string, beatsPerBar?:number}} piece
 * @param {'R'|'L'|'both'} hands
 */
export function buildScore(piece, hands = 'both') {
  const position = piece.position || 'C';
  const beatsPerBar = piece.beatsPerBar || 4;
  const byBeat = new Map();
  let total = 0;
  for (const hand of ['R', 'L']) {
    if (!piece[hand] || (hands !== 'both' && hands !== hand)) continue;
    const parsed = parseNotation(piece[hand], position);
    total = Math.max(total, parsed.totalBeats || 0);
    for (const n of parsed) {
      const finger = degreeToFinger(hand, n.degree);
      const key = Math.round(n.beat * 1000);
      if (!byBeat.has(key)) byBeat.set(key, { beat: n.beat, notes: [] });
      byBeat.get(key).notes.push({ hand, finger, midi: midiFor(hand, finger, position), dur: n.dur });
    }
  }
  const steps = [...byBeat.values()]
    .sort((a, b) => a.beat - b.beat)
    .map((s, index) => ({ ...s, index, measure: Math.floor(s.beat / beatsPerBar + 1e-6) }));
  const measures = Math.max(1, Math.ceil(total / beatsPerBar - 1e-6));
  return { steps, beatsPerBar, measures, position, totalBeats: measures * beatsPerBar };
}

/** 取出某段小節（含頭尾），拍點歸零，供分句 / 單小節練習。 */
export function sliceScore(score, from, to) {
  const start = from * score.beatsPerBar;
  const steps = score.steps
    .filter((s) => s.measure >= from && s.measure <= to)
    .map((s, index) => ({ ...s, index, beat: s.beat - start, srcIndex: s.srcIndex ?? s.index }));
  return { ...score, steps, measures: to - from + 1, totalBeats: (to - from + 1) * score.beatsPerBar, offsetMeasure: from };
}
