/**
 * staff.js — 五線譜(SVG)。支援高音譜、低音譜與大譜表，可標示目前音符與每個音的結果。
 * 譜號 / 休止符 / 符尾輪廓取自 Bravura 字型(SMuFL,SIL Open Font License 1.1)。
 */
import { svg } from './dom.js';
import { L } from '../i18n/index.js';
import { letterOf, noteName } from './theory.js';

const GLYPHS = {
  gClef: 'M376 415Q375 424 376 427Q378 430 382 434Q465 510 518 605Q570 700 572 815Q572 881 555 942Q538 1002 507 1048Q495 1066 480 1081Q464 1097 455 1098Q444 1097 425 1082Q406 1067 390 1050Q335 987 313 903Q291 819 292 739Q292 695 296 651Q301 607 306 575Q308 567 307 562Q306 558 297 551Q184 463 95 350Q5 237 0 87Q0 -48 90 -148Q180 -247 364 -252Q382 -252 400 -250Q418 -249 433 -246Q441 -244 444 -245Q447 -246 448 -255Q458 -307 466 -363Q474 -419 475 -456Q471 -563 418 -594Q365 -625 316 -622Q276 -621 256 -612Q236 -603 236 -593Q236 -588 243 -584Q251 -581 268 -576Q293 -570 313 -547Q334 -525 335 -482Q335 -440 310 -410Q285 -381 239 -380Q188 -381 160 -414Q132 -447 132 -495Q130 -548 170 -601Q211 -654 322 -658Q378 -661 446 -622Q513 -582 519 -458Q518 -413 509 -353Q499 -293 490 -244Q488 -236 491 -233Q493 -231 503 -227Q580 -196 625 -135Q670 -74 671 11Q670 110 606 180Q542 249 430 252Q411 251 407 254Q402 257 401 270ZM470 943Q495 943 512 923Q529 902 530 861Q527 778 473 710Q419 643 356 591Q351 586 348 588Q344 589 343 599Q340 619 339 643Q337 667 337 691Q340 809 381 876Q422 942 470 943ZM361 262Q364 249 361 245Q359 242 346 238Q279 214 241 162Q202 109 201 44Q202 -24 233 -70Q264 -115 316 -133Q322 -135 330 -137Q337 -139 343 -139Q349 -139 352 -136Q355 -133 355 -128Q355 -123 350 -120Q346 -117 340 -115Q308 -101 288 -72Q269 -43 268 -8Q269 35 295 66Q322 96 368 109Q380 112 383 111Q387 109 388 101L438 -197Q440 -205 437 -207Q435 -209 424 -211Q412 -213 398 -215Q383 -216 368 -216Q235 -214 158 -150Q82 -86 80 20Q78 64 95 123Q113 181 173 252Q218 301 254 334Q291 366 326 394Q333 400 336 399Q339 398 340 390ZM430 103Q428 112 430 115Q432 118 441 117Q503 110 545 66Q587 21 589 -46Q588 -94 563 -130Q538 -167 495 -188Q486 -193 483 -192Q480 -191 479 -182Z',
  fClef: 'M252 262Q122 257 61 187Q-1 116 0 39Q0 -23 31 -65Q62 -108 123 -110Q171 -109 200 -80Q228 -51 229 -4Q228 45 199 72Q171 100 133 100Q113 100 103 97Q92 93 83 93Q73 93 70 98Q67 103 67 111Q68 144 110 183Q152 221 229 224Q308 222 345 152Q381 82 381 -37Q380 -243 283 -376Q186 -508 10 -605Q3 -609 -1 -613Q-5 -617 -5 -623Q-5 -628 -2 -631Q1 -635 8 -635Q16 -635 25 -630Q218 -542 370 -398Q522 -254 531 -28Q530 104 456 182Q383 260 252 262ZM629 180Q605 179 590 164Q575 149 574 125Q575 101 590 86Q605 71 629 70Q653 71 668 86Q683 101 684 125Q683 149 668 164Q653 179 629 180ZM630 -71Q606 -71 591 -86Q576 -101 576 -125Q576 -149 591 -164Q606 -179 630 -179Q654 -179 669 -164Q684 -149 684 -125Q684 -101 669 -86Q654 -71 630 -71Z',
  restQ: 'M78 -38Q90 -53 101 -68Q111 -82 121 -98Q123 -101 125 -106Q127 -110 127 -112Q127 -113 127 -114Q127 -115 126 -116Q124 -119 122 -120Q119 -121 115 -121Q112 -121 107 -120Q102 -119 99 -118Q97 -118 95 -118L87 -115Q48 -116 25 -145Q2 -173 1 -211Q1 -248 32 -286Q62 -324 117 -366Q123 -370 130 -373Q137 -375 143 -375Q148 -375 153 -373Q157 -372 158 -369Q160 -365 160 -362Q160 -355 155 -349Q150 -343 144 -338Q134 -337 127 -323Q120 -310 118 -302Q114 -290 114 -276Q114 -245 130 -224Q146 -204 177 -203Q199 -203 221 -209Q243 -215 256 -220L257 -221Q260 -222 262 -222Q264 -222 265 -222Q270 -222 270 -218Q269 -208 256 -189Q243 -171 233 -161Q204 -127 184 -95Q165 -63 164 -22Q164 -20 164 -19L165 -12Q165 -10 165 -9Q169 34 190 71Q210 107 231 138Q235 146 235 153Q235 161 233 166Q231 172 231 172Q222 182 155 262Q87 342 66 365Q62 369 57 371Q53 373 48 373Q40 373 34 368Q28 363 28 352Q28 345 32 336Q38 327 64 292Q90 257 93 202Q93 174 80 142Q66 110 33 75Q26 67 22 60Q19 52 19 46Q20 35 24 29Q28 22 29 22Z',
  restH: 'M282 24V116Q282 127 274 135Q267 142 256 142H26Q15 142 7 135Q0 127 0 116V24Q0 13 7 6Q15 -2 26 -2H256Q267 -2 274 6Q282 13 282 24Z',
  restW: 'M282 -109V-17Q282 -6 274 2Q267 9 256 9H26Q15 9 7 2Q0 -6 0 -17V-109Q0 -120 7 -127Q15 -135 26 -135H256Q267 -135 274 -127Q282 -120 282 -109Z',
  rest8: 'M134 107Q133 135 114 154Q95 173 67 174Q39 173 20 154Q1 135 0 107Q0 91 8 78Q15 65 27 56Q39 48 53 43Q67 39 81 39Q92 39 102 41Q112 43 120 46Q130 49 138 52Q147 56 156 61Q159 62 161 62Q164 62 165 59Q166 57 166 53Q166 48 165 42Q159 21 124 -79Q89 -179 72 -238Q73 -247 84 -249Q95 -251 101 -251Q109 -251 119 -249Q128 -247 136 -241Q144 -218 188 -64Q231 90 237 112Q240 126 243 136Q246 147 247 151Q246 158 242 162Q237 166 235 167Q234 167 231 167Q228 166 224 163Q217 155 189 128Q161 101 134 97Z',
  flagUp: 'M238 -790Q240 -786 251 -733Q262 -679 264 -617Q263 -523 230 -436Q198 -349 149 -274Q110 -215 81 -150Q53 -85 40 -13Q38 -1 32 4Q27 9 19 9Q11 9 5 6Q0 3 0 -6V-245Q52 -259 110 -334Q167 -409 197 -478Q208 -504 215 -544Q221 -583 221 -628Q221 -662 215 -696Q210 -731 197 -765Q194 -774 194 -780Q194 -792 200 -799Q205 -806 210 -809Q215 -812 224 -807Q234 -803 238 -790Z',
  flagDown: 'M240 760Q251 728 256 693Q261 657 261 623Q260 576 247 525Q233 474 221 446Q195 382 147 326Q98 271 0 236V1Q0 -6 5 -10Q10 -14 16 -14Q23 -14 31 -9Q38 -4 40 8Q55 79 98 145Q141 210 182 269Q231 344 268 431Q304 518 306 612Q305 672 295 720Q285 768 278 793Q276 801 272 805Q267 808 262 808Q250 808 242 795Q233 782 240 760Z',
};

