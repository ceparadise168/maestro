/**
 * setup.js — 第一次開鏡頭：擺位 → 認出手 → 五根手指各敲一下。
 * 敲的那五下同時就是校正（記下每根手指實際抬多高），也是使用者聽到的第一段旋律。
 */
import { h, mount } from './dom.js';
import { FINGER_NAMES, HAND_NAMES, midiFor, solfegeOf } from './theory.js';
import { load, save } from './store.js';

export const placementArt = () => h('ul', { class: 'place' },
  h('li', {}, h('b', {}, '筆電'), '把螢幕往前壓一點，讓鏡頭看到螢幕前面的桌面。手放在電腦前方，不是放在鍵盤上。'),
  h('li', {}, h('b', {}, '手機 / 平板'), '靠在杯子或書上，前鏡頭朝著你，離手大約一個前臂遠。'),
  h('li', {}, h('b', {}, '光線'), '手上要有光，背後不要有大窗戶。'));

/** 開鏡頭並完成某隻手的校正。回傳 Promise<boolean>,false = 使用者改用觸控 / 鍵盤。 */
export function runSetup({ root, stage, piano, hands, onDone, onKeys, bindTap, bindHands }) {
  const want = hands === 'both' ? ['R', 'L'] : [hands];
  const bar = h('div', { class: 'setup-bar', 'aria-live': 'polite' });
  let closed = false;
  const later = (label, fn) => h('button', { type: 'button', class: 'text-btn', onclick: fn }, label);
  const useKeys = () => { close(); stage.useKeys(); onKeys(); };
  const close = () => { closed = true; bindTap(null); bindHands(null); bar.remove(); };

  function ask(error) {
    mount(root, h('div', { class: 'panel setup-card' },
      h('h2', {}, '把鏡頭對著桌面'),
      placementArt(),
      error && h('p', { class: 'warn', role: 'alert' }, error),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'cta', onclick: open }, error ? '再試一次' : '打開鏡頭'),
        h('button', { type: 'button', class: 'btn', onclick: useKeys }, '先用觸控或鍵盤')),
      h('p', { class: 'note' }, '影像只在你的裝置上處理，不會上傳，也不會錄影。')));
  }

  async function open() {
    piano.unlock();
    mount(root, h('div', { class: 'panel setup-card' }, h('h2', {}, '準備中…'), h('p', {}, '第一次要下載手部辨識模型（約 20 MB），之後就快了。')));
    try { await stage.useCamera(); } catch (e) { if (!closed) ask(e.message); return; }
    if (closed) return;
    mount(root, stage.el);
    stage.el.after(bar);
    place(0);
  }

  function place(k) {
    const hand = want[k];
    stage.configure({ hands: hand });
    stage.setTargets([]);
    let okSince = 0;
    let msg = '';
    const switchBtn = later('換另一顆鏡頭', () => stage.camera.next().catch(() => {}));
    const label = h('strong', {});
    mount(bar, h('div', {}, label), h('div', { class: 'row' }, switchBtn, later('改用觸控或鍵盤', useKeys)));
    const say = (t) => { if (t !== msg) { msg = t; label.textContent = t; } };
    say(`把${HAND_NAMES[hand]}放到桌上，指尖朝向鏡頭`);
    bindHands((f) => {
      const lm = f.hands[hand];
      const other = f.hands[hand === 'R' ? 'L' : 'R'];
      if (!lm) { okSince = 0; say(other ? `看到你的${HAND_NAMES[hand === 'R' ? 'L' : 'R']}了，這裡要用${HAND_NAMES[hand]}` : `把${HAND_NAMES[hand]}放到桌上，指尖朝向鏡頭`); return; }
      const inside = [4, 8, 12, 16, 20].every((i) => lm[i].x > 6 && lm[i].x < f.width - 6 && lm[i].y > 6 && lm[i].y < f.height - 6);
      if (!inside) { okSince = 0; say('有手指跑出畫面了，往中間移一點'); return; }
      if (f.sizes[hand] < f.width * 0.075) { okSince = 0; say('手有點遠，靠近鏡頭一些'); return; }
      if (!okSince) okSince = f.t;
      say(`看到你的${HAND_NAMES[hand]}了，停一下，琴鍵馬上出現`);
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
    const skip = later('這根一直沒反應，先跳過', () => next(null));
    mount(bar, h('div', {}, label, sub), dots, h('div', { class: 'row' }, skip, later('改用觸控或鍵盤', useKeys)));
    stage.detector.setThresholds(hand, [0.2, 0.2, 0.2, 0.2, 0.2]); // 校正時放寬，量得到小幅度

    const show = () => {
      label.textContent = `用${FINGER_NAMES[f]}（${f} 指）敲一下桌子`;
      sub.textContent = f === 4 ? '無名指比較不聽話，慢慢來。' : '先抬高一點，再放下。';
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
        sub.textContent = misses > 2 ? '其他手指輕輕放在桌上，只抬這一根。' : `我看到的是${FINGER_NAMES[tap.finger]}（${solfegeOf(midiFor(hand, tap.finger))}），再試一次。`;
        if (misses > 3) skip.hidden = false;
      }
    });
    show();
  }

  if (stage.camera.running) { mount(root, stage.el); stage.el.after(bar); place(0); } else ask();
  return { close };
}
