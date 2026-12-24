/**
 * practice.js — 一課的練習畫面。三個步驟就是老師上課的順序：
 *   聽一次 → 等你彈（不計時，彈對才往下）→ 跟拍子（彈完給一個最該修的地方）。
 */
import { h, mount, out, creature } from './dom.js';
import { buildScore, sliceScore, midiFor, FINGER_NAMES, HAND_NAMES, solfegeOf } from './theory.js';
import { resolvePiece, LESSONS } from './content.js';
import { createWaitSession, judgeTempo, diagnose, isPass } from './judge.js';
import { createStaff } from './staff.js';
import { createStage } from './stage.js';
import { runSetup } from './setup.js';
import { load, save, record, dayKey } from './store.js';
import { track } from './stats.js';
import { encodeReport, lineShare, appUrl } from './share.js';
import { musicboxCard, pickCard } from './cta.js';

const clampBpm = (b) => Math.max(40, Math.min(160, Math.round(b)));

/**
 * @param {object} o
 * @param {HTMLElement} o.root
 * @param {object} o.lesson { id, title, piece | custom, hands, hints, why?, tips? }
 * @param {object} [o.homework] 老師出的作業
 * @param {{bar?:number, first?:boolean}} [o.start]
 */
export function openPractice({ root, piano, lesson, homework, start = {} }) {
  const piece = lesson.custom || resolvePiece(lesson.piece);
  const reading = lesson.hints === 'none';
  const canSplit = lesson.hands === 'both';
  const goalBpm = homework ? homework.bpm : piece.bpm;
  const st = { mode: load().passed[lesson.id] || reading ? 'wait' : 'listen', hands: lesson.hands, range: null, bpm: clampBpm(goalBpm * 0.8), drill: null, running: false };
  if (start.first) st.range = [0, 3];
  const began = Date.now();
  const hw = homework ? { tries: 0, best: null } : null;
  const weakCount = {};
  let tapHandler = null;
  let handsHandler = null;
  let score;
  let staff;
  let cancel = null; // 停掉正在進行的示範 / 等待 / 跟拍
  let setup = null;
  let gone = false;
  let flatFrames = 0;
  let seenFrames = 0;

  const stage = createStage({ onTap: (t) => tapHandler?.(t), onHands: (f) => { watchShape(f); handsHandler?.(f); } });
  const full = () => buildScore({ ...piece }, st.hands);
  const staffBox = h('div', { class: 'staff-box', tabindex: 0, 'aria-label': '樂譜' });
  const stageBox = h('div', { class: 'stage-box' });
  const status = h('p', { class: 'status', 'aria-live': 'polite' });
  const controls = h('div', { class: 'controls' });
  const result = h('section', { class: 'result', hidden: true, 'aria-live': 'polite' });
  const inputBtn = h('button', { type: 'button', class: 'btn small', onclick: chooseInput });

  // 手型只在鏡頭看得到時累計，彈完才提醒，不在彈的當下打斷
  function watchShape(f) {
    if (!st.running) return;
    for (const s of Object.values(f.shape)) if (s) { seenFrames++; if (s.flat) flatFrames++; }
  }

  function build() {
    const base = full();
    score = st.range ? sliceScore(base, st.range[0], Math.min(st.range[1], base.measures - 1)) : base;
    stage.configure({ strict: false, hands: st.hands, position: score.position, hints: lesson.hints });
    drawStaff();
  }
  function drawStaff() {
    staff = createStaff(score, { width: Math.max(300, Math.min(960, staffBox.clientWidth || root.clientWidth || 360)), hands: st.hands, hints: lesson.hints });
    mount(staffBox, staff.el);
  }
  const follow = (i) => {
    const row = staff.setCurrent(i);
    staffBox.scrollTo({ top: Math.max(0, row * staff.rowHeight - 4), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const srcIndex = (s) => s.srcIndex ?? s.index;
  const say = (t) => { status.textContent = t; };
  const stop = () => { cancel?.(); cancel = null; st.running = false; tapHandler = freePlay; stage.setTargets([]); };
  const sound = (t) => piano.play(midiFor(t.hand, t.finger, score.position), { gain: 0.45 + t.strength * 0.5 });
  const freePlay = (t) => { piano.unlock(); sound(t); stage.flash(t.hand, t.finger); };

  // ── 聽一次 ──
  function listen() {
    begin('listen');
    const spb = 60 / st.bpm;
    const t0 = piano.now() + 0.25;
    for (const s of score.steps) for (const n of s.notes) piano.play(n.midi, { when: t0 + s.beat * spb, dur: Math.max(0.3, n.dur * spb * 0.95) });
    say('先聽。眼睛看著譜，手指輕輕跟著想一次。');
    runClock(t0, spb, () => { say('聽完了，換你。'); st.running = false; stage.setTargets([]); renderControls(); });
  }
  /** 依音訊時鐘移動游標。 */
  function runClock(t0, spb, onEnd, onStep) {
    let i = -1;
    let raf = 0;
    const loop = () => {
      const beat = (piano.now() - t0) / spb;
      while (i + 1 < score.steps.length && score.steps[i + 1].beat <= beat + 0.04) {
        i++;
        follow(srcIndex(score.steps[i]));
        stage.setTargets(score.steps[i].notes, !reading);
        onStep?.(i);
      }
      if (beat >= score.totalBeats) { cancel = null; onEnd(); return; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    cancel = () => { cancelAnimationFrame(raf); piano.stopAll(); };
  }

  let counted = false;
  function begin(mode) {
    stop();
    if (mode !== 'listen' && !counted) { counted = true; track('practice_start', lesson.id); }
    piano.unlock();
    st.mode = mode;
    st.running = true;
    result.hidden = true;
    stageBox.hidden = false;
    staff.clear();
    flatFrames = seenFrames = 0;
    renderControls();
  }

  // ── 等你彈 ──
  function wait() {
    begin('wait');
    const s = createWaitSession(score);
    const t0 = Date.now();
    let wrongHere = 0;
    const aim = () => {
      const step = score.steps[s.index];
      follow(srcIndex(step));
      stage.setTargets(s.expected(), !reading || wrongHere >= 2);
      const want = s.expected();
      say(reading && wrongHere < 2 ? '看譜找手指：這個音是哪一根？' : want.map((n) => `${st.hands === 'both' ? HAND_NAMES[n.hand] : ''}${n.finger} 指（${FINGER_NAMES[n.finger]}）`).join(' + '));
    };
    tapHandler = (t) => {
      const at = score.steps[s.index];
      const r = s.input(t.hand, t.finger);
      sound(t);
      stage.flash(t.hand, t.finger, r.ok);
      if (!r.ok) {
        wrongHere++;
        aim();
        if (r.want) say(reading ? (wrongHere < 2 ? `剛剛是 ${solfegeOf(midiFor(t.hand, t.finger, score.position))}，再看一次音符在哪條線、哪個間。` : `答案是 ${r.want.finger} 指，${solfegeOf(r.want.midi)}。`) : `剛剛是 ${t.finger} 指，這個音要用 ${r.want.finger} 指。`);
        return;
      }
      if (r.advanced) {
        const missed = s.mistakes.some((m) => m.index === srcIndex(at));
        for (const n of at.notes) staff.mark(srcIndex(at), n.hand, missed ? 'wrong' : 'ok');
        wrongHere = 0;
      }
      if (r.done) { stop(); st.mode = 'wait'; waitDone(s, (Date.now() - t0) / 1000); } else aim();
    };
    cancel = () => {};
    aim();
  }

  function waitDone(s, seconds) {
    const notes = score.steps.length;
    const wrongSteps = new Set(s.mistakes.map((m) => m.index)).size;
    const acc = 1 - wrongSteps / notes;
    const pass = acc >= 0.85;
    record({ id: lesson.id, accuracy: acc, seconds, full: reading && !st.range, pass, bpm: 0 });
    const worst = [...s.mistakes.reduce((m, x) => m.set(`${x.hand}${x.want}`, (m.get(`${x.hand}${x.want}`) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1])[0];
    if (start.first && !st.firstDone) { st.firstDone = true; return firstSong(); }
    const again = btn('再彈一次', () => (reading ? reroll() : wait()));
    showResult({
      title: reading ? (pass ? '你已經會看譜找手指了' : '再熟一點就好') : pass ? '音都找到了' : '音找到了，再順一次會更穩',
      how: worst ? `最常猶豫的是${HAND_NAMES[worst[0][0]]} ${worst[0][1]} 指（${FINGER_NAMES[worst[0][1]]}），共 ${worst[1]} 次。` : '一個都沒錯。',
      facts: [[`${notes - wrongSteps} / ${notes}`, '一次就彈對']],
      main: reading ? (pass ? nextButton() || again : again) : pass ? btn('加上節拍', () => tempo(), true) : again,
      side: reading ? (pass ? again : null) : pass ? again : btn('加上節拍', () => tempo()),
    });
  }
  function reroll() {
    Object.assign(piece, resolvePiece(lesson.piece));
    build();
    wait();
  }

  /** 第一次彈完四小節：這一刻要讓人知道自己做到了什麼。 */
  function firstSong() {
    const msg = `我剛剛沒有琴，只用鏡頭彈了貝多芬的〈歡樂頌〉。你也試試看：\n${appUrl()}`;
    showResult({
      title: '你剛剛彈了貝多芬',
      how: '這是第九號交響曲〈歡樂頌〉的開頭。你只用了一隻手、五根手指，這正是鋼琴課第一個月的內容。',
      main: btn('從第一課開始', () => { location.hash = '#/l/l1'; }, true),
      side: btn('再彈一次', () => wait()),
      extra: h('p', {}, out(lineShare(msg), h('span', { class: 'link' }, '用 LINE 傳給朋友試試'))),
    });
  }

  // ── 跟拍子 ──
  function tempo() {
    begin('tempo');
    const spb = 60 / st.bpm;
    const count = score.beatsPerBar;
    const c0 = piano.now() + 0.35;
    const t0 = c0 + count * spb;
    for (let b = 0; b < count + score.totalBeats; b++) piano.click(c0 + b * spb, b % count === 0);
    const perf0 = piano.toPerf(t0);
    const taps = [];
    tapHandler = (t) => { sound(t); stage.flash(t.hand, t.finger); taps.push({ hand: t.hand, finger: t.finger, t: t.t - perf0 }); };
    stage.setTargets(score.steps[0].notes, !reading);
    follow(srcIndex(score.steps[0]));
    const timers = [];
    for (let b = 0; b < count; b++) timers.push(setTimeout(() => say(`${b + 1}${b === count - 1 ? '，準備' : ''}`), 350 + b * spb * 1000));
    const startAt = Date.now();
    runClock(t0, spb, () => {
      // 多等一下，收最後一個音（鏡頭有延遲）
      const end = setTimeout(() => { stop(); finish(taps, (Date.now() - startAt) / 1000); }, 450);
      cancel = () => clearTimeout(end);
    }, (i) => { if (i === 0) say('跟著節拍器，錯了也不要停。'); });
    const inner = cancel;
    cancel = () => { inner(); timers.forEach(clearTimeout); };
  }

  function finish(taps, seconds) {
    const cam = stage.source === 'camera';
    const r = judgeTempo(score, taps, { bpm: st.bpm, latency: cam ? load().latency ?? 90 : 0, autoLatency: cam });
    if (cam && r.accuracy > 0.7) save({ latency: Math.round(r.latency) });
    for (const n of r.notes) staff.mark(n.index, n.hand, n.state === 'ok' ? (n.timing === 'on' ? 'ok' : n.timing) : n.state);
    staff.setCurrent(-1);
    const whole = !st.range && st.hands === lesson.hands;
    const pass = isPass(r);
    if (whole) track('practice_complete', lesson.id);
    const d = diagnose(r, score);
    if (st.drill) return drillDone(pass, d, r, seconds);
    const weakBar = d.drill ? d.drill.from : undefined;
    if (weakBar != null) weakCount[weakBar] = (weakCount[weakBar] || 0) + 1;
    record({ id: lesson.id, bpm: st.bpm, accuracy: r.accuracy, onTime: r.onTime, seconds, full: whole, pass: pass && st.bpm >= clampBpm(goalBpm * 0.8), weakBar });
    if (hw && whole) {
      hw.tries++;
      const bars = Array.from({ length: score.measures }, (_, m) => { const l = r.notes.filter((n) => n.measure === m); return l.length ? Math.round((100 * l.filter((n) => n.state === 'ok').length) / l.length) : 100; });
      const cand = { accuracy: Math.round(r.accuracy * 100), onTime: Math.round(r.onTime * 100), bpm: st.bpm, finding: d.title, bars, pass };
      const val = (x) => (x.pass ? 1000 + x.bpm : x.accuracy);
      if (!hw.best || val(cand) >= val(hw.best)) hw.best = cand;
    }
    const facts = [[`${Math.round(r.accuracy * 100)}%`, '音彈對'], [`${Math.round(r.onTime * 100)}%`, '拍子準'], [String(st.bpm), '每分鐘拍數']];
    const again = btn('再彈一次', () => tempo());
    const setBpm = (b) => () => { st.bpm = clampBpm(b); tempo(); };
    let main;
    let side = again;
    if (d.drill) main = btn(`只練第 ${d.drill.from + 1} 小節`, () => startDrill(d.drill), true);
    else if (d.slower) main = btn(`放慢到 ${clampBpm(d.slower)} 再試`, setBpm(d.slower), true);
    else if (pass && st.bpm < goalBpm) main = btn(`加到 ${clampBpm(Math.min(goalBpm, st.bpm + 8))}`, setBpm(Math.min(goalBpm, st.bpm + 8)), true);
    else if (pass && st.range) main = btn('接回全曲', () => { st.range = null; build(); tempo(); }, true);
    else if (pass && !hw && nextButton()) main = nextButton();
    else { main = btn('再彈一次', () => tempo(), true); side = null; }
    const flat = cam && seenFrames > 60 && flatFrames / seenFrames > 0.6;
    const card = hw ? null : pickCard(load(), { lessonId: lesson.id, passed: pass && whole, sameWeak: weakBar != null ? weakCount[weakBar] : 0 });
    showResult({
      title: d.title,
      how: pass && st.bpm >= goalBpm ? '目標速度也彈穩了。隔天再彈一次，才算真的記住。' : d.how,
      facts, main, side,
      extra: [
        flat && h('p', { class: 'note' }, '手型提醒（僅供參考）：手指看起來有點躺平。想像手裡握著一顆小橘子，用指尖按。'),
        cam && h('p', { class: 'note' }, `已自動扣掉鏡頭延遲約 ${Math.round(r.latency)} 毫秒。`),
        hw && hw.best && h('p', {}, h('button', { type: 'button', class: 'btn', onclick: report }, `回報給老師（練了 ${hw.tries} 次）`)),
        card && musicboxCard(card, 'result'),
      ],
    });
  }

  // ── 只練一小節：放慢，連續三次彈對 ──
  function startDrill(d) {
    setDrill(d);
    tempo();
  }
  function setDrill(d) {
    st.back = { bpm: st.bpm, range: st.range };
    st.drill = { ...d, clean: 0 };
    st.range = [d.from, d.to];
    st.bpm = d.bpm;
    build();
  }
  function endDrill() {
    st.bpm = st.back.bpm;
    st.range = st.back.range;
    st.drill = null;
    build();
  }
  function drillDone(pass, d, r, seconds) {
    const dr = st.drill;
    dr.clean = pass ? dr.clean + 1 : 0;
    const done = dr.clean >= 3;
    record({ id: lesson.id, bpm: st.bpm, accuracy: r.accuracy, onTime: r.onTime, seconds, clearedBar: done ? dr.from : undefined });
    const dots = h('div', { class: 'dots', 'aria-label': `連續彈對 ${dr.clean} 次` }, [1, 2, 3].map((i) => h('i', { class: i <= dr.clean ? 'on' : '' }, String(i))));
    showResult(done
      ? { title: `第 ${dr.from + 1} 小節修好了`, how: '現在接回整首，看看它會不會又卡住。', extra: dots, main: btn('接回去', () => { endDrill(); tempo(); }, true) }
      : { title: pass ? `連續 ${dr.clean} 次了，還差 ${3 - dr.clean} 次` : '再一次，不急', how: pass ? '保持一樣的速度。' : d.kind === 'pass' ? '拍子再穩一點。' : d.how, extra: dots, main: btn('再來', () => tempo(), true), side: btn('先不練這個', () => { endDrill(); idle(); }) });
  }

  // ── 作業回報 ──
  function report() {
    const b = hw.best;
    const token = encodeReport({ title: homework.title, who: homework.who, date: dayKey(), ...b, goal: homework.bpm, tries: hw.tries, minutes: Math.max(1, Math.round((Date.now() - began) / 60000)) });
    const url = `${location.origin}/#/report=${token}`;
    const msg = `${homework.who || '我'}練了「${homework.title}」${hw.tries} 次，最好的一次：音 ${b.accuracy}%、拍子 ${b.onTime}%、速度 ${b.bpm}。\n${url}`;
    const copied = h('span', { class: 'note', 'aria-live': 'polite' });
    showResult({
      title: '把今天的練習傳給老師', how: '老師會看到：練了幾次、最好的一次、哪幾小節還不穩。不包含影像和聲音。',
      main: h('a', { class: 'cta', href: lineShare(msg), target: '_blank', rel: 'noopener' }, '用 LINE 傳'),
      side: btn('複製文字', async () => { try { await navigator.clipboard.writeText(msg); copied.textContent = '已複製'; } catch { copied.textContent = '複製失敗，請改用 LINE 傳'; } }),
      extra: [copied, h('p', {}, h('a', { class: 'link', href: url }, '先看看老師會看到什麼'))],
    });
  }

  // ── 畫面 ──
  const btn = (label, fn, primary) => h('button', { type: 'button', class: primary ? 'cta' : 'btn', onclick: fn }, label);
  function nextButton() {
    const i = LESSONS.findIndex((l) => l.id === lesson.id);
    const n = i >= 0 && LESSONS[i + 1];
    return n ? h('a', { class: 'cta', href: `#/l/${n.id}` }, `下一課：${n.title}`) : null;
  }
  function showResult({ title, how, facts, main, side, extra, happy = 3 }) {
    if (gone) return;
    st.running = false;
    say('');
    mount(result, h('div', { class: 'result-top' }, h('div', {}, h('h2', { tabindex: -1 }, title), how && h('p', { class: 'how' }, how)), creature(happy, { sing: true })),
      facts && h('dl', { class: 'facts' }, facts.map(([v, k]) => h('div', {}, h('dd', {}, v), h('dt', {}, k)))),
      h('div', { class: 'row' }, main, side), extra);
    result.hidden = false;
    stageBox.hidden = true;
    renderControls();
    result.querySelector('h2').focus({ preventScroll: true });
    result.scrollIntoView({ block: 'nearest' });
  }
  function idle() {
    stop();
    result.hidden = true;
    stageBox.hidden = false;
    staff.clear();
    follow(srcIndex(score.steps[0]));
    say(reading ? '每次題目都不一樣。準備好就按「開始」。' : { listen: '先聽一次，知道它應該是什麼聲音。', wait: '換你彈。不計時，彈對才往下走。', tempo: '跟著節拍器彈，錯了也不要停。' }[st.mode]);
    renderControls();
  }
  function renderControls() {
    if (setup) { mount(controls); return; }
    if (st.running) { mount(controls, btn('停', () => idle())); return; }
    const seg = (on, label, fn) => h('button', { type: 'button', class: 'seg', 'aria-pressed': String(on), onclick: fn }, label);
    const re = (patch) => () => { Object.assign(st, patch); st.drill = null; build(); idle(); };
    const base = full();
    const phrases = [];
    if (base.measures > 4 && !reading) for (let i = 0; i < base.measures; i += 4) phrases.push([i, Math.min(i + 3, base.measures - 1)]);
    const bpmOut = h('output', {}, String(st.bpm));
    const bump = (d) => () => { st.bpm = clampBpm(st.bpm + d); bpmOut.textContent = st.bpm; };
    const last = st.mode;
    const step = (n, label, mode, fn) => h('button', { type: 'button', class: `step${last === mode && result.hidden ? ' on' : ''}`, onclick: fn }, h('b', {}, n), label);
    mount(controls,
      reading ? h('div', { class: 'steps' }, btn('開始', () => wait(), true))
        : h('div', { class: 'steps' }, step('1', '聽一次', 'listen', listen), step('2', '等你彈', 'wait', wait), step('3', '跟拍子', 'tempo', tempo)),
      h('div', { class: 'opts' },
        !reading && h('div', { class: 'opt' }, h('span', {}, '速度'), h('button', { type: 'button', class: 'round', 'aria-label': '放慢', onclick: bump(-4) }, '−'), bpmOut, h('button', { type: 'button', class: 'round', 'aria-label': '加快', onclick: bump(4) }, '+')),
        phrases.length > 1 && h('div', { class: 'opt', role: 'group', 'aria-label': '範圍' }, seg(!st.range, '全曲', re({ range: null })), phrases.map((p, i) => seg(st.range && st.range[0] === p[0] && st.range[1] === p[1], `第 ${i + 1} 句`, re({ range: p })))),
        canSplit && h('div', { class: 'opt', role: 'group', 'aria-label': '哪隻手' }, seg(st.hands === 'L', '左手', re({ hands: 'L' })), seg(st.hands === 'R', '右手', re({ hands: 'R' })), seg(st.hands === 'both', '雙手', re({ hands: 'both' })))));
  }

  function needsCalib() {
    const c = load().calib || {};
    return (st.hands === 'both' ? ['R', 'L'] : [st.hands]).filter((x) => !c[x]);
  }
  function openCamera(auto) {
    stop();
    result.hidden = true;
    stageBox.hidden = false;
    const c = load().calib || {};
    for (const x of ['R', 'L']) if (c[x]) stage.detector.setThresholds(x, c[x]);
    const missing = needsCalib();
    const finishSetup = () => {
      setup = null; handsHandler = null; tapHandler = freePlay;
      mount(stageBox, stage.el); build(); labelInput();
      if (start.first) wait(); else idle();
    };
    if (auto && !missing.length) {
      // 之前校正過：直接開，不再走一次流程
      // 舞台留在頁面裡：video 播放中被移出文件，瀏覽器會中斷播放
      mount(stageBox, stage.el);
      say('正在打開鏡頭…');
      stage.useCamera().then(() => { if (!gone) finishSetup(); }).catch((e) => { if (gone) return; stage.useKeys(); mount(stageBox, stage.el); labelInput(); say(e.message); });
      return;
    }
    setup = runSetup({
      root: stageBox, stage, piano, hands: missing.length === 1 ? missing[0] : st.hands,
      bindTap: (f) => { tapHandler = f; }, bindHands: (f) => { handsHandler = f; },
      onDone: finishSetup,
      onKeys: () => { save({ input: 'keys' }); finishSetup(); },
    });
    say('');
    renderControls();
  }
  function labelInput() {
    inputBtn.textContent = { camera: '輸入：鏡頭', keys: '輸入：觸控 / 鍵盤', midi: '輸入：電子琴' }[stage.source];
  }
  function chooseInput() {
    const dlg = h('dialog', { class: 'dlg', 'aria-label': '選擇輸入方式' });
    const pick = (fn) => async () => { dlg.close(); dlg.remove(); await fn(); };
    const warn = h('p', { class: 'warn', role: 'alert' });
    mount(dlg, h('h2', {}, '你要用什麼彈？'),
      h('button', { type: 'button', class: 'choice', onclick: pick(() => openCamera(true)) }, h('b', {}, '鏡頭'), h('span', {}, '沒有琴的時候。練手指、節奏和看譜。')),
      load().calib && h('button', { type: 'button', class: 'choice', onclick: pick(() => { save({ calib: null }); stage.detector.setThresholds('R', null); stage.detector.setThresholds('L', null); openCamera(false); }) }, h('b', {}, '重新校正鏡頭'), h('span', {}, '換了位置，或常常判斷錯的時候。')),
      h('button', { type: 'button', class: 'choice', onclick: pick(() => { setup?.close(); setup = null; stage.useKeys(); save({ input: 'keys' }); mount(stageBox, stage.el); build(); labelInput(); idle(); }) }, h('b', {}, '觸控 / 電腦鍵盤'), h('span', {}, '左手 A S D F V，右手 N J K L ;')),
      h('button', { type: 'button', class: 'choice', onclick: async () => {
        try { const name = await stage.useMidi(); setup?.close(); setup = null; dlg.close(); dlg.remove(); mount(stageBox, stage.el); build(); labelInput(); idle(); say(`已接上 ${name}。`); } catch (e) { warn.textContent = e.message; }
      } }, h('b', {}, '真的電子琴（MIDI）'), h('span', {}, '家裡有琴了？用 USB 接上電腦，一樣能練。')),
      warn, h('button', { type: 'button', class: 'text-btn', onclick: pick(() => {}) }, '取消'));
    document.body.append(dlg);
    dlg.addEventListener('cancel', () => setTimeout(() => dlg.remove()));
    dlg.showModal();
  }

  const about = lesson.why && h('details', { class: 'about', open: !load().passed[lesson.id] && !start.first && innerHeight > 1000 },
    h('summary', {}, '為什麼練這個'), h('p', {}, lesson.why), h('ul', { class: 'plain' }, lesson.tips.map((t) => h('li', {}, t))));
  mount(root, h('div', { class: 'practice' },
    h('header', { class: 'p-head' }, h('a', { class: 'back', href: '#/' }, '← 首頁'), h('div', {}, h('h1', {}, lesson.title), piece.by && h('p', { class: 'note' }, piece.by)), inputBtn),
    homework && h('div', { class: 'hw-note' }, h('b', {}, `${homework.who ? `${homework.who}，` : ''}老師交代：`), h('span', {}, homework.note || '照著譜練熟。'), h('span', { class: 'note' }, `目標：速度 ${homework.bpm}，跟拍子彈 ${homework.times} 次`)),
    about, staffBox, status, stageBox, result, controls));
  mount(stageBox, stage.el);
  labelInput();
  tapHandler = freePlay;
  build();
  // 從「先修上次卡住的地方」進來：直接進入單小節練習，連續三次對了才算修好
  if (start.bar != null && start.bar < full().measures) setDrill({ from: start.bar, to: start.bar, bpm: clampBpm(goalBpm * 0.75) });
  idle();
  if (st.drill) say('先修這一小節：跟拍子彈，連續三次對了就過關。');
  if (load().input === 'camera' || start.first) openCamera(!start.first);

  let w = staffBox.clientWidth;
  const onResize = () => { if (Math.abs(staffBox.clientWidth - w) < 8) return; w = staffBox.clientWidth; if (!st.running) { drawStaff(); staff.setCurrent(srcIndex(score.steps[0])); } };
  window.addEventListener('resize', onResize);
  const onHide = () => { if (document.hidden && st.running && st.mode !== 'wait') idle(); };
  document.addEventListener('visibilitychange', onHide);

  return () => { gone = true; stop(); setup?.close(); stage.destroy(); window.removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', onHide); };
}
