/**
 * theory.js — 五指位置、簡譜解析、事件展開（純函數）。
 *
 * 核心前提：初學第一個月，手固定在「五指位置」不移動，所以「一根手指 = 一個琴鍵」。
 * 鏡頭因此只需要回答「哪根手指敲了桌子」，不必猜指尖落在桌面的哪個座標。
 */

/** 各位置每根手指對應的 MIDI。索引 = 指號 - 1(1 = 大拇指)。 */
export const POSITIONS = {
  C: { name: 'C 位置', R: [60, 62, 64, 65, 67], L: [55, 53, 52, 50, 48] },
  G: { name: 'G 位置', R: [67, 69, 71, 72, 74], L: [50, 48, 47, 45, 43] },
};

const LETTERS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const SOLFEGE = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
export const FINGER_NAMES = ['', '大拇指', '食指', '中指', '無名指', '小指'];
export const HAND_NAMES = { R: '右手', L: '左手' };

export const letterOf = (midi) => LETTERS[midi % 12];
export const solfegeOf = (midi) => SOLFEGE[letterOf(midi)[0]];

/** 指號 → MIDI。 */
export function midiFor(hand, finger, position = 'C') {
  return POSITIONS[position][hand][finger - 1];
}

/** 音級（1–5，由低到高）→ 指號。右手 1→1 指；左手 1→5 指。 */
export const degreeToFinger = (hand, degree) => (hand === 'R' ? degree : 6 - degree);

export class NotationError extends Error {}

/**
 * 解析簡譜字串。
 *   1–5 音級（也接受 C D E F G）、0 休止；`-` 延長一拍；`/` 半拍；`.` 附點；`|` 小節線（可省略）。
 *   例：`3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 3. 2/ 2-`
 * @returns {Array<{degree:number, beat:number, dur:number}>} 不含休止的音符
 */
export function parseNotation(text) {
  const src = String(text || '').replace(/[|\uFF5C]/g, ' ').replace(/[—–-]/g, '-').trim();
  if (!src) return [];
  const notes = [];
  let beat = 0;
  for (const tok of src.split(/[\s,\uFF0C]+/)) {
    if (!tok) continue;
    if (/^-+$/.test(tok)) {
      // 獨立的 "-":延長前一個音
      if (!notes.length) throw new NotationError('開頭不能是延長記號「-」');
      const last = notes[notes.length - 1];
      if (Math.abs(last.beat + last.dur - beat) < 1e-6) last.dur += tok.length;
      beat += tok.length;
      continue;
    }
    const m = /^([0-5]|[C-Gc-g])(-*)(\/?)(\.?)$/.exec(tok) || /^([0-5]|[C-Gc-g])(\.?)$/.exec(tok);
    if (!m) throw new NotationError(`看不懂「${tok}」。可以用 1–5、0（休止）、-（延長）、/（半拍）、.（附點）`);
    const isLetter = /[a-g]/i.test(m[1]);
    const degree = isLetter ? 'CDEFG'.indexOf(m[1].toUpperCase()) + 1 : Number(m[1]);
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
    const parsed = parseNotation(piece[hand]);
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
