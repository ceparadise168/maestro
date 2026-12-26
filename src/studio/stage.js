/**
 * stage.js — 練習舞台：鏡頭畫面、套在指尖上的小怪，以及一排平面琴鍵（鏡頭模式時縮成一條，對照哪根手指是哪個音）。
 * 對外只送出一種事件：哪隻手、哪根手指、什麼時候。
 */
import { L } from '../i18n/index.js';
import { h, mount, creature } from './dom.js';
import { COLOR, FINGER_COLORS } from '../design/tokens.js';
import { createCamera } from './camera.js';
import { createTapDetector, palmSize } from './tapDetector.js';
import { assignHands, handShape } from './handModel.js';
import { midiFor, noteName, handName } from './theory.js';

const TIPS = [4, 8, 12, 16, 20];

/** 電腦鍵盤：左右手就定位的自然位置。 */
export const KEYMAP = { KeyA: ['L', 5], KeyS: ['L', 4], KeyD: ['L', 3], KeyF: ['L', 2], KeyV: ['L', 1], KeyN: ['R', 1], KeyJ: ['R', 2], KeyK: ['R', 3], KeyL: ['R', 4], Semicolon: ['R', 5] };
export const KEYCAP = { L5: 'A', L4: 'S', L3: 'D', L2: 'F', L1: 'V', R1: 'N', R2: 'J', R3: 'K', R4: 'L', R5: ';' };

