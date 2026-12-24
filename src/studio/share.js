/**
 * share.js — 作業與練習回報都編進網址的 # 後面。
 * # 之後的內容瀏覽器不會送到伺服器，所以不需要帳號，我們也看不到學生資料。
 */
import { L, base } from '../i18n/index.js';
import { h } from './dom.js';
import { LESSONS, extraSongs, findLesson, resolvePiece } from './content.js';
import { buildScore, toDegrees } from './theory.js';

const enc = (o) => {
  const bytes = new TextEncoder().encode(JSON.stringify(o));
  let s = '';
  bytes.forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const dec = (t) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));

const text = (v, n) => String(v ?? '').slice(0, n);
const int = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : d);
const HANDS = ['R', 'L', 'both'];

/** v2 的旋律一律存成數字，用哪種語言打開都一樣。 */
export const encodeHomework = (w) => enc({ v: 2, i: w.lessonId || undefined, t: w.title, r: w.R ? toDegrees(w.R, w.position) : undefined, l: w.L ? toDegrees(w.L, w.position) : undefined, p: w.position === 'G' ? 'G' : undefined, h: w.hands, b: w.bpm, n: w.note || undefined, w: w.who || undefined, x: w.times });

/** 解碼並驗證；網址可能被截斷或亂改，有問題就回 null。 */
export function decodeHomework(token) {
  try {
    const o = dec(token);
    if (o.v !== 1 && o.v !== 2) return null;
    // v1 是老師打的原文，當時不管哪個位置，C（Do）都算第 1 個音
    const melody = (t) => (t && o.v === 1 ? toDegrees(t, 'C') : t) || undefined;
    const lesson = o.i ? findLesson(String(o.i)) : null;
    const hw = {
      lessonId: lesson ? lesson.id : null, title: text(lesson ? lesson.title : o.t, 40) || L.route.defaultPiece,
      R: melody(text(o.r, 1200)), L: melody(text(o.l, 1200)), position: o.p === 'G' ? 'G' : 'C',
      hands: HANDS.includes(o.h) ? o.h : 'R', bpm: int(o.b, 40, 160, 66), note: text(o.n, 300), who: text(o.w, 20), times: int(o.x, 1, 20, 3),
    };
    if (!lesson) {
      if (!hw.R && !hw.L) return null;
      if (!buildScore(hw, hw.hands).steps.length) return null;
    }
    return hw;
  } catch { return null; }
}

export const encodeReport = (r) => enc({ v: 1, t: r.title, w: r.who || undefined, d: r.date, a: r.accuracy, o: r.onTime, b: r.bpm, g: r.goal || undefined, k: r.tries, m: r.minutes, f: r.finding, c: r.bars });
export function decodeReport(token) {
  try {
    const o = dec(token);
    if (o.v !== 1) return null;
    return { title: text(o.t, 40), who: text(o.w, 20), date: /^\d{4}-\d\d-\d\d$/.test(o.d) ? o.d : '', accuracy: int(o.a, 0, 100, 0), onTime: int(o.o, 0, 100, 0), bpm: int(o.b, 0, 240, 0), goal: o.g ? int(o.g, 0, 240, 0) : null, tries: int(o.k, 1, 999, 1), minutes: int(o.m, 0, 999, 0), finding: text(o.f, 120), bars: Array.isArray(o.c) ? o.c.slice(0, 64).map((x) => int(x, 0, 100, 0)) : [] };
  } catch { return null; }
}

/** 在 LINE 裡點開時改用手機的瀏覽器；LINE 內建瀏覽器的鏡頭支援不穩定。 */
export const appUrl = (hash = '') => `${location.origin}${base()}${L.share === 'line' ? '?openExternalBrowser=1' : ''}${hash}`;
const CHANNELS = { line: 'https://line.me/R/share?text=', whatsapp: 'https://wa.me/?text=' };

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/**
 * 傳訊息的按鈕，用當地最多人用的方式（L.share）：台灣、日本 LINE，西語圈 WhatsApp。
 * sheet = 系統的分享選單（韓國的 KakaoTalk 沒有單純的分享網址，英語圈沒有共通的一個）；不支援就改成複製。
 */
export function shareButton(msg, label, cls = 'cta') {
  if (CHANNELS[L.share]) return h('a', { class: cls, href: CHANNELS[L.share] + encodeURIComponent(msg), target: '_blank', rel: 'noopener' }, label);
  const btn = h('button', { type: 'button', class: cls === 'link' ? 'text-btn' : cls, onclick: async () => {
    if (navigator.share) { try { await navigator.share({ text: msg }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    btn.textContent = (await copyText(msg)) ? L.practice.copied : L.practice.copyFail;
    setTimeout(() => { btn.textContent = label; }, 2500);
  } }, label);
  return btn;
}

/** 老師端選單。 */
export const assignable = () => [...LESSONS, ...extraSongs()].filter((l) => !resolvePiece(l.piece).random);

/** 導回官網的連結，標記來源位置，官網的分析工具才分得出哪個位置有用。 */
export const musicbox = (path, spot) => {
  const [p, hash] = path.split('#');
  return `https://musicboxpiano.com${p}?utm_source=maestro&utm_medium=referral&utm_campaign=${spot}${L.id === 'zh' ? '' : `&utm_content=${L.id}`}${hash ? `#${hash}` : ''}`;
};
export const LINE_URL = 'https://line.me/R/ti/p/%40065uqtlu';