const GAP = 10;
const LETTER_STEP = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
const stepOf = (midi) => (Math.floor(midi / 12) - 1) * 7 + LETTER_STEP[letterOf(midi)[0]];
const BOTTOM = { R: stepOf(64), L: stepOf(43) }; // 高音譜最下線 E4、低音譜最下線 G2

const glyph = (name, x, y, cls) => svg('path', { d: GLYPHS[name], transform: `translate(${x} ${y}) scale(${GAP / 250} ${-GAP / 250})`, class: cls });

/**
 * @param {object} score buildScore 的結果
 * @param {{width:number, hands:'R'|'L'|'both', hints:'full'|'finger'|'none'}} opt
 */
export function createStaff(score, { width, hands, hints }) {
  const staves = hands === 'both' ? ['R', 'L'] : [hands];
  const perRow = Math.min(score.measures, width < 520 ? 2 : 4);
  const rows = Math.ceil(score.measures / perRow);
  const LEFT = 48;
  const RIGHT = 8;
  const top = hints === 'none' ? 34 : 44;
  const pitch = 96;
  const rowH = top + (staves.length - 1) * pitch + 4 * GAP + (hints === 'full' ? 60 : 46);
  const mw = (width - LEFT - RIGHT) / perRow;
  const root = svg('svg', { viewBox: `0 0 ${width} ${rowH * rows}`, width, height: rowH * rows, class: 'staff', role: 'img', 'aria-label': L.staff.aria(score.measures) });
  const cursor = svg('rect', { class: 'staff-cursor', width: 30, height: rowH - 14, rx: 10, visibility: 'hidden' });
  root.append(cursor);
  // 小節內的間距：短音給得比實際時值寬一點（和印刷譜一樣），半拍的音才不會擠在一起
  const bars = Array.from({ length: score.measures }, (_, m) => {
    const b0 = m * score.beatsPerBar;
    const on = [...new Set([0, ...score.steps.map((s) => s.beat - b0).filter((b) => b > 0 && b < score.beatsPerBar), score.beatsPerBar])].sort((a, b) => a - b);
    let sum = 0;
    const pts = on.map((b, i) => [b, (sum += i ? (b - on[i - 1]) ** 0.55 : 0)]);
    return pts.map(([b, w]) => [b, w / sum]);
  });
  const spread = (m, b) => {
    const pts = bars[m];
    const i = Math.max(1, pts.findIndex(([x]) => x >= b - 1e-6));
    const [b0, w0] = pts[i - 1];
    const [b1, w1] = pts[i];
    return w0 + ((b - b0) / (b1 - b0)) * (w1 - w0);
  };
  const at = new Map();
  const pos = new Map();

  for (let r = 0; r < rows; r++) {
    const y0 = r * rowH;
    const from = r * perRow;
    const to = Math.min(score.measures, from + perRow);
    const xEnd = LEFT + (to - from) * mw;
    staves.forEach((hand, si) => {
      const yTop = y0 + top + si * pitch;
      for (let i = 0; i < 5; i++) root.append(svg('line', { x1: 6, x2: xEnd, y1: yTop + i * GAP, y2: yTop + i * GAP, class: 'staff-line' }));
      root.append(hand === 'R' ? glyph('gClef', 12, yTop + 3 * GAP, 'ink') : glyph('fClef', 12, yTop + GAP, 'ink'));
      const list = [];
      for (const s of score.steps) if (s.measure - (score.offsetMeasure || 0) >= from && s.measure - (score.offsetMeasure || 0) < to) for (const n of s.notes) if (n.hand === hand) list.push({ s, n });
      const X = (beat) => {
        const rel = beat - from * score.beatsPerBar;
        const m = Math.floor(rel / score.beatsPerBar + 1e-6);
        return LEFT + m * mw + 18 + spread(from + m, rel - m * score.beatsPerBar) * (mw - 22);
      };
      // 休止：補滿空著的整拍
      // 整小節都空的，照慣例只畫一個全休止符，放中間
      const bpb = score.beatsPerBar;
      for (let b = from * bpb; b < to * bpb; b++) {
        const bar = Math.floor(b / bpb) * bpb;
        if (!list.some(({ s, n }) => s.beat < bar + bpb - 1e-6 && s.beat + n.dur > bar + 1e-6)) {
          if (b === bar) root.append(glyph('restW', LEFT + (b / bpb - from + 0.5) * mw - 5, yTop + GAP, 'ink'));
          continue;
        }
        if (!list.some(({ s, n }) => s.beat < b + 1 - 1e-6 && s.beat + n.dur > b + 1e-6)) root.append(glyph('restQ', X(b) - 5, yTop + 2 * GAP, 'ink'));
      }
      let label = null; // 上一個標出來的指號
      for (const { s, n } of list) {
        const x = X(s.beat);
        const step = stepOf(n.midi) - BOTTOM[hand];
        const y = yTop + 4 * GAP - step * (GAP / 2);
        const g = svg('g', { class: 'note' });
        for (let k = -2; k >= step; k -= 2) g.append(svg('line', { x1: x - 11, x2: x + 11, y1: yTop + 4 * GAP - (k * GAP) / 2, y2: yTop + 4 * GAP - (k * GAP) / 2, class: 'staff-line' }));
        for (let k = 10; k <= step; k += 2) g.append(svg('line', { x1: x - 11, x2: x + 11, y1: yTop + 4 * GAP - (k * GAP) / 2, y2: yTop + 4 * GAP - (k * GAP) / 2, class: 'staff-line' }));
        const open = n.dur >= 2;
        g.append(svg('ellipse', { cx: x, cy: y, rx: 6.4, ry: 4.6, transform: `rotate(-20 ${x} ${y})`, class: open ? 'head open' : 'head' }));
        const down = step >= 4;
        if (n.dur < 4) {
          const sx = down ? x - 5.9 : x + 5.9;
          const ey = down ? y + 33 : y - 33;
          g.append(svg('line', { x1: sx, x2: sx, y1: y, y2: ey, class: 'stem' }));
          if (n.dur < 1) g.append(glyph(down ? 'flagDown' : 'flagUp', sx, ey, 'flag'));
        }
        if (n.dur === 1.5 || n.dur === 3) g.append(svg('circle', { cx: x + 12, cy: y - (step % 2 ? 0 : 3), r: 1.9, class: 'dot' }));
        const above = hand === 'R';
        // 同一根手指連彈、擠到疊在一起時，只標第一個
        const crowded = label && label.f === n.finger && x - label.x < 21;
        if (!crowded) label = { f: n.finger, x };
        if (hints !== 'none' && !crowded) {
          const fy = above ? yTop - 24 : yTop + 4 * GAP + 22;
          g.append(svg('circle', { cx: x, cy: fy, r: 10.5, class: 'fing-dot', 'data-f': n.finger }), svg('text', { x, y: fy + 5, class: 'fing' }, String(n.finger)));
        }
        if (hints === 'full' && !crowded) g.append(svg('text', { x, y: above ? yTop + 4 * GAP + 34 : yTop + 4 * GAP + 48, class: 'sol' }, noteName(n.midi)));
        const mark = svg('text', { x, y: above ? yTop - 8 : yTop - 12, class: 'mark' });
        g.append(mark);
        root.append(g);
        // 分句 / 單小節練習時，外面用的是整首曲子的音符編號
        const id = s.srcIndex ?? s.index;
        at.set(`${id}${hand}`, { g, mark });
        if (!pos.has(id)) pos.set(id, { x: x - 15, y: y0 + 6, row: r });
      }
    });
    for (let m = 0; m <= to - from; m++) {
      const x = m === 0 ? 6 : LEFT + m * mw;
      const last = from + m === score.measures;
      root.append(svg('line', { x1: x, x2: x, y1: y0 + top, y2: y0 + top + (staves.length - 1) * pitch + 4 * GAP, class: last ? 'bar last' : 'bar' }));
      if (m < to - from) root.append(svg('text', { x: LEFT + m * mw + (m ? 4 : -42), y: y0 + 12, class: 'barno' }, String((score.offsetMeasure || 0) + from + m + 1)));
    }
  }

  const MARK = { ok: '', early: L.staff.early, late: L.staff.late, wrong: '✕', miss: L.staff.miss };
  return {
    el: root,
    rowHeight: rowH,
    /** 移動目前位置；回傳所在列，供外層捲動。 */
    setCurrent(index) {
      const p = pos.get(index);
      if (!p) { cursor.setAttribute('visibility', 'hidden'); return 0; }
      cursor.setAttribute('visibility', 'visible');
      cursor.setAttribute('x', p.x);
      cursor.setAttribute('y', p.y);
      return p.row;
    },
    /** state: ok | early | late | wrong | miss | null */
    mark(index, hand, state) {
      const e = at.get(`${index}${hand}`);
      if (!e) return;
      e.g.setAttribute('class', state ? `note is-${state}` : 'note');
      e.mark.textContent = state ? MARK[state] : '';
    },
    clear() { for (const e of at.values()) { e.g.setAttribute('class', 'note'); e.mark.textContent = ''; } },
  };
}
