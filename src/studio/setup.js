/**
 * setup.js — 第一次開鏡頭：擺位 → 認出手 → 五根手指各敲一下。
 * 敲的那五下同時就是校正（記下每根手指實際抬多高），也是使用者聽到的第一段旋律。
 */
import { L } from '../i18n/index.js';
import { h, mount } from './dom.js';
import { fingerName, handName, midiFor, noteName } from './theory.js';
import { load, save } from './store.js';

export const placementArt = () => h('ul', { class: 'place' }, L.setup.place.map(([k, v]) => h('li', {}, h('b', {}, k), v)));

/** 開鏡頭並完成某隻手的校正。回傳 Promise<boolean>,false = 使用者改用觸控 / 鍵盤。 */
export function runSetup({ root, stage, piano, hands, onDone, onKeys, bindTap, bindHands }) {
  const T = L.setup;
  const want = hands === 'both' ? ['R', 'L'] : [hands];
  const bar = h('div', { class: 'setup-bar', 'aria-live': 'polite' });
  let closed = false;
  const later = (label, fn) => h('button', { type: 'button', class: 'text-btn', onclick: fn }, label);
  const useKeys = () => { close(); stage.useKeys(); onKeys(); };
  const close = () => { closed = true; bindTap(null); bindHands(null); bar.remove(); };

  function ask(error) {
    mount(root, h('div', { class: 'panel' },
      h('h2', {}, T.title),
      placementArt(),
      error && h('p', { class: 'warn', role: 'alert' }, error),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'cta', onclick: open }, error ? T.retry : T.open),
        h('button', { type: 'button', class: 'btn', onclick: useKeys }, T.keys)),
      h('p', { class: 'note' }, T.privacy)));
  }

  async function open() {
    piano.unlock();
    mount(root, h('div', { class: 'panel' }, h('h2', {}, T.prep), h('p', {}, T.loading)));
    try { await stage.useCamera(); } catch (e) { if (!closed) ask(e.message); return; }
    if (closed) return;
    mount(root, stage.el);
    stage.el.after(bar);
    place(0);
  }

  function place(k) {
    const hand = want[k];
    stage.configure({ hands: hand, strict: want.length > 1 });
    stage.setTargets([]);
    let okSince = 0;
    let msg = '';
    const switchBtn = later(T.nextCam, () => stage.camera.next().catch(() => {}));
    const label = h('strong', {});
    mount(bar, h('div', {}, label), h('div', { class: 'row' }, switchBtn, later(T.toKeys, useKeys)));
    const say = (t) => { if (t !== msg) { msg = t; label.textContent = t; } };
    say(T.show(handName(hand)));
    bindHands((f) => {
      const lm = f.hands[hand];
      const other = f.hands[hand === 'R' ? 'L' : 'R'];
      if (!lm) { okSince = 0; say(other ? T.otherHand(handName(hand === 'R' ? 'L' : 'R'), handName(hand)) : T.noHand(handName(hand))); return; }
      const inside = [4, 8, 12, 16, 20].every((i) => lm[i].x > 6 && lm[i].x < f.width - 6 && lm[i].y > 6 && lm[i].y < f.height - 6);
      if (!inside) { okSince = 0; say(T.outside); return; }
      if (f.sizes[hand] < f.width * 0.075) { okSince = 0; say(T.far); return; }
      if (!okSince) okSince = f.t;
      say(T.hold);
      if (f.t - okSince > 900) { bindHands(null); taps(k); }
    });
  }

  function taps(k) {
    const hand = want[k];
    const amps = [null, null, null, null, null];
    let f = 1;
    let misses = 0;
    let skipTimer = 0;
    const label = h('strong', {});
    const sub = h('span', { class: 'note' });
    const dots = h('div', { class: 'dots' });
    const skip = later(T.skip, () => next(null));
    mount(bar, h('div', {}, label, sub), dots, h('div', { class: 'row' }, skip, later(T.toKeys, useKeys)));
    stage.detector.setThresholds(hand, [0.2, 0.2, 0.2, 0.2, 0.2]); // 校正時放寬，量得到小幅度

    const show = () => {
      label.textContent = T.tap(f, fingerName(f));
      sub.textContent = f === 4 ? T.ring : T.lift;
      stage.setTargets([{ hand, finger: f }]);
      mount(dots, [1, 2, 3, 4, 5].map((i) => h('i', { class: i < f ? 'on' : i === f ? 'now' : '' }, String(i))));
      skip.hidden = true;
      clearTimeout(skipTimer);
      skipTimer = setTimeout(() => { skip.hidden = false; }, 7000);
      misses = 0;
    };
    const next = (amp) => {
      amps[f - 1] = amp;
      f++;
      if (f <= 5) { show(); return; }
      clearTimeout(skipTimer);
      const s = load();
      save({ calib: { ...(s.calib || {}), [hand]: amps }, input: 'camera' });
      stage.detector.setThresholds(hand, amps);
      if (k + 1 < want.length) place(k + 1);
      else { close(); onDone(); }
    };
    bindTap((tap) => {
      if (tap.hand !== hand) return;
      if (tap.finger === f) {
        piano.play(midiFor(hand, f), { gain: 0.85 });
        stage.flash(hand, f, true);
        next(tap.drop ?? null);
      } else {
        stage.flash(hand, tap.finger, false);
        misses++;
        sub.textContent = misses > 2 ? T.relax : T.saw(fingerName(tap.finger), noteName(midiFor(hand, tap.finger)));
        if (misses > 3) skip.hidden = false;
      }
    });
    show();
  }

  if (stage.camera.running) { mount(root, stage.el); stage.el.after(bar); place(0); } else ask();
  return { close };
}
