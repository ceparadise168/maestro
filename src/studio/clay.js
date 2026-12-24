/**
 * clay.js — 黏土小怪與迷你舞台（three.js）。
 *
 * 五隻小怪就是五根手指，造型跟著手指的個性走：
 *   1 大拇指矮胖、2 食指尖尖的愛指人、3 中指最高、4 無名指睡不飽、5 小指最小。
 * 動作一律「一拍二」（約每秒 12 格），看起來像一格一格拍出來的定格動畫，也省電。
 */
import * as THREE from 'three';
import { COLOR, FINGER_COLORS } from '../design/tokens.js';

export const FRAME_MS = 83;
/** 首頁舞台的機位。按鈕的位置（screens.css）與備用圖片都依這個角度，改了要一起改。 */
export const CAMERA = { fov: 30, pos: [0, 3.9, 10.4], look: [0, 0.62, -0.1] };

// ── 平滑的位移雜訊：讓表面像手捏的，不是電腦畫的 ──
const wave = (x, y, z, s) => Math.sin(x * 3.1 + s) * Math.sin(y * 2.7 + s * 1.7) * Math.sin(z * 3.3 + s * 0.6) + 0.5 * Math.sin(x * 6.3 + y * 5.1 + s * 2.1) * Math.sin(z * 5.7 - y * 3.9 + s);
function knead(geo, amount, seed) {
  const p = geo.attributes.position;
  geo.computeVertexNormals();
  const n = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i); const y = p.getY(i); const z = p.getZ(i);
    const d = wave(x, y, z, seed) * amount;
    p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
  }
  geo.computeVertexNormals();
  return geo;
}

