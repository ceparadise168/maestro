/** cta.js — 導回音樂盒官網。只在使用者真的用得上的時候出現，內容只寫官網查得到的事實。
 * 音樂盒在彰化，國外的人來不了，所以其他語言給的是中立的建議，不推銷。 */
import { L } from '../i18n/index.js';
import { h, out } from './dom.js';
import { musicbox, LINE_URL } from './share.js';

export function musicboxCard(kind, spot) {
  const c = L.cta[kind];
  return h('aside', { class: 'mb-card' },
    h('img', { src: '/logo-mark.svg', alt: '', width: 44, height: 44 }),
    h('div', {}, h('h3', {}, c.title), h('p', {}, c.body),
      h('p', { class: 'row' }, c.link && out(musicbox(c.path, `${spot}_${kind}`), h('span', { class: 'link' }, c.link)), L.ctaLine && kind !== 'buy' && out(LINE_URL, h('span', { class: 'link' }, L.ctaLine)))));
}

/** 依練習狀況決定要不要出現、出現哪一張；沒有合適的就不打擾。 */
export function pickCard(state, { lessonId, passed, sameWeak }) {
  if (sameWeak >= 3) return 'stuck';
  const days = new Set(state.log.map((l) => l.d)).size;
  if (passed && (lessonId === 'l12' || lessonId === 'l11' || days >= 5)) return 'desk';
  if (passed && lessonId === 'l4') return 'buy';
  return null;
}
