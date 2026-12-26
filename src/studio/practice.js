/**
 * practice.js — 一課的練習畫面。三個步驟就是老師上課的順序：
 *   聽一次 → 等你彈（不計時，彈對才往下）→ 跟拍子（彈完給一個最該修的地方）。
 */
import { L, base as homeUrl } from '../i18n/index.js';
import { h, mount, creature } from './dom.js';
import { buildScore, sliceScore, midiFor, fingerName, handName, noteName } from './theory.js';
import { resolvePiece, findLesson, LESSONS } from './content.js';
import { mostMissedMeasure, createWaitSession, judgeTempo, diagnose, isPass } from './judge.js';
import { createStaff } from './staff.js';
import { createStage } from './stage.js';
import { runSetup } from './setup.js';
import { load, save, record, dayKey } from './store.js';
import { encodeReport, shareButton, copyText, appUrl } from './share.js';
import { musicboxCard, pickCard } from './cta.js';

const clampBpm = (b) => Math.max(40, Math.min(160, Math.round(b)));

/**
 * @param {object} o
 * @param {HTMLElement} o.root
 * @param {object} o.lesson { id, title, piece | custom, hands, hints, why?, tips? }
 * @param {object} [o.homework] 老師出的作業
 * @param {{bar?:number, first?:boolean, keys?:boolean}} [o.start]
 */