export function createStage({ onTap, onHands }) {
  const canvas = h('canvas', { class: 'cam', 'aria-label': L.stage.cam });
  const camMsg = h('p', { class: 'cam-msg', 'aria-live': 'polite', hidden: true });
  const camBox = h('div', { class: 'cam-box', hidden: true }, canvas, camMsg);
  const keys = h('div', { class: 'keys' });
  const el = h('div', { class: 'stage' }, camBox, keys);
  const ctx = canvas.getContext('2d');
  const FONT = getComputedStyle(document.body).fontFamily;

  const state = { position: 'C', hands: 'R', targets: [], hints: 'full', reveal: true, source: 'keys' };
  const detector = createTapDetector();
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // 用事先拍好的圖片，不跑 3D：鏡頭開著的時候，算力要留給手部辨識
  const sprites = [null, 1, 2, 3, 4, 5].map((f) => f && [`/clay/${f}.webp`, `/clay/${f}-sing.webp`].map((src) => Object.assign(new Image(), { src })));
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
    const free = assignHands(px, null, null, f.labels);
    // 視角要連續幾幀一致才切換，避免手抬起來時左右手對調
    if (px.length) {
      if (free.view === view) viewVotes = 0;
      else if (view === null || ++viewVotes > 12) { view = free.view; viewVotes = 0; }
    }
    const a = assignHands(px, view, state.hands !== 'both' && !state.strict ? state.hands : null, f.labels);
    const hands = {};
    const worlds = {};
    for (const s of ['R', 'L']) {
      if (!a.hands[s]) continue;
      hands[s] = a.hands[s];
      worlds[s] = f.worlds[a.index[s]];
    }
    const taps = detector.update(hands, f.t);
    last = { ...f, hands };
    onHands?.({ hands, worlds, width: f.width, height: f.height, view, t: f.t, sizes: Object.fromEntries(Object.entries(hands).map(([k, v]) => [k, palmSize(v)])), shape: Object.fromEntries(Object.entries(worlds).map(([k, v]) => [k, handShape(v)])) });
    for (const tap of taps) if (shown().includes(tap.hand)) emit(tap.hand, tap.finger, tap.t, 'camera', { strength: tap.strength, drop: tap.drop });
    if (f.slow !== slow) { slow = f.slow; api.say(slow ? L.stage.slow : ''); }
    draw();
  });

  // 有些手機瀏覽器只替放在頁面裡的 video 送出畫面，所以放進來但不顯示
  camera.video.className = 'cam-src';
  camera.video.setAttribute('aria-hidden', 'true');
  camBox.append(camera.video);

  function draw() {
    if (!last || dead) return;
    const { width: W, height: H, video, hands } = last;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; canvas.style.aspectRatio = `${W} / ${H}`; }
    const mirror = view !== 'user';
    const X = (x) => (mirror ? W - x : x);
    ctx.save();
    if (mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    ctx.drawImage(video, 0, 0, W, H);
    ctx.restore();
    const now = performance.now();

    // 手指偶：每根指尖套一隻小怪，下面標指號。敲到的那隻張嘴唱
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const s of shown()) {
      const lm = hands[s];
      if (!lm) continue;
      const gap = Math.hypot(lm[8].x - lm[20].x, lm[8].y - lm[20].y) / 3;
      const D = Math.max(palmSize(lm) * 0.3, Math.min(palmSize(lm) * 0.5, gap));
      const r = Math.max(9, D * 0.27);
      TIPS.forEach((i, k) => {
        const f = k + 1;
        const x = X(lm[i].x);
        const y = lm[i].y;
        const want = state.reveal && state.targets.some((t) => t.hand === s && t.finger === f);
        const hit = flash[`${s}${f}`];
        const hot = hit && now - hit.t < 320;
        const img = sprites[f][hot && hit.ok !== false ? 1 : 0];
        const size = D * (want ? 2.7 : 2.1);
        const hop = want && !hot && !calm ? (Math.floor(now / 300) % 2) * D * 0.16 : 0;
        if (img.complete && img.naturalWidth) ctx.drawImage(img, x - size / 2, y - size * 0.95 - hop, size, size);
        ctx.beginPath();
        ctx.arc(x, y + r * 0.8, want ? r * 1.25 : r, 0, 7);
        ctx.fillStyle = hot && hit.ok === false ? COLOR.fix : want ? COLOR.plum : FINGER_COLORS[f];
        ctx.fill();
        ctx.fillStyle = want || (hot && hit.ok === false) ? COLOR.cream : COLOR.plum;
        ctx.font = `900 ${r * (want ? 1.75 : 1.4)}px ${FONT}`;
        ctx.fillText(hot && hit.ok === false ? '✕' : String(f), x, y + r * 0.86);
      });
    }
  }

  // ── 觸控琴鍵 ──
  const keyEls = new Map();
  function renderKeys() {
    keyEls.clear();
    mount(keys, shown().map((hand) => h('div', { class: `kb kb-${hand}`, role: 'group', 'data-hand': handName(hand), 'aria-label': L.stage.keys(handName(hand)) },
      (hand === 'R' ? [1, 2, 3, 4, 5] : [5, 4, 3, 2, 1]).map((f) => {
        const midi = midiFor(hand, f, state.position);
        const b = h('button', { type: 'button', class: 'key', 'data-f': f, 'aria-label': L.stage.key(handName(hand), f, noteName(midi)), onpointerdown: (e) => { e.preventDefault(); emit(hand, f, e.timeStamp || performance.now(), 'touch'); }, onclick: (e) => { if (e.detail === 0) emit(hand, f, performance.now(), 'touch'); } },
          creature(f, { flip: hand === 'L' }), creature(f, { sing: true, flip: hand === 'L' }),
          h('span', { class: 'chip' }, String(f)),
          h('span', { class: 'key-name' }, state.hints === 'full' ? noteName(midi) : ''),
          h('kbd', {}, L.keycap[`${hand}${f}`] || KEYCAP[`${hand}${f}`]));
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
    configure(next) { Object.assign(state, next); renderKeys(); },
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
      midiOff?.(); midiOff = null;
      if (dead) { camera.stop(); return; }
      state.source = 'camera';
      camBox.hidden = false;
      keys.classList.add('strip');
      detector.reset();
    },
    useKeys() {
      midiOff?.(); midiOff = null;
      camera.stop();
      state.source = 'keys';
      camBox.hidden = true;
      keys.classList.remove('strip');
    },
    /** 真的電子琴：用 MIDI 接上，琴鍵對應到目前位置的五個音。 */
    async useMidi() {
      if (!navigator.requestMIDIAccess) throw new Error(L.stage.midiNo);
      let access;
      try { access = await navigator.requestMIDIAccess(); } catch { throw new Error(L.stage.midiDenied); }
      const inputs = [...access.inputs.values()];
      if (!inputs.length) throw new Error(L.stage.midiNone);
      if (dead) return;
      api.useKeys();
      const on = (e) => {
        const [st, note, vel] = e.data;
        if ((st & 0xf0) !== 0x90 || !vel) return;
        for (const s of shown()) for (let f = 1; f <= 5; f++) if (midiFor(s, f, state.position) === note) { emit(s, f, e.timeStamp, 'midi', { strength: vel / 127 }); return; }
      };
      inputs.forEach((i) => i.addEventListener('midimessage', on));
      inputs.forEach((i) => i.open?.());
      midiOff = () => inputs.forEach((i) => i.removeEventListener('midimessage', on));
      state.source = 'midi';
      return inputs[0].name;
    },
    destroy() { dead = true; camera.stop(); midiOff?.(); window.removeEventListener('keydown', onKey); },
  };
  return api;
}
