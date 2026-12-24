/** cta.js — 導回音樂盒官網。只在使用者真的用得上的時候出現，內容只寫官網查得到的事實。 */
import { h, out } from './dom.js';
import { musicbox, LINE_URL } from './share.js';

const CARDS = {
  buy: { title: '接下來要買琴嗎？先不急', body: '音樂盒的老師寫了一篇整理：什麼時候才需要琴、怎麼挑、可以先租。', link: '看文章', path: '/articles/buy-piano-first/' },
  desk: { title: '鏡頭快教不動你了', body: '手指、節奏和看譜，這裡都練得到；力度、觸鍵和踏板，只有真的琴鍵才學得到。音樂盒在彰化市，可以免費參觀，也能租電子琴或鋼琴回家練。', link: '看租琴與免費參觀', path: '/' },
  stuck: { title: '同一個地方卡很久了嗎？', body: '有時候是手型或坐姿的問題，鏡頭看不出來。讓真人老師看一眼，通常最快。', link: '了解一對一課程', path: '/#tuition' },
  adult: { title: '大人也可以從零開始', body: '想彈哪一首歌，可以直接告訴老師。一對一，照自己的步調。', link: '看成人課程', path: '/adult/' },
};

export function musicboxCard(kind, spot) {
  const c = CARDS[kind];
  return h('aside', { class: 'mb-card' },
    h('img', { src: '/logo-mark.svg', alt: '', width: 44, height: 44 }),
    h('div', {}, h('h3', {}, c.title), h('p', {}, c.body),
      h('p', { class: 'row' }, out(musicbox(c.path, `${spot}_${kind}`), h('span', { class: 'link' }, c.link)), kind !== 'buy' && out(LINE_URL, h('span', { class: 'link' }, '用 LINE 問')))));
}

/** 依練習狀況決定要不要出現、出現哪一張；沒有合適的就不打擾。 */
export function pickCard(state, { lessonId, passed, sameWeak }) {
  if (sameWeak >= 3) return 'stuck';
  const days = new Set(state.log.map((l) => l.d)).size;
  if (passed && (lessonId === 'l12' || lessonId === 'l11' || days >= 5)) return 'desk';
  if (passed && lessonId === 'l4') return 'buy';
  return null;
}
