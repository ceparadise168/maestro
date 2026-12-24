/**
 * songs.mjs — 建置時產生 /songs/ 與每首曲子的靜態 HTML（由 vite.config.js 呼叫，產出不進版控）。
 * 樂譜和簡譜直接寫進 HTML，搜尋引擎不必執行 JS 就讀得到。
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SONG_PAGES } from '../src/studio/songPages.js';
import { findLesson, resolvePiece } from '../src/studio/content.js';
import { buildScore, parseNotation, FINGER_NAMES } from '../src/studio/theory.js';
import { createStaff } from '../src/studio/staff.js';

const SITE = 'https://maestro.musicboxpiano.com';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** staff.js 只用到這幾個 DOM 方法，用一個會輸出字串的替身就能在 Node 畫譜。 */
class Node {
  constructor(tag) { this.tag = tag; this.attrs = {}; this.kids = []; }
  setAttribute(k, v) { this.attrs[k] = v; }
  append(...kids) { this.kids.push(...kids); }
  toString() { return `<${this.tag}${Object.entries(this.attrs).map(([k, v]) => ` ${k}="${esc(v)}"`).join('')}>${this.kids.map((k) => (k instanceof Node ? k : esc(k))).join('')}</${this.tag}>`; }
}
function drawStaff(score, opt) {
  const saved = globalThis.document;
  globalThis.document = { createElementNS: (_, tag) => new Node(tag) };
  try { return String(createStaff(score, opt).el); } finally { globalThis.document = saved; }
}

const DUR = { 0.5: '半拍', 1: '一拍', 1.5: '一拍半', 2: '兩拍', 3: '三拍', 4: '四拍' };
/** 一般印刷簡譜的寫法：半拍加底線、附點加「·」、延長加「–」。 */
export function jianpuBar(bar) {
  return bar.trim().split(/\s+/).map((tok) => {
    const [n] = tok;
    if (tok.includes('/')) return `<u>${n}</u>`;
    return `<span>${n}${tok.includes('.') ? '·' : ''}${' –'.repeat((tok.match(/-/g) || []).length)}</span>`;
  }).join(' ');
}
const jianpu = (R) => `<ol class="jianpu">${R.split('|').map((b) => `<li>${jianpuBar(b)}</li>`).join('')}</ol>`;
const sayBar = (bar) => parseNotation(bar).map((n) => `${FINGER_NAMES[n.degree]}${DUR[n.dur]}`).join('、');

const utm = (path, c) => `https://musicboxpiano.com/${path}?utm_source=maestro&amp;utm_medium=referral&amp;utm_campaign=${c}`;