/** 指紋與揉痕的凹凸圖。 */
let bump = null;
function thumbprint() {
  if (bump) return bump;
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 512, 512);
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) { // 揉痕
    const v = r() > 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},.045)`;
    g.beginPath();
    g.ellipse(r() * 512, r() * 512, 10 + r() * 46, 6 + r() * 20, r() * 3, 0, 7);
    g.fill();
  }
  for (let k = 0; k < 9; k++) { // 指紋
    const x = r() * 512; const y = r() * 512; const a = r() * 3;
    g.lineWidth = 1.6;
    for (let q = 3; q < 40; q += 4.2) {
      g.strokeStyle = `rgba(20,20,20,${0.2 * (1 - q / 44)})`;
      g.beginPath();
      g.ellipse(x, y, q, q * 1.35, a, 0.3, 5.6);
      g.stroke();
    }
  }
  bump = new THREE.CanvasTexture(c);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  return bump;
}

export function clayMaterial(color, { rep = 1.5, scale = 5, rough = 0.62 } = {}) {
  const t = thumbprint().clone();
  t.repeat.set(rep, rep);
  t.needsUpdate = true;
  return new THREE.MeshPhysicalMaterial({ color, roughness: rough, bumpMap: t, bumpScale: scale, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#fff'), 0.5), clearcoat: 0.12, clearcoatRoughness: 0.6 });
}

/** 圓角方塊：每一面都有夠多的點，才捏得出起伏；貼圖依實際尺寸鋪，不會拉長。 */
function slab(w, h, d, r, amt = 0.012, seed = 0) {
  const seg = (v) => Math.max(6, Math.ceil(v * 7));
  const g = new THREE.BoxGeometry(w, h, d, seg(w), seg(h), seg(d));
  const p = g.attributes.position; const n = g.attributes.normal; const uv = g.attributes.uv;
  const q = new THREE.Vector3(); const c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    q.fromBufferAttribute(p, i);
    const ax = Math.abs(n.getX(i)); const ay = Math.abs(n.getY(i));
    uv.setXY(i, uv.getX(i) * (ax > 0.5 ? d : w) * 0.42, uv.getY(i) * (ay > 0.5 ? d : h) * 0.42);
    c.set(THREE.MathUtils.clamp(q.x, -w / 2 + r, w / 2 - r), THREE.MathUtils.clamp(q.y, -h / 2 + r, h / 2 - r), THREE.MathUtils.clamp(q.z, -d / 2 + r, d / 2 - r));
    const nrm = q.clone().sub(c).normalize();
    n.setXYZ(i, nrm.x, nrm.y, nrm.z);
    const k = r + wave(c.x * 1.1, c.y, c.z * 1.1, seed) * amt;
    p.setXYZ(i, c.x + nrm.x * k, c.y + nrm.y * k, c.z + nrm.z * k);
  }
  return g;
}

const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
};

// 身體輪廓：t 由 0（底）到 1（頂）→ 半徑
const SHAPES = [
  null,
  { h: 1.0, r: 0.6, f: (t) => Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.84)), 0.55), eye: 0.62, ex: 0.21, er: 0.15 },
  { h: 1.42, r: 0.5, f: (t) => Math.pow(Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8)), 0.6) * (1 - 0.5 * t * t), eye: 0.52, ex: 0.16, er: 0.135 },
  { h: 1.86, r: 0.44, f: (t) => (t < 0.8 ? 0.94 + 0.06 * Math.sin(t * 9) : Math.sqrt(Math.max(0, 1 - ((t - 0.8) / 0.2) ** 2)) * 0.98), eye: 0.72, ex: 0.16, er: 0.15 },
  { h: 1.38, r: 0.53, f: (t) => Math.pow(Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8)), 0.55) * (1 - 0.24 * t), eye: 0.6, ex: 0.18, er: 0.15 },
  { h: 0.86, r: 0.41, f: (t) => Math.pow(Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.82)), 0.5), eye: 0.58, ex: 0.14, er: 0.125 },
];

/** 捏一隻小怪。i = 指號 1–5。 */
export function createCreature(i) {
  const s = SHAPES[i];
  const color = FINGER_COLORS[i];
  const skin = clayMaterial(color);
  const root = new THREE.Group();
  const squash = new THREE.Group(); // 壓扁都作用在這一層，腳底不離地
  root.add(squash);

  const pts = [new THREE.Vector2(0.001, 0)];
  for (let k = 0; k <= 40; k++) { const t = k / 40; pts.push(new THREE.Vector2(Math.max(0.001, s.r * s.f(t)), t * s.h)); }
  // 三份略有不同的捏痕輪流換，就是定格動畫「會呼吸」的感覺
  const bodies = [0, 1, 2].map((k) => {
    const g = new THREE.LatheGeometry(pts, 56, Math.PI); // 接縫轉到背面
    return knead(g, 0.026, i * 3 + k * 0.5);
  });
  const body = mesh(bodies[0], skin);
  squash.add(body);

  const at = (t) => s.r * s.f(t);
  const white = clayMaterial(COLOR.cream, { scale: 0.8, rough: 0.4 });
  const black = clayMaterial(COLOR.plum, { scale: 0.6, rough: 0.28 });
  const face = new THREE.Group();
  const zf = at(s.eye);
  const lids = [];
  for (const side of [-1, 1]) {
    const e = new THREE.Group();
    e.position.set(side * s.ex, s.eye * s.h, Math.sqrt(Math.max(0.01, zf * zf - s.ex * s.ex)) - s.er * 0.22);
    e.add(mesh(knead(new THREE.SphereGeometry(s.er, 24, 18), 0.004, i + side), white));
    e.add(mesh(new THREE.SphereGeometry(s.er * 0.56, 18, 14), black, -side * s.er * 0.12, i === 4 ? -s.er * 0.2 : 0, s.er * 0.62));
    const glint = mesh(new THREE.SphereGeometry(s.er * 0.17, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff' }), -side * s.er * 0.12 + s.er * 0.16, s.er * 0.2, s.er * 1.1);
    glint.castShadow = false;
    e.add(glint);
    const lid = mesh(new THREE.SphereGeometry(s.er * 1.12, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), clayMaterial(new THREE.Color(color).multiplyScalar(0.86), { scale: 1 }));
    lid.rotation.x = 0.25;
    lid.userData.rest = i === 4 ? 0.25 : -0.95; // 無名指的眼皮永遠垂著
    lid.rotation.x = lid.userData.rest;
    lid.visible = i === 4;
    lids.push(lid);
    e.add(lid);
    face.add(e);
  }
  // 嘴巴：閉著是一小撇，唱歌時張成圓的
  const my = s.eye * s.h - s.er * 1.75;
  const mt = my / s.h;
  const mouth = new THREE.Group();
  mouth.position.set(0, my, at(mt) - 0.035);
  mouth.add(mesh(new THREE.SphereGeometry(0.13, 24, 18), clayMaterial('#3a0f2b', { scale: 0.5, rough: 0.7 })));
  const tongue = mesh(new THREE.SphereGeometry(0.075, 16, 12), clayMaterial('#ff7f9f', { scale: 0.5 }), 0, -0.05, 0.075);
  mouth.add(tongue);
  face.add(mouth);
  const smile = mesh(new THREE.TorusGeometry(i === 4 ? 0.07 : 0.1, 0.021, 8, 20, Math.PI * 0.8), clayMaterial('#3a0f2b', { scale: 0.5 }), 0, my + 0.05, at(mt) + 0.004);
  smile.rotation.z = Math.PI * 1.1;
  face.add(smile);
  squash.add(face);

  if (i === 1) for (const sd of [-1, 1]) { const b = mesh(new THREE.SphereGeometry(0.085, 16, 12), clayMaterial('#ffa39a'), sd * 0.36, s.eye * s.h - 0.19, at(0.43) - 0.13); b.scale.set(1, 0.7, 0.5); squash.add(b); }
  if (i === 2) { const c = mesh(knead(new THREE.SphereGeometry(0.1, 18, 14), 0.01, 3), clayMaterial(COLOR.cream), 0, s.h * 0.985, 0); squash.add(c); }
  if (i === 3) for (let k = -1; k <= 1; k++) { const hair = mesh(new THREE.CapsuleGeometry(0.045, 0.17, 6, 12), clayMaterial(COLOR.f1), k * 0.1, s.h + 0.05, 0); hair.rotation.z = -k * 0.45; squash.add(hair); }
  if (i === 4) { // 睡帽
    const cap = mesh(knead(new THREE.ConeGeometry(0.33, 0.55, 28, 6, false, Math.PI), 0.02, 5), clayMaterial(COLOR.grape), 0.05, s.h + 0.1, -0.03); cap.rotation.z = -0.28; squash.add(cap);
    squash.add(mesh(new THREE.SphereGeometry(0.085, 16, 12), clayMaterial(COLOR.cream), 0.2, s.h + 0.36, -0.03));
    const brim = mesh(new THREE.TorusGeometry(0.29, 0.065, 12, 32), clayMaterial(COLOR.cream), -0.01, s.h - 0.13, -0.02); brim.rotation.set(Math.PI / 2, -0.24, 0); squash.add(brim);
  }
  if (i === 5) { const st = mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.26, 10), clayMaterial(COLOR.plum), 0.02, s.h + 0.09, 0); st.rotation.z = -0.15; squash.add(st); squash.add(mesh(knead(new THREE.SphereGeometry(0.1, 18, 14), 0.01, 2), clayMaterial(COLOR.f3), 0.05, s.h + 0.26, 0)); }
  // 小腳
  for (const sd of [-1, 1]) { const f = mesh(knead(new THREE.SphereGeometry(0.13, 18, 12), 0.01, sd + i), skin, sd * s.r * 0.45, 0.05, s.r * 0.55); f.scale.set(1, 0.6, 1.25); root.add(f); }

  const setMouth = (open) => { mouth.visible = open > 0.12; smile.visible = !mouth.visible; mouth.scale.set(0.75 + open * 0.35, 0.16 + open * 1.0, 0.55); tongue.visible = open > 0.3; };
  setMouth(0);
  return {
    root,
    height: s.h,
    /** sing 0–1：張嘴；press 0–1：被按扁；lean：左右歪；frame：第幾格。 */
    pose({ sing = 0, press = 0, lean = 0, frame = 0, look = 0, blink = false } = {}) {
      body.geometry = bodies[((frame % 3) + 3) % 3];
      squash.scale.set(1 + press * 0.24, 1 - press * 0.36, 1 + press * 0.24);
      squash.rotation.z = lean;
      squash.rotation.y = look;
      setMouth(sing);
      lids.forEach((l) => { l.visible = i === 4 || (blink && !sing); l.rotation.x = blink && !sing ? 1.2 : l.userData.rest - sing * 0.9; });
    },
  };
}

export function addLights(scene, { shadow = 2048 } = {}) {
  scene.add(new THREE.HemisphereLight('#ffffff', '#e2b4d8', 2.5));
  const key = new THREE.DirectionalLight('#fff6e8', 3.0);
  key.position.set(-3.8, 6.6, 3.4);
  key.castShadow = true;
  key.shadow.mapSize.set(shadow, shadow);
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 5, bottom: -5, near: 1, far: 18 });
  key.shadow.radius = 5;
  key.shadow.bias = -0.0025;
  key.shadow.normalBias = 0.06;
  scene.add(key);
  const rim = new THREE.DirectionalLight('#ffb7d8', 1.1);
  rim.position.set(4, 3, -4);
  scene.add(rim);
}

export function createRenderer(canvas, opts = {}) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power', ...opts });
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  r.toneMapping = THREE.NeutralToneMapping;
  r.toneMappingExposure = 1.16;
  return r;
}

export const KEY_X = (f) => (f - 3) * 1.24;

function digit(n) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = COLOR.plum;
  g.font = '900 104px "Chiron GoRound TC", "Arial Rounded MT Bold", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(n), 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.9 });
}

/** 迷你舞台：黏土桌子、五個琴鍵、五隻小怪，後面有一台看著牠們的筆電。 */
export function createDiorama() {
  const scene = new THREE.Scene();
  addLights(scene);
  const box = (w, h, d, r, color, x, y, z, amt = 0.012) => mesh(slab(w, h, d, r, amt, x + z), clayMaterial(color, { rep: 1, scale: 4 }), x, y, z);

  // 地板只接影子，顏色就是網頁的底色：整個首屏像一張無縫背景紙上的攝影棚
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.ShadowMaterial({ color: COLOR.plum, opacity: 0.3 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.52;
  floor.receiveShadow = true;
  scene.add(floor);
  const bed = box(6.75, 0.36, 3.0, 0.16, COLOR.grape, 0, -0.34, 0.25);
  scene.add(bed);

  const keys = [];
  for (let f = 1; f <= 5; f++) {
    const k = new THREE.Group();
    const top = box(1.16, 0.44, 2.72, 0.13, COLOR.cream, 0, 0, 0, 0.012);
    k.add(top);
    k.userData.top = top.material;
    const d = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), digit(f));
    d.rotation.x = -Math.PI / 2;
    d.position.set(0, 0.235, 1.03);
    k.add(d);
    k.position.set(KEY_X(f), 0, 0.3);
    scene.add(k);
    keys.push(k);
  }
  for (const x of [1.5, 2.5, 4.5]) scene.add(box(0.56, 0.5, 1.15, 0.13, COLOR.plum, KEY_X(x), 0.32, -0.5));

  // 筆電：鏡頭是牠的眼睛
  const lap = new THREE.Group();
  const lid = box(2.5, 1.62, 0.16, 0.08, COLOR.cyan, 0, 0.86, 0);
  lap.add(lid);
  const scr = box(2.18, 1.24, 0.06, 0.05, COLOR.cream, 0, 0.82, 0.08, 0.004);
  lap.add(scr);
  lap.add(mesh(new THREE.SphereGeometry(0.075, 18, 14), clayMaterial(COLOR.plum, { rough: 0.25 }), 0, 1.55, 0.11));
  for (let f = 1; f <= 5; f++) { const h = [0, 0.3, 0.62, 0.8, 0.66, 0.36][f]; lap.add(box(0.24, h, 0.06, 0.03, FINGER_COLORS[f], (f - 3) * 0.36, 0.32 + h / 2, 0.13, 0.004)); }
  lap.position.set(2.0, -0.46, -1.82);
  lap.rotation.set(-0.16, -0.22, 0);
  scene.add(lap);
  // 筆筒
  const cup = new THREE.Group();
  cup.add(mesh(knead(new THREE.CylinderGeometry(0.42, 0.36, 0.86, 36, 8), 0.02, 4), clayMaterial(COLOR.f3), 0, 0.42, 0));
  [[COLOR.f1, -0.14, 0.2], [COLOR.f4, 0.12, -0.16], [COLOR.cream, 0.02, 0.02]].forEach(([c, x, tilt], k) => { const p = mesh(new THREE.CapsuleGeometry(0.07, 0.95, 6, 14), clayMaterial(c), x, 1.02 + k * 0.07, 0.05 * k); p.rotation.z = tilt; cup.add(p); });
  cup.position.set(-2.75, -0.47, -1.55);
  scene.add(cup);

  const creatures = [];
  for (let f = 1; f <= 5; f++) {
    const c = createCreature(f);
    c.root.position.set(KEY_X(f), 0.22, 0.42);
    scene.add(c.root);
    creatures.push(c);
  }
  return { scene, keys, creatures };
}
export { THREE, FINGER_COLORS };
