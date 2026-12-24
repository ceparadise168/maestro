/**
 * stage.js — 練習舞台：鏡頭畫面、桌面上的琴鍵、手指編號，以及沒有鏡頭時的觸控琴鍵。
 * 對外只送出一種事件：哪隻手、哪根手指、什麼時候。
 */
import { h, mount } from './dom.js';
import { createCamera } from './camera.js';
import { createTapDetector, palmSize } from './tapDetector.js';
import { assignHands, handShape } from './handModel.js';
import { load, save } from './store.js';
import { createKeybedAnchor, keyQuads } from './keybed.js';
import { midiFor, solfegeOf, HAND_NAMES } from './theory.js';

export const HAND_COLORS = { R: '#FFD556', L: '#8CC9F1' };
const BONES = [[0, 1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
const PALM = [0, 1, 5, 9, 13, 17];
const TIPS = [4, 8, 12, 16, 20];

/** 電腦鍵盤：左右手就定位的自然位置。 */
export const KEYMAP = { KeyA: ['L', 5], KeyS: ['L', 4], KeyD: ['L', 3], KeyF: ['L', 2], KeyV: ['L', 1], KeyN: ['R', 1], KeyJ: ['R', 2], KeyK: ['R', 3], KeyL: ['R', 4], Semicolon: ['R', 5] };
export const KEYCAP = { L5: 'A', L4: 'S', L3: 'D', L2: 'F', L1: 'V', R1: 'N', R2: 'J', R3: 'K', R4: 'L', R5: ';' };

export function createStage({ onTap, onHands }) {
  const canvas = h('canvas', { class: 'cam', 'aria-label': '鏡頭畫面與桌面上的琴鍵' });
  const camMsg = h('p', { class: 'cam-msg', 'aria-live': 'polite', hidden: true });
  const keysToggle = h('button', { type: 'button', class: 'keys-toggle', onclick: () => { state.desk = !state.desk; save({ hideDesk: !state.desk }); labelToggle(); draw(); } });
  const labelToggle = () => { keysToggle.textContent = state.desk ? '隱藏桌上的琴鍵' : '在桌上畫琴鍵'; };
  const camBox = h('div', { class: 'cam-box', hidden: true }, canvas, camMsg, keysToggle);
  const keys = h('div', { class: 'keys' });
  const el = h('div', { class: 'stage' }, camBox, keys);
  const ctx = canvas.getContext('2d');
  const layer = document.createElement('canvas');
  const lctx = layer.getContext('2d');

  const state = { position: 'C', hands: 'R', targets: [], hints: 'full', reveal: true, source: 'keys', desk: !load().hideDesk };
  labelToggle();
  const detector = createTapDetector();
  const anchors = { R: createKeybedAnchor(), L: createKeybedAnchor() };
  const flash = {}; // `${hand}${finger}` → { t, ok }
  let view = null;
  let viewVotes = 0;
  let last = null;
  let midiOff = null;
  let dead = false;
  let slow = false;

  const shown = () => (state.hands === 'both' ? ['L', 'R'] : [state.hands]);
  const emit = (hand, finger, t, source, extra = {}) => onTap?.({ hand, finger, t, source, strength: 0.75, ...extra });

  // ── 鏡頭 ──
  const camera = createCamera((f) => {
    const px = f.hands.map((lm) => lm.map((p) => ({ x: p.x * f.width, y: p.y * f.height })));
    const free = assignHands(px, null);
    // 視角要連續幾幀一致才切換，避免手抬起來時左右手對調
    if (px.length) {
      if (free.view === view) viewVotes = 0;
      else if (view === null || ++viewVotes > 12) { view = free.view; viewVotes = 0; }
    }
    const a = assignHands(px, view);
    const hands = {};
    const worlds = {};
    for (const s of ['R', 'L']) {
      if (!a.hands[s]) continue;
      hands[s] = a.hands[s];
      worlds[s] = f.worlds[a.index[s]];
    }
    const taps = detector.update(hands, f.t);
    const beds = {};
    for (const s of shown()) beds[s] = anchors[s].update(hands[s], f.t);
    last = { ...f, hands, beds };
    onHands?.({ hands, worlds, width: f.width, height: f.height, view, t: f.t, sizes: Object.fromEntries(Object.entries(hands).map(([k, v]) => [k, palmSize(v)])), shape: Object.fromEntries(Object.entries(worlds).map(([k, v]) => [k, handShape(v)])) });
    for (const tap of taps) if (shown().includes(tap.hand)) emit(tap.hand, tap.finger, tap.t, 'camera', { strength: tap.strength, drop: tap.drop });
    if (f.slow !== slow) { slow = f.slow; api.say(slow ? '這台裝置處理得比較慢。手指抬久一點再放下，會比較準。' : ''); }
    draw();
  });

  // 有些手機瀏覽器只替放在頁面裡的 video 送出畫面，所以放進來但不顯示
  camera.video.className = 'cam-src';
  camera.video.setAttribute('aria-hidden', 'true');
  camBox.append(camera.video);

  const path = (c, poly, X) => { c.beginPath(); poly.forEach((p, i) => (i ? c.lineTo(X(p.x), p.y) : c.moveTo(X(p.x), p.y))); c.closePath(); };

  function draw() {
    if (!last || dead) return;
    const { width: W, height: H, video, hands, beds } = last;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = layer.width = W; canvas.height = layer.height = H; canvas.style.aspectRatio = `${W} / ${H}`; }
    const mirror = view !== 'user';
    const X = (x) => (mirror ? W - x : x);
    const paint = (c) => { c.save(); if (mirror) { c.translate(W, 0); c.scale(-1, 1); } c.drawImage(video, 0, 0, W, H); c.restore(); };
    paint(ctx);
    const now = performance.now();

    // 1. 琴鍵畫在桌面上
    for (const s of shown()) {
      if (!state.desk || !beds[s] || !hands[s]) continue;
      const { white, black } = keyQuads(beds[s], s, state.position, view);
      for (const k of white) {
        const id = `${s}${k.finger}`;
        const f = flash[id];
        const hot = f && now - f.t < 320;
        const want = state.reveal && state.targets.some((t) => t.hand === s && t.finger === k.finger);
        path(ctx, k.poly, X);
        ctx.fillStyle = hot ? (f.ok === false ? 'rgba(255,139,118,.92)' : 'rgba(143,214,190,.95)') : want ? 'rgba(255,213,86,.92)' : 'rgba(255,255,255,.72)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(35,39,43,.55)';
        ctx.stroke();
      }
      for (const k of black) { path(ctx, k.poly, X); ctx.fillStyle = 'rgba(35,39,43,.8)'; ctx.fill(); }
    }
    // 2. 把手從原畫面剪下來，蓋回琴鍵上面，看起來琴鍵才真的在手的下面
    if (state.desk && Object.keys(hands).length) {
      lctx.globalCompositeOperation = 'source-over';
      lctx.clearRect(0, 0, W, H);
      lctx.lineJoin = lctx.lineCap = 'round';
      for (const lm of Object.values(hands)) {
        const S = palmSize(lm);
        path(lctx, PALM.map((i) => lm[i]), X);
        lctx.lineWidth = S * 0.22;
        lctx.fill();
        lctx.stroke();
        for (const b of BONES) {
          lctx.beginPath();
          b.forEach((i, k) => (k ? lctx.lineTo(X(lm[i].x), lm[i].y) : lctx.moveTo(X(lm[i].x), lm[i].y)));
          lctx.lineWidth = S * 0.19;
          lctx.stroke();
        }
      }
      lctx.globalCompositeOperation = 'source-in';
      paint(lctx);
      ctx.drawImage(layer, 0, 0);
    }
    // 3. 指號與音名
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const s of shown()) {
      const lm = hands[s];
      if (!lm) continue;
      const r = Math.max(10, palmSize(lm) * 0.13);
      TIPS.forEach((i, k) => {
        const want = state.reveal && state.targets.some((t) => t.hand === s && t.finger === k + 1);
        ctx.beginPath();
        ctx.arc(X(lm[i].x), lm[i].y, want ? r * 1.35 : r, 0, 7);
        const hit = flash[`${s}${k + 1}`];
        ctx.fillStyle = hit && now - hit.t < 320 ? (hit.ok === false ? '#FF8B76' : '#8FD6BE') : want ? '#23272B' : HAND_COLORS[s];
        ctx.fill();
        ctx.fillStyle = want ? '#FFD556' : '#23272B';
        ctx.font = `700 ${want ? r * 1.7 : r * 1.3}px system-ui, sans-serif`;
        ctx.fillText(String(k + 1), X(lm[i].x), lm[i].y + 1);
      });
    }
  }

  // ── 觸控琴鍵 ──
  const keyEls = new Map();
  function renderKeys() {
    keyEls.clear();
    mount(keys, shown().map((hand) => h('div', { class: `kb kb-${hand}`, role: 'group', 'aria-label': `${HAND_NAMES[hand]}琴鍵` },
      (hand === 'R' ? [1, 2, 3, 4, 5] : [5, 4, 3, 2, 1]).map((f) => {
        const midi = midiFor(hand, f, state.position);
        const b = h('button', { type: 'button', class: 'key', 'aria-label': `${HAND_NAMES[hand]} ${f} 指 ${solfegeOf(midi)}`, onpointerdown: (e) => { e.preventDefault(); emit(hand, f, e.timeStamp || performance.now(), 'touch'); }, onclick: (e) => { if (e.detail === 0) emit(hand, f, performance.now(), 'touch'); } },
          h('span', { class: 'key-name' }, state.hints === 'full' ? solfegeOf(midi) : ''),
          h('span', { class: 'key-finger' }, String(f)),
          h('kbd', {}, KEYCAP[`${hand}${f}`]));
        keyEls.set(`${hand}${f}`, b);
        return b;
      }))));
    paintTargets();
  }
  function paintTargets() {
    for (const [id, b] of keyEls) b.classList.toggle('want', state.reveal && state.targets.some((t) => `${t.hand}${t.finger}` === id));
  }

  function onKey(e) {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const m = KEYMAP[e.code];
    if (!m || !shown().includes(m[0])) return;
    e.preventDefault();
    emit(m[0], m[1], e.timeStamp || performance.now(), 'keyboard');
  }
  window.addEventListener('keydown', onKey);

  renderKeys();

  const api = {
    el,
    camera,
    detector,
    get source() { return state.source; },
    configure(next) { Object.assign(state, next); if (next.position || next.hands) { anchors.R.reset(); anchors.L.reset(); } renderKeys(); },
    setTargets(targets, reveal = true) {
      state.targets = targets;
      state.reveal = reveal;
      const ex = {};
      for (const t of targets) ex[t.hand] = t.finger;
      detector.setExpected(ex);
      paintTargets();
    },
    flash(hand, finger, ok) {
      const id = `${hand}${finger}`;
      flash[id] = { t: performance.now(), ok };
      const b = keyEls.get(id);
      if (!b) return;
      const cls = ok === false ? 'bad' : 'good';
      b.classList.remove('good', 'bad');
      void b.offsetWidth; // 重新觸發動畫
      b.classList.add(cls);
      setTimeout(() => b.classList.remove(cls), 260);
    },
    say(msg) { camMsg.textContent = msg || ''; camMsg.hidden = !msg; },
    async useCamera() {
      await camera.start();
      if (dead) { camera.stop(); return; }
      state.source = 'camera';
      camBox.hidden = false;
      keys.hidden = true;
      detector.reset();
    },
    useKeys() {
      camera.stop();
      state.source = 'keys';
      camBox.hidden = true;
      keys.hidden = false;
    },
    /** 真的電子琴：用 MIDI 接上，琴鍵對應到目前位置的五個音。 */
    async useMidi() {
      if (!navigator.requestMIDIAccess) throw new Error('這個瀏覽器不支援 MIDI。請用電腦版 Chrome 或 Edge。');
      let access;
      try { access = await navigator.requestMIDIAccess(); } catch { throw new Error('沒有拿到 MIDI 權限。'); }
      const inputs = [...access.inputs.values()];
      if (!inputs.length) throw new Error('沒有找到電子琴。請先用 USB 接上並打開電源。');
      midiOff?.();
      const on = (e) => {
        const [st, note, vel] = e.data;
        if ((st & 0xf0) !== 0x90 || !vel) return;
        for (const s of shown()) for (let f = 1; f <= 5; f++) if (midiFor(s, f, state.position) === note) { emit(s, f, e.timeStamp, 'midi', { strength: vel / 127 }); return; }
      };
      inputs.forEach((i) => i.addEventListener('midimessage', on));
      inputs.forEach((i) => i.open?.());
      midiOff = () => inputs.forEach((i) => i.removeEventListener('midimessage', on));
      api.useKeys();
      state.source = 'midi';
      return inputs[0].name;
    },
    destroy() { dead = true; camera.stop(); midiOff?.(); window.removeEventListener('keydown', onKey); },
  };
  return api;
}