export function openPractice({ root, piano, lesson, homework, start = {} }) {
  const T = L.practice;
  const piece = lesson.custom || resolvePiece(lesson.piece);
  const reading = lesson.hints === 'none';
  const canSplit = lesson.hands === 'both' && ['R', 'L'].every((hand) => buildScore(piece, hand).steps.length);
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
  const staffBox = h('div', { class: 'staff-box', tabindex: 0, 'aria-label': T.sheet });
  const stageBox = h('div', { class: 'stage-box' });
  const status = h('p', { class: 'status', 'aria-live': 'polite' });
  const position = h('span', { class: 'progress-label' });
  const progress = h('progress', { 'aria-label': T.sheet });
  const beatStrip = h('span', { class: 'beat-strip', 'aria-hidden': 'true' });
  const meter = h('div', { class: 'practice-meter' }, position, progress, beatStrip);
  function showPosition(index) {
    const step = score.steps[index];
    if (!step) return;
    const bar = L.home.bar(step.measure + 1).replace(/^[,，、・· ]+/, '');
    position.textContent = bar;
    progress.max = score.steps.length;
    progress.value = index + 1;
    progress.setAttribute('aria-valuetext', bar);
  }
  function pulse(beat) {
    Array.from(beatStrip.children).forEach((node, i) => node.classList.toggle('current', i === beat));
  }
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
    mount(beatStrip, Array.from({ length: score.beatsPerBar }, (_, i) => h('b', {}, String(i + 1))));
    showPosition(0);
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
    say(T.listening);
    runClock(t0, spb, () => { say(T.listened); st.mode = 'wait'; pulse(-1); staff.setCurrent(-1); st.running = false; stage.setTargets([]); renderControls(); });
  }
  /** 依音訊時鐘移動游標。 */
  function runClock(t0, spb, onEnd, onStep) {
    let i = -1;
    let raf = 0;
    let lastBeat = -1;
    const loop = () => {
      const beat = (piano.now() - t0) / spb;
      const tick = Math.floor(beat);
      if (tick >= 0 && tick !== lastBeat) {
        lastBeat = tick;
        pulse(tick % score.beatsPerBar);
      }
      while (i + 1 < score.steps.length && score.steps[i + 1].beat <= beat + 0.04) {
        i++;
        showPosition(i);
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

  function begin(mode) {
    stop();
    piano.unlock();
    st.mode = mode;
    showPosition(0);
    pulse(-1);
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
      showPosition(s.index);
      pulse(Math.floor(step.beat) % score.beatsPerBar);
      follow(srcIndex(step));
      stage.setTargets(s.expected(), !reading || wrongHere >= 2);
      const want = s.expected();
      say(reading && wrongHere < 2 ? T.readAsk : want.map((n) => T.want(st.hands === 'both' ? handName(n.hand) : '', n.finger, fingerName(n.finger))).join(' + '));
    };
    tapHandler = (t) => {
      const at = score.steps[s.index];
      const r = s.input(t.hand, t.finger);
      sound(t);
      stage.flash(t.hand, t.finger, r.ok);
      if (!r.ok) {
        wrongHere++;
        aim();
        if (r.want && r.want.hand !== t.hand) say(T.want(handName(r.want.hand), r.want.finger, fingerName(r.want.finger)));
        else if (r.want) say(reading ? (wrongHere < 2 ? T.readWrong(noteName(midiFor(t.hand, t.finger, score.position))) : T.readAnswer(r.want.finger, noteName(r.want.midi))) : T.wrong(t.finger, r.want.finger));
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
    const worst = [...s.mistakes.reduce((m, x) => m.set(`${x.wantHand}${x.want}`, (m.get(`${x.wantHand}${x.want}`) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1])[0];
    if (start.first && !st.firstDone) { st.firstDone = true; return firstSong(); }
    const next = reading && pass ? nextButton() : null;
    const again = btn(T.again, reading ? reroll : wait, !pass || (reading && !next));
    // 不計時練習也能直接重練最常卡住的小節，先找對手指，再回原段落。
    const trouble = mostMissedMeasure(s.mistakes);
    const retryBar = trouble != null && score.measures > 1 && !reading && !st.drill
      ? btn(T.onlyBar(trouble + 1), () => {
          st.resumeRange = st.range;
          st.range = [trouble, trouble];
          build();
          wait();
        }) : null;
    const resume = 'resumeRange' in st && btn(T.rejoin, () => {
      st.range = st.resumeRange;
      delete st.resumeRange;
      build();
      wait();
    }, pass);
    let main = again;
    let side = null;
    if (reading) {
      if (next) { main = next; side = again; }
    } else if (resume) {
      main = pass ? resume : again;
      side = pass ? again : resume;
    } else {
      const followBeat = btn(T.addBeat, tempo, pass);
      main = pass ? followBeat : again;
      side = retryBar || (pass ? again : followBeat);
    }
    showResult({
      title: reading ? (pass ? T.readPass : T.readMore) : pass ? T.waitPass : T.waitMore,
      how: worst ? T.worst(handName(worst[0][0]), worst[0][1], fingerName(worst[0][1]), worst[1]) : T.flawless,
      facts: [[`${notes - wrongSteps} / ${notes}`, T.firstTry]],
      main, side,
    });
  }
  function reroll() {
    Object.assign(piece, resolvePiece(lesson.piece));
    build();
    wait();
  }

  /** 第一次彈完四小節：這一刻要讓人知道自己做到了什麼。 */
  function firstSong() {
    const msg = T.firstMsg(appUrl());
    showResult({
      title: T.firstTitle,
      how: T.firstHow,
      main: btn(T.fromOne, () => { location.hash = '#/l/l1'; }, true),
      side: btn(T.again, () => wait()),
      extra: h('p', {}, shareButton(msg, T.shareFriend, 'link')),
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
    for (let b = 0; b < count; b++) timers.push(setTimeout(() => { pulse(b); say(T.count(b + 1, b === count - 1)); }, 350 + b * spb * 1000));
    const startAt = Date.now();
    runClock(t0, spb, () => {
      // 多等一下，收最後一個音（鏡頭有延遲）
      const end = setTimeout(() => { stop(); finish(taps, (Date.now() - startAt) / 1000); }, 450);
      cancel = () => clearTimeout(end);
    }, (i) => { if (i === 0) say(T.keepGoing); });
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
    const d = diagnose(r, score);
    if (d.kind === 'silent' && !cam) d.how = stage.source === 'keys' ? T.keysOpt[1] : T.midi[1];
    if (st.drill) return drillDone(pass, d, r, seconds);
    const weakBar = d.drill ? d.drill.from : undefined;
    if (weakBar != null) weakCount[weakBar] = (weakCount[weakBar] || 0) + 1;
    // 老師指定的單手作業可回報，但不能代替整課的雙手練習。
    const assignedPart = homework?.lessonId && findLesson(homework.lessonId)?.hands !== lesson.hands;
    record({ id: lesson.id, bpm: st.bpm, accuracy: r.accuracy, onTime: r.onTime, seconds, full: whole && !assignedPart, pass: pass && st.bpm >= clampBpm(goalBpm * 0.8), weakBar: assignedPart ? undefined : weakBar });
    if (hw && whole) {
      hw.tries++;
      hwProgress.value = Math.min(hw.tries, homework.times);
      hwCount.textContent = `${hw.tries} / ${homework.times}`;
      const bars = Array.from({ length: score.measures }, (_, m) => { const l = r.notes.filter((n) => n.measure === m); return l.length ? Math.round((100 * l.filter((n) => n.state === 'ok').length) / l.length) : 100; });
      const cand = { accuracy: Math.round(r.accuracy * 100), onTime: Math.round(r.onTime * 100), bpm: st.bpm, finding: d.title, bars, pass };
      const val = (x) => (x.pass ? 1000 + x.bpm : x.accuracy);
      if (!hw.best || val(cand) >= val(hw.best)) hw.best = cand;
    }
    const facts = [[L.pct(Math.round(r.accuracy * 100)), T.facts[0]], [L.pct(Math.round(r.onTime * 100)), T.facts[1]], [String(st.bpm), T.facts[2]]];
    const again = btn(T.again, () => tempo());
    const setBpm = (b) => () => { st.bpm = clampBpm(b); tempo(); };
    let main;
    let side = again;
    if (d.drill) main = btn(T.onlyBar(d.drill.from + 1), () => startDrill(d.drill), true);
    else if (d.slower) main = btn(T.slower(clampBpm(d.slower)), setBpm(d.slower), true);
    else if (pass && st.bpm < goalBpm) main = btn(T.faster(clampBpm(Math.min(goalBpm, st.bpm + 8))), setBpm(Math.min(goalBpm, st.bpm + 8)), true);
    else if (pass && st.range) main = btn(T.whole, () => { st.range = null; build(); tempo(); }, true);
    else if (pass && !hw && nextButton()) main = nextButton();
    else { main = btn(T.again, () => tempo(), true); side = null; }
    const flat = cam && seenFrames > 60 && flatFrames / seenFrames > 0.6;
    const card = hw ? null : pickCard(load(), { lessonId: lesson.id, passed: pass && whole, sameWeak: weakBar != null ? weakCount[weakBar] : 0 });
    showResult({
      title: d.title,
      how: pass && st.bpm >= goalBpm ? T.goal : d.how,
      facts, main, side,
      extra: [
        flat && h('p', { class: 'note' }, T.flat),
        cam && h('p', { class: 'note' }, T.latency(Math.round(r.latency))),
        hw && hw.best && h('p', {}, h('button', { type: 'button', class: 'btn', onclick: report }, T.report(hw.tries))),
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
    const dots = h('div', { class: 'dots', 'aria-label': T.streak(dr.clean) }, [1, 2, 3].map((i) => h('i', { class: i <= dr.clean ? 'on' : '' }, String(i))));
    showResult(done
      ? { title: T.fixed(dr.from + 1), how: T.fixedHow, extra: dots, main: btn(T.rejoin, () => { endDrill(); tempo(); }, true) }
      : { title: pass ? T.streakLeft(dr.clean, 3 - dr.clean) : T.noRush, how: pass ? T.sameSpeed : d.kind === 'pass' ? T.steadier : d.how, extra: dots, main: btn(T.more, () => tempo(), true), side: btn(T.skipDrill, () => { endDrill(); idle(); }) });
  }

  // ── 作業回報 ──
  function report() {
    const b = hw.best;
    const token = encodeReport({ title: homework.title, who: homework.who, date: dayKey(), ...b, goal: homework.bpm, tries: hw.tries, minutes: Math.max(1, Math.round((Date.now() - began) / 60000)) });
    const url = `${location.origin}${homeUrl()}#/report=${token}`;
    const msg = T.reportMsg(homework.who, homework.title, hw.tries, b, url);
    const copied = h('span', { class: 'note', 'aria-live': 'polite' });
    showResult({
      title: T.reportTitle, how: T.reportHow,
      main: shareButton(msg, T.send),
      side: btn(T.copy, async () => { copied.textContent = (await copyText(msg)) ? T.copied : T.copyFail; }),
      extra: [copied, h('p', {}, h('a', { class: 'link', href: url }, T.preview))],
    });
  }

  // ── 畫面 ──
  const btn = (label, fn, primary) => h('button', { type: 'button', class: primary ? 'cta' : 'btn', onclick: fn }, label);
  function nextButton() {
    const i = LESSONS.findIndex((l) => l.id === lesson.id);
    const n = i >= 0 && LESSONS[i + 1];
    return n ? h('a', { class: 'cta', href: `#/l/${n.id}` }, T.next(n.title)) : null;
  }
  function showResult({ title, how, facts, main, side, extra, happy = 3 }) {
    if (gone) return;
    st.running = false;
    pulse(-1);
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
    pulse(-1);
    showPosition(0);
    follow(srcIndex(score.steps[0]));
    say(reading ? T.idleRead : T.idle[st.mode]);
    renderControls();
  }
  function renderControls() {
    staffBox.hidden = !!setup;
    meter.hidden = !!setup || !result.hidden;
    if (setup || (reading && !result.hidden)) { mount(controls); return; }
    if (st.running) {
      mount(controls, btn(T.stop, idle));
      return;
    }
    const seg = (on, label, fn) => h('button', { type: 'button', class: 'seg', 'aria-pressed': String(on), onclick: fn }, label);
    const re = (patch) => () => {
      if (st.drill) endDrill();
      if ('resumeRange' in st) { st.range = st.resumeRange; delete st.resumeRange; }
      Object.assign(st, patch);
      build();
      if (!score.steps.length) { st.range = null; build(); }
      idle();
    };
    const base = full();
    const phrases = [];
    if (base.measures > 4 && !reading) for (let i = 0; i < base.measures; i += 4) phrases.push([i, Math.min(i + 3, base.measures - 1)]);
    const bpmOut = h('output', {}, String(st.bpm));
    const bump = (d) => () => { st.bpm = clampBpm(st.bpm + d); bpmOut.textContent = st.bpm; };
    const last = st.mode;
    const step = (n, label, mode, fn) => h('button', { type: 'button', class: `step${last === mode && result.hidden ? ' on' : ''}`, onclick: fn }, h('b', {}, n), label);
    mount(controls,
      result.hidden && ('resumeRange' in st) && btn(T.rejoin, re({ range: st.resumeRange })),
      reading ? h('div', { class: 'steps' }, btn(T.start, () => wait(), true))
        : h('div', { class: 'steps' }, step('1', T.steps[0], 'listen', listen), step('2', T.steps[1], 'wait', wait), step('3', T.steps[2], 'tempo', tempo)),
      h('div', { class: 'opts' },
        !reading && h('div', { class: 'opt' }, h('span', {}, T.speed), h('button', { type: 'button', class: 'round', 'aria-label': T.down, onclick: bump(-4) }, '−'), bpmOut, h('button', { type: 'button', class: 'round', 'aria-label': T.up, onclick: bump(4) }, '+')),
        phrases.length > 1 && h('div', { class: 'opt', role: 'group', 'aria-label': T.range }, seg(!st.range, T.all, re({ range: null })), phrases.map((p, i) => seg(st.range && st.range[0] === p[0] && st.range[1] === p[1], T.phrase(i + 1), re({ range: p })))),
        canSplit && h('div', { class: 'opt', role: 'group', 'aria-label': T.which }, seg(st.hands === 'L', L.hands.L, re({ hands: 'L' })), seg(st.hands === 'R', L.hands.R, re({ hands: 'R' })), seg(st.hands === 'both', L.hands.both, re({ hands: 'both' })))));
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
      staffBox.hidden = false; mount(stageBox, stage.el); build(); labelInput();
      if (start.first) wait(); else idle();
    };
    if (auto && !missing.length) {
      // 之前校正過：直接開，不再走一次流程
      // 舞台留在頁面裡：video 播放中被移出文件，瀏覽器會中斷播放
      mount(stageBox, stage.el);
      say(T.opening);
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
    inputBtn.textContent = T.input[stage.source];
  }
  function chooseInput() {
    if (st.running) idle();
    const dlg = h('dialog', { class: 'dlg', 'aria-label': T.chooseAria });
    const pick = (fn) => async () => { dlg.close(); dlg.remove(); await fn(); };
    const warn = h('p', { class: 'warn', role: 'alert' });
    mount(dlg, h('h2', {}, T.choose),
      h('button', { type: 'button', class: 'choice', onclick: pick(() => openCamera(true)) }, h('b', {}, T.camera[0]), h('span', {}, T.camera[1])),
      load().calib && h('button', { type: 'button', class: 'choice', onclick: pick(() => { save({ calib: null }); stage.detector.setThresholds('R', null); stage.detector.setThresholds('L', null); openCamera(false); }) }, h('b', {}, T.recal[0]), h('span', {}, T.recal[1])),
      h('button', { type: 'button', class: 'choice', onclick: pick(() => { setup?.close(); setup = null; stage.useKeys(); save({ input: 'keys' }); mount(stageBox, stage.el); build(); labelInput(); idle(); }) }, h('b', {}, T.keysOpt[0]), h('span', {}, T.keysOpt[1])),
      h('button', { type: 'button', class: 'choice', onclick: async () => {
        try { const name = await stage.useMidi(); setup?.close(); setup = null; dlg.close(); dlg.remove(); mount(stageBox, stage.el); build(); labelInput(); idle(); say(T.midiOn(name)); } catch (e) { warn.textContent = e.message; }
      } }, h('b', {}, T.midi[0]), h('span', {}, T.midi[1])),
      warn, h('button', { type: 'button', class: 'text-btn', onclick: pick(() => {}) }, T.cancel));
    document.body.append(dlg);
    dlg.addEventListener('cancel', () => setTimeout(() => dlg.remove()));
    dlg.showModal();
  }

  const hwProgress = homework && h('progress', { max: homework.times, value: 0, 'aria-label': T.steps[2] });
  const hwCount = homework && h('b', {}, `0 / ${homework.times}`);
  const about = lesson.why && h('details', { class: 'about', open: !load().passed[lesson.id] && !start.first && innerHeight > 1000 },
    h('summary', {}, T.why), h('p', {}, lesson.why), h('ul', { class: 'plain' }, lesson.tips.map((t) => h('li', {}, t))));
  mount(root, h('div', { class: 'practice' },
    h('header', { class: 'p-head' }, h('a', { class: 'back', href: '#/' }, T.home), h('div', {}, h('h1', {}, lesson.title), piece.by && h('p', { class: 'note' }, piece.by)), inputBtn),
    homework && h('div', { class: 'hw-note' }, h('b', {}, T.teacherSays(homework.who)), h('span', {}, homework.note || T.defaultNote), h('span', { class: 'note' }, T.target(homework.bpm, homework.times)), h('div', { class: 'hw-progress' }, hwProgress, hwCount)),
    about, staffBox, meter, status, stageBox, result, controls));
  mount(stageBox, stage.el);
  labelInput();
  tapHandler = freePlay;
  build();
  // 從「先修上次卡住的地方」進來：直接進入單小節練習，連續三次對了才算修好
  if (start.bar != null && full().steps.some((step) => step.measure === start.bar)) setDrill({ from: start.bar, to: start.bar, bpm: clampBpm(goalBpm * 0.75) });
  idle();
  if (st.drill) say(T.drillIntro);
  if (start.keys) { save({ input: 'keys' }); wait(); }
  else if (load().input === 'camera' || start.first) openCamera(!start.first);

  let w = staffBox.clientWidth;
  const onResize = () => { if (Math.abs(staffBox.clientWidth - w) < 8) return; w = staffBox.clientWidth; if (!st.running) { drawStaff(); staff.setCurrent(srcIndex(score.steps[0])); } };
  window.addEventListener('resize', onResize);
  const onHide = () => { if (document.hidden && st.running && st.mode !== 'wait') idle(); };
  document.addEventListener('visibilitychange', onHide);

  return () => { gone = true; stop(); setup?.close(); stage.destroy(); window.removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', onHide); };
}