function page({ path, title, desc, crumbs, head, main, script }) {
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + p })) };
  return `<!DOCTYPE html>
<html lang="zh-Hant-TW">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}" />
  <link rel="canonical" href="${SITE}${path}" />
  <meta name="theme-color" content="#FF9CC8" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Maestro|音樂盒鋼琴教育中心" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(desc)}" />
  <meta property="og:url" content="${SITE}${path}" />
  <meta property="og:image" content="${SITE}/og.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:locale" content="zh_TW" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="icon" type="image/png" href="/favicon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Chiron+GoRound+TC:wght@500;900&amp;display=swap" rel="stylesheet" />
  <script type="application/ld+json">${JSON.stringify(ld)}</script>
</head>
<body data-view="page">
  <div class="pagehead">
  <header class="top">
    <a class="brand" href="/"><img src="/clay/logo.webp" alt="" width="46" height="46" /><span><b>Maestro</b><small>音樂盒鋼琴教育中心</small></span></a>
    <nav aria-label="主選單"><a href="/#lessons">課程</a><a href="/teacher/">給老師</a><a href="/no-piano/">沒有琴怎麼練</a></nav>
    <a class="btn small site" href="${utm('', 'header')}">音樂盒官網</a>
  </header>
    ${head}
  </div>
  <main class="narrow article">
${main}
  </main>
    <section class="band on-yellow visit"><div class="in">
      <h2>想彈得更好聽，交給真的琴和老師</h2>
      <p>手指、節奏、看譜，在這裡都練得到。力度、觸鍵和踏板，只有真的琴鍵才學得到。</p>
      <p>Maestro 是彰化市音樂盒鋼琴教育中心做的。可以先免費參觀，也能租電子琴或鋼琴回家練，不急著買。</p>
      <p class="row"><a class="btn" href="${utm('', 'songs_visit')}">看看音樂盒</a><a class="link" href="${utm('adult/', 'songs_visit')}">大人想學琴</a><a class="link" href="${utm('articles/buy-piano-first/', 'songs_visit')}">要先買琴嗎？</a></p>
    </div></section>
  <footer class="foot">
    <p><b>音樂盒鋼琴教育中心</b><br />彰化市西勢街 178 號（忠孝國小旁）・0911-025-519</p>
    <p class="row"><a class="link" href="${utm('', 'footer')}">官方網站</a><a class="link" href="${utm('articles/', 'footer')}">教學專欄</a><a class="link" href="https://line.me/R/ti/p/%40065uqtlu">LINE</a><a class="link" href="/songs/">簡單鋼琴譜</a></p>
    <p class="note">鏡頭影像只在你的裝置上處理，不上傳、不錄影。我們用 Google Analytics 統計瀏覽和練習次數，不含影像、作業和回報的內容。鋼琴取樣：Salamander Grand Piano(Alexander Holm,CC BY 3.0)。</p>
  </footer>
<script type="module" src="${script}"></script>
</body>
</html>
`;
}

const songList = (list) => `<ul class="lessons songs">${list.map((s) => `<li><a href="/songs/${s.slug}/"><span class="chip num" aria-hidden="true">♪</span><span><b>${s.name}</b><span class="note">${s.level}</span></span></a></li>`).join('')}</ul>`;

function songPage(song) {
  const { name, en, by, slug, lesson, hard } = song;
  const piece = resolvePiece(findLesson(lesson).piece);
  const bars = piece.R.split('|');
  const score = buildScore(piece, 'R');
  const staff = (width) => drawStaff(score, { width, hands: 'R', hints: 'full' });
  const i = SONG_PAGES.indexOf(song);
  const next = [1, 2, 3].map((d) => SONG_PAGES[(i + d) % SONG_PAGES.length]);
  return page({
    path: `/songs/${slug}/`,
    title: `${name}鋼琴簡譜與指法：初學者右手五指版|Maestro`,
    desc: `〈${name}〉(${en})的簡單鋼琴譜，附五線譜、簡譜和每個音的指號。${song.level}。可以先聽一次，再用鏡頭、觸控或鍵盤跟著彈，免費、免註冊。`,
    crumbs: [['Maestro', '/'], ['簡單鋼琴譜', '/songs/'], [name, `/songs/${slug}/`]],
    head: `<div class="duo">
      <div><h1>${name}<br />鋼琴簡譜與指法</h1>
      <p class="lead">${song.intro}</p>
      <p class="row"><a class="cta" href="/#/l/${lesson}">跟著彈這一首</a></p></div>
      <div class="mons"><img class="mon" src="/clay/3-sing.webp" alt="" width="384" height="384" /><img class="mon" src="/clay/1.webp" alt="" width="384" height="384" /></div>
    </div>`,
    main: `    <p class="note"><a class="link" href="/songs/">所有曲子</a></p>
    <dl class="facts"><div><dt>小節</dt><dd>${bars.length}</dd></div><div><dt>建議速度（每分鐘拍數）</dt><dd>${piece.bpm}</dd></div><div><dt>拍號</dt><dd>4/4</dd></div></dl>
    <p class="note">${en}・${by}。${song.level}，右手放在 C 位置：大拇指在中央 Do，每根手指管一個白鍵，手不用移動。</p>

    <h2>五線譜和指號</h2>
    <p>圓圈裡的數字是指號：1 是大拇指，5 是小指。音符下面是唱名。</p>
    <div class="sheet song-staff" data-song="${lesson}"><div class="wide">${staff(640)}</div><div class="slim">${staff(330)}</div></div>
    <p class="row"><button class="btn" type="button" data-play hidden>聽一次</button></p>

    <h2>簡譜</h2>
    <p>1 = C，4/4 拍。右手放在 C 位置時，簡譜的數字剛好就是指號，看到 3 就用 3 指。</p>
    ${jianpu(piece.R)}
    <p class="note">數字下面有線是半拍，後面有「·」是多一半的長度，「–」是多一拍，0 是休息。</p>

    <h2>先看懂這首歌怎麼組成</h2>
    <p>${song.form}</p>

    <h2>最難的是第 ${hard.bar} 小節</h2>
    <p>${hard.text}</p>
    <p class="note">這一小節依序是：${bars[hard.bar - 1].trim().startsWith('0') ? '休息一拍、' : ''}${sayBar(bars[hard.bar - 1])}。</p>
    <p class="row"><a class="btn" href="/#/l/${lesson}/${hard.bar}">只練第 ${hard.bar} 小節</a></p>

    <h2>練的時候注意</h2>
    <ul class="plain">${song.tips.map((t) => `<li>${t}</li>`).join('')}</ul>${song.more ? `
    <p>${song.more.text}<a href="/#/l/${song.more.lesson}">練雙手版</a></p>` : ''}

    <h2>沒有鋼琴也能彈這首</h2>
    <p>打開鏡頭把手舉起來，或用觸控、電腦鍵盤，都可以彈。Maestro 會看你用的是哪根手指、拍子準不準。想知道怎麼安排每天的練習，看<a href="/no-piano/">沒有鋼琴怎麼練琴</a>。</p>

    <h2>接著彈</h2>
    ${songList(next)}`,
    script: '/src/pages/song.js',
  });
}

