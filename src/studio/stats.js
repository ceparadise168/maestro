/**
 * stats.js — 流量統計（和官網同一個 GA4 資源）。只看瀏覽，以及有沒有開始練、練完。
 * 作業與回報的網址裡有老師的話和學生小名，所以：老師頁完全不載入；打開作業或回報時停用。
 * 用白名單判斷，沒列到的網址一律不送。
 */
const GA_ID = 'G-L1QF3ZN02W';
const HOST = 'maestro.musicboxpiano.com';

export const isCountable = (hash) => /^#?(\/?|\/start|\/l\/[\w-]+(\/\d+)?|[\w-]*)$/.test(hash || '');

const live = () => location.hostname === HOST && isCountable(location.hash);
let loaded = false;

function gtag() { window.dataLayer.push(arguments); } // gtag.js 只認 arguments 物件

function sync() {
  window[`ga-disable-${GA_ID}`] = !live();
  if (loaded || !live()) return;
  loaded = true;
  window.dataLayer = window.dataLayer || [];
  gtag('js', new Date());
  // 網址固定不含 #，之後的事件也都用這一個
  gtag('config', GA_ID, { page_location: location.origin + location.pathname + location.search, page_title: document.title });
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.append(s);
}

export function startStats() {
  // 搶在其他 hashchange 監聽之前，切到作業的那一刻就停用
  window.addEventListener('hashchange', sync, true);
  sync();
}

/** 只送課程代號（例如 l4），不送曲名或任何使用者輸入。 */
export function track(name, lessonId) {
  if (loaded && live()) gtag('event', name, { lesson_id: lessonId, page_type: 'maestro' });
}
