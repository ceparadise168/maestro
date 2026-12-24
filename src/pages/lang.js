/**
 * lang.js — 切換語言。只建議，不自動轉址：搜尋引擎和借別人電腦的人才不會被帶到不想看的語言。
 */
import { L, LOCALES } from '../i18n/index.js';
import { h } from '../studio/dom.js';

const KEY = 'maestro.lang';
const HINT = {
  zh: ['這個網站有繁體中文版', '用繁體中文看', '關閉'],
  en: ['This site is also in English', 'View in English', 'Close'],
  ja: ['日本語のページがあります', '日本語で見る', '閉じる'],
  ko: ['한국어 페이지가 있어요', '한국어로 보기', '닫기'],
  es: ['Esta página también está en español', 'Ver en español', 'Cerrar'],
  de: ['Diese Seite gibt es auch auf Deutsch', 'Auf Deutsch ansehen', 'Schließen'],
  fr: ['Ce site existe aussi en français', 'Voir en français', 'Fermer'],
};

/** 瀏覽器偏好清單中，第一個我們有的語言。 */
export function preferred(langs) {
  for (const l of langs) {
    const id = LOCALES.find((x) => x.id === l.toLowerCase().split('-')[0])?.id;
    if (id) return id;
  }
  return null;
}

const remember = (id) => { try { localStorage.setItem(KEY, id); } catch { /* 私密瀏覽 */ } };
const chosen = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

export function langHint() {
  const links = [...document.querySelectorAll('[data-lang]')];
  // 換語言時留在同一課（課程代號各語言共用，練習紀錄也是）
  for (const a of links) a.addEventListener('click', () => { remember(a.dataset.lang); a.hash = location.hash; });
  const menu = document.querySelector('.lang-menu');
  document.addEventListener('click', (e) => { if (menu?.open && !menu.contains(e.target)) menu.open = false; });
  menu?.addEventListener('keydown', (e) => { if (e.key === 'Escape') { menu.open = false; menu.querySelector('summary').focus(); } });

  const want = preferred(navigator.languages || [navigator.language || '']);
  if (chosen() || !want || want === L.id) return;
  const target = links.find((a) => a.dataset.lang === want);
  const [text, go, close] = HINT[want];
  const bar = h('div', { class: 'lang-hint', lang: target.lang }, h('span', {}, text),
    h('a', { class: 'link', href: target.getAttribute('href'), onclick: (e) => { remember(want); e.currentTarget.hash = location.hash; } }, go),
    h('button', { type: 'button', class: 'text-btn', onclick: () => { remember(L.id); bar.remove(); } }, close));
  document.querySelector('.top').before(bar);
}