const indexPage = () => page({
  path: '/songs/',
  title: '簡單鋼琴譜：7 首初學者右手曲子，附簡譜和指法|Maestro'.replace('7', SONG_PAGES.length),
  desc: `${SONG_PAGES.map((s) => s.name).join('、')}。每首都有五線譜、簡譜、指號和最難的一小節怎麼練，右手固定五個音就彈得完。`,
  crumbs: [['Maestro', '/'], ['簡單鋼琴譜', '/songs/']],
  head: `<div class="duo">
      <div><h1>給初學者的簡單鋼琴譜</h1>
      <p class="lead">右手放好就不用移動，五根手指各管一個音。每首都有五線譜、簡譜和指號，也告訴你哪一小節最難。</p></div>
      <div class="mons"><img class="mon" src="/clay/2-sing.webp" alt="" width="384" height="384" /><img class="mon" src="/clay/5.webp" alt="" width="384" height="384" /></div>
    </div>`,
  main: `    <h2>從簡單到難</h2>
    <p>照順序彈，每一首只比前一首多一點新的東西。</p>
    <ol class="song-index">${SONG_PAGES.map((s) => `<li><h3><a class="link" href="/songs/${s.slug}/">${s.name}</a></h3><p><b>${s.level}。</b>${s.intro}</p></li>`).join('')}</ol>
    <h2>還沒學過看譜？</h2>
    <p>先從指號開始。Maestro 的十二課會帶你從第一根手指練到兩手一起。</p>
    <p class="row"><a class="cta" href="/#/l/l1">從第一課開始</a></p>`,
  script: '/src/pages/guide.js',
});

/** @returns {Record<string,string>} 相對路徑 → HTML */
export function renderSongs() {
  return Object.fromEntries([['songs/index.html', indexPage()], ...SONG_PAGES.map((s) => [`songs/${s.slug}/index.html`, songPage(s)])]);
}

/** 寫出檔案，回傳給 Rollup 的 input。 */
export function writeSongs(root = process.cwd()) {
  const input = {};
  for (const [file, html] of Object.entries(renderSongs())) {
    mkdirSync(resolve(root, file, '..'), { recursive: true });
    writeFileSync(resolve(root, file), html);
    input[file.replace(/\/index\.html$/, '').replace('/', '-')] = file;
  }
  return input;
}
