/**
 * heroStage.js — 首頁的黏土舞台。載入前（或裝置不支援 WebGL）顯示同角度的圖片，按鈕照樣能點。
 * 一秒 12 格；捲出畫面、切到別的分頁就停。
 */
import { THREE, createDiorama, createRenderer, CAMERA, FRAME_MS } from './clay.js';
import { COLOR, FINGER_COLORS } from '../design/tokens.js';

export function createHeroStage(box) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const renderer = createRenderer(canvas);
  const { scene, keys, creatures } = createDiorama();
  const cam = new THREE.PerspectiveCamera(CAMERA.fov, 7 / 5, 0.1, 60);
  cam.position.set(...CAMERA.pos);
  cam.lookAt(...CAMERA.look);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const st = creatures.map(() => ({ sing: 0, press: 0, drop: 0 }));
  const cream = new THREE.Color(COLOR.cream);
  const tints = FINGER_COLORS.map((c) => new THREE.Color(c || COLOR.cream).lerp(cream, 0.25));
  let want = 0;
  let frame = 0;
  let visible = true;
  let last = 0;

  const size = () => {
    const w = box.clientWidth;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(w, (w * 5) / 7, false);
    render();
  };
  function render() {
    creatures.forEach((c, k) => {
      const s = st[k];
      const on = want === k + 1;
      const beat = Math.floor(frame / 4) % 2;
      const sway = calm ? 0 : on ? (beat ? 0.09 : -0.09) : Math.sin(frame * 0.16 + k * 1.3) * 0.02;
      c.pose({ sing: s.sing, press: s.press + (on && !calm && beat ? 0.12 : 0), lean: sway, look: want ? (want - k - 1) * 0.1 : 0, frame: calm ? 0 : Math.floor(frame / 3) + k, blink: !calm && (frame + k * 17) % 53 < 2 });
      const down = s.press > 0.05 ? -0.15 : 0;
      keys[k].position.y = down;
      c.root.position.y = 0.22 + down;
      keys[k].userData.top.color.copy(on ? tints[k + 1] : cream);
    });
    renderer.render(scene, cam);
  }
  function tick(t) {
    requestAnimationFrame(tick);
    if (!visible || document.hidden || t - last < FRAME_MS) return;
    last = t;
    const busy = st.some((s) => s.sing > 0 || s.press > 0);
    if (calm && !busy) return;
    frame++;
    for (const s of st) { if (s.hold > 0) s.hold--; else { s.sing = s.sing > 0.3 ? s.sing - 0.3 : 0; s.press = s.press > 0.25 ? s.press - 0.25 : 0; } }
    render();
  }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(box);
  new ResizeObserver(size).observe(box);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); visible = false; box.classList.remove('live'); canvas.remove(); });
  size();
  box.prepend(canvas);
  box.classList.add('live');
  requestAnimationFrame(tick);
  return {
    want(f) { want = f; if (calm) render(); },
    sing(f) { Object.assign(st[f - 1], { sing: 1, press: 0.75, hold: 2 }); last = 0; if (calm) render(); },
  };
}
