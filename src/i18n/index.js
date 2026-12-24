/**
 * i18n/index.js — 目前語言。每一頁的 HTML 在啟動前先呼叫 setLocale()，畫面文字一律在執行時從 L 取。
 * 模組最外層不要讀 L（那時還沒設定）。新增語言的步驟見 README「多語言」。
 */
export const LOCALES = [
  { id: 'zh', base: '/', lang: 'zh-Hant-TW', hreflang: 'zh-Hant', og: 'zh_TW', name: '繁體中文' },
  { id: 'en', base: '/en/', lang: 'en', hreflang: 'en', og: 'en_US', name: 'English' },
  { id: 'ja', base: '/ja/', lang: 'ja', hreflang: 'ja', og: 'ja_JP', name: '日本語' },
  { id: 'ko', base: '/ko/', lang: 'ko', hreflang: 'ko', og: 'ko_KR', name: '한국어' },
  { id: 'es', base: '/es/', lang: 'es', hreflang: 'es', og: 'es_ES', name: 'Español' },
  { id: 'de', base: '/de/', lang: 'de', hreflang: 'de', og: 'de_DE', name: 'Deutsch' },
  { id: 'fr', base: '/fr/', lang: 'fr', hreflang: 'fr', og: 'fr_FR', name: 'Français' },
];
export let L = null;
export const setLocale = (dict) => { L = dict; };
export const base = () => LOCALES.find((x) => x.id === L.id).base;
