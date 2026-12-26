/**
 * site.mjs — 建置時產生每種語言的靜態 HTML 和 sitemap（由 vite.config.js 呼叫，產出不進版控）。
 * 版型只有這一份，文案在 src/i18n/pages/<語言>.js。樂譜直接寫進 HTML，搜尋引擎不必執行 JS 就讀得到。
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LOCALES, setLocale } from '../src/i18n/index.js';
import { findLesson, resolvePiece } from '../src/studio/content.js';
import { buildScore, sliceScore, midiFor, noteName, fingerName, handName, relayNote, degreeToFinger, POSITIONS } from '../src/studio/theory.js';
import { createStaff } from '../src/studio/staff.js';

export const SITE = 'https://maestro.musicboxpiano.com';
const DICTS = Object.fromEntries(await Promise.all(LOCALES.map(async ({ id }) => [id, {
  ui: (await import(`../src/i18n/${id}.js`)).default,
  copy: (await import(`../src/i18n/pages/${id}.js`)).default,
}])));

/** 字型：中文與日文要用各自的字形，拉丁字母和韓文另選同樣圓潤的字體。 */
const FONTS = {
  zh: 'family=Chiron+GoRound+TC:wght@500;900', en: 'family=Nunito:wght@500;900', es: 'family=Nunito:wght@500;900', de: 'family=Nunito:wght@500;900', fr: 'family=Nunito:wght@500;900',
  ja: 'family=M+PLUS+Rounded+1c:wght@500;900', ko: 'family=Bagel+Fat+One&amp;family=Noto+Sans+KR:wght@500;900',
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
const li = (list) => list.map((t) => `<li>${t}</li>`).join('');
const mon = (name, lazy = true) => `<img class="mon" src="/clay/${name}.webp" alt="" width="384" height="384"${lazy ? ' loading="lazy"' : ''} />`;

/** staff.js 只用到這幾個 DOM 方法，用一個會輸出字串的替身就能在 Node 畫譜。 */
class Node {
  constructor(tag) { this.tag = tag; this.attrs = {}; this.kids = []; }
  setAttribute(k, v) { this.attrs[k] = v; }
  append(...kids) { this.kids.push(...kids); }
  toString() { return `<${this.tag}${Object.entries(this.attrs).map(([k, v]) => ` ${k}="${esc(v)}"`).join('')}>${this.kids.map((k) => (k instanceof Node ? k : esc(k))).join('')}</${this.tag}>`; }
}
export function drawStaff(score, opt) {
  const saved = globalThis.document;
  globalThis.document = { createElementNS: (_, tag) => new Node(tag) };
  try { return String(createStaff(score, opt).el); } finally { globalThis.document = saved; }
}

/** 一行一小節的音：半拍加底線、附點加「·」、延長加 hold。label 決定寫數字（簡譜）還是音名。 */
export function stripBar(bar, label = (n) => n, hold = ' –') {
  return bar.trim().split(/\s+/).map((tok) => {
    const n = label(tok[0]);
    if (tok.includes('/')) return `<u>${n}</u>`;
    return `<span>${n}${tok.includes('.') ? '·' : ''}${hold.repeat((tok.match(/-/g) || []).length)}</span>`;
  }).join(' ');
}

/** 接力旋律：左手的音加底色。label 收到的是 relay 寫法的字母（見 theory.js）。 */
const relayBar = (bar, label, hold) => bar.trim().split(/\s+/).map((tok) => {
  const html = stripBar(tok, label, hold);
  return tok[0] !== '0' && relayNote(tok[0]).hand === 'L' ? html.replace(/^<(\w+)/, '<$1 class="lh"') : html;
}).join(' ');

/** 各語言對應的頁面。曲譜頁用 key 配對：同一段旋律在各地可能是不同的歌名和網址。 */
function pathOf(id, page) {
  const { base } = LOCALES.find((l) => l.id === id);
  if (!page.song) return `${base}${page.path}`;
  const s = DICTS[id].copy.songs.find((x) => x.key === page.song);
  return s ? `${base}songs/${s.slug}/` : null;
}

function renderLocale(loc) {
  const { ui, copy: C } = DICTS[loc.id];
  setLocale(ui);
  const B = loc.base;
  const site = (path, campaign) => `https://musicboxpiano.com/${path}?utm_source=maestro&amp;utm_medium=referral&amp;utm_campaign=${campaign}${loc.id === 'zh' ? '' : `&amp;utm_content=${loc.id}`}`;
  const note = (degree) => noteName(midiFor('R', degree));
  /** 接力旋律的一個音：中文寫簡譜（首調，1 是主音），其他語言寫音名。 */
  const relayLabel = (ch, tonic) => {
    const n = relayNote(ch);
    if (C.song.names) return noteName(POSITIONS.M[n.hand][degreeToFinger(n.hand, n.degree) - 1]);
    const STEP = 'CDEFGAB';
    return ((STEP.indexOf(ch.toUpperCase()) - STEP.indexOf(tonic) + 7) % 7) + 1;
  };

  const langLinks = (page) => LOCALES.map((l) => {
    const href = pathOf(l.id, page) || `${l.base}songs/`;
    return `<a href="${href}" lang="${l.lang}" hreflang="${l.hreflang}" data-lang="${l.id}"${l.id === loc.id ? ' aria-current="true"' : ''}>${l.name}</a>`;
  }).join('');

  const header = (page) => `<header class="top">
    <a class="brand" href="${B}"><img src="/clay/logo.webp" alt="" width="46" height="46" /><span><b>Maestro</b><small>${C.org}</small></span></a>
    <nav aria-label="${C.nav.aria}"><a href="${page.path === '' ? '' : B}#lessons">${C.nav.lessons}</a><a href="${B}teacher/">${C.nav.teacher}</a><a href="${B}no-piano/">${C.nav.guide}</a></nav>
    <details class="lang-menu"><summary aria-label="${C.nav.lang}">${loc.name}</summary><div>${langLinks(page)}</div></details>${C.nav.site ? `
    <a class="btn small site" href="${site('', 'header')}">${C.nav.site}</a>` : ''}
  </header>`;
  const footer = (page) => `<footer class="foot">
    <p>${C.foot.about}</p>
    <p class="row"><a class="link" href="${site('', 'footer')}">${C.foot.site}</a>${C.foot.articles ? `<a class="link" href="${site('articles/', 'footer')}">${C.foot.articles}</a>` : ''}${C.foot.line ? `<a class="link" href="https://line.me/R/ti/p/%40065uqtlu">${C.foot.line}</a>` : ''}<a class="link" href="${B}songs/">${C.foot.songs}</a></p>
    <p class="row langs">${langLinks(page)}</p>
    <p class="note">${C.foot.note}</p>
  </footer>`;
  const visit = ([h2, p], campaign, mons = '') => `<section class="band on-yellow visit"><div class="in${mons ? ' duo' : ''}">
      ${mons ? '<div>' : ''}<h2>${h2}</h2>
      <p>${p}</p>
      <p>${C.visit.p}</p>
      <p class="row">${C.visit.links.map(([path, label], i) => `<a class="${i ? 'link' : 'btn'}" href="${site(path, campaign)}">${label}</a>`).join('')}</p>${mons ? `</div>
      <div class="mons">${mons}</div>` : ''}
    </div></section>`;

  /** 每一頁共用的外框。page = { path } 或 { song }，用來找其他語言的同一頁。 */
  function shell({ page, title, desc, ld, theme = '#FF9CC8', view = 'page', script, body }) {
    const url = SITE + pathOf(loc.id, page);
    const alts = LOCALES.map((l) => [l.hreflang, pathOf(l.id, page)]).filter(([, p]) => p);
    const fallback = pathOf('en', page);
    return `<!DOCTYPE html>
<html lang="${loc.lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}" />
  <link rel="canonical" href="${url}" />
${alts.map(([l, p]) => `  <link rel="alternate" hreflang="${l}" href="${SITE}${p}" />`).join('\n')}${fallback ? `
  <link rel="alternate" hreflang="x-default" href="${SITE}${fallback}" />` : ''}
  <meta name="theme-color" content="${theme}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="${C.siteName}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(desc)}" />
  <meta property="og:url" content="${url}" />
  <meta property="og:image" content="${SITE}/${loc.id === 'zh' ? 'og' : `og-${loc.id}`}.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:locale" content="${loc.og}" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="icon" type="image/png" href="/favicon.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?${FONTS[loc.id]}&amp;display=swap" rel="stylesheet" />${ld ? `
  <script type="application/ld+json">${json(ld)}</script>` : ''}
</head>
<body data-view="${view}">
${body}
<script type="module">
import dict from '/src/i18n/${loc.id}.js';
import { setLocale } from '/src/i18n/index.js';
import { start } from '/src/pages/${script}.js';
setLocale(dict);
start();
</script>
</body>
</html>
`;
  }
  const crumbs = (list) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: list.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + p })) });
  const duo = (h1, lead, mons, extra = '', lazy) => `<div class="duo">
      <div><h1>${h1}</h1>
      <p class="lead">${lead}</p>${extra}</div>
      <div class="mons">${mons.map((m) => mon(m, lazy)).join('')}</div>
    </div>`;

  // ── 首頁 ──
  function home() {
    const H = C.home;
    const page = { path: '' };
    return shell({
      page, title: H.title, desc: H.desc, view: 'home', script: 'home',
      ld: { '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Maestro', url: SITE + B, applicationCategory: 'EducationalApplication', operatingSystem: 'Web', inLanguage: loc.lang, isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: C.currency }, description: H.app, publisher: { '@type': 'Organization', name: C.org, url: 'https://musicboxpiano.com/' } },
      body: `<div id="landing">
  <main>
    <div class="hero-wrap">
  ${header(page)}
      <section class="hero" id="tryout">
        <h1>${H.h1}</h1>
        <div class="hero-stage">
          <div class="stage3d" id="stage3d" role="group" aria-label="${H.stage}">
            <img src="/clay/stage.webp" alt="" width="1400" height="1000" fetchpriority="high" />
${[1, 2, 3, 4, 5].map((f) => `            <button type="button" data-finger="${f}" aria-label="${H.key(f, fingerName(f), note(f))}"><span class="tap-me" aria-hidden="true">${H.tap}</span></button>`).join('\n')}
          </div>
          <div class="try"><p class="try-line" data-try-line aria-live="polite">${H.line}</p><div class="try-track" data-try-bar aria-hidden="true"></div><button type="button" class="text-btn" data-try-auto>${ui.home.listen}</button></div>
        </div>
        <div class="hero-text">
          <p class="lead">${H.lead}</p>
          <p class="row"><a class="cta" href="#/start">${H.cta}</a><a class="btn" href="#/keys">${H.alt}</a></p>
          <p class="note">${H.note}</p>
        </div>
      </section>
    </div>

    <nav class="quick-lessons" aria-label="${C.nav.lessons}">
      <div>${['l1','l2','l7','l10'].map((id) => {
        const lesson = findLesson(id);
        return `<a href="#/l/${id}"><span class="lesson-num">${id.slice(1).padStart(2, '0')}</span><span>${esc(lesson.title)}</span></a>`;
      }).join('')}</div>
    </nav>

    <section id="today" class="band on-yellow today" hidden></section>

    <section class="band on-cream"><div class="in">
      <h2>${H.cast[0]}</h2>
      <p>${H.cast[1]}</p>
      <ul class="cast">
${[1, 2, 3, 4, 5].map((f) => `        <li data-f="${f}">${mon(f)}<span class="chip">${f}</span><b>${note(f)}</b><span>${fingerName(f).replace('새끼손', '새끼<wbr />손')}</span><span class="who">${H.who[f - 1]}</span></li>`).join('\n')}
      </ul>
      <ol class="three">
${H.three.map(([b, s]) => `        <li><b>${b}</b><span>${s}</span></li>`).join('\n')}
      </ol>
    </div></section>

    <section id="lessons" class="band on-grape"><div class="in">
      <h2>${H.lessons[0]}</h2>
      <p>${H.lessons[1]}</p>
      <div id="lesson-list"></div>
      <p class="row"><a class="link" href="${B}songs/">${H.lessons[2]}</a></p>
    </div></section>

    <section class="band on-cream honest"><div class="in">
      <h2>${H.honest}</h2>
      <div class="two">
        <div><h3>${H.can[0]}</h3><ul class="plain">${li(H.can[1])}</ul></div>
        <div><h3>${H.cant[0]}</h3><ul class="plain no">${li(H.cant[1])}</ul></div>
      </div>
      <p>${H.midi}</p>
    </div></section>

    <section class="band on-cyan teachers"><div class="in duo">
      <div><h2>${H.teach[0]}</h2>
      <p>${H.teach[1]}</p>
      <p><a class="btn" href="${B}teacher/">${H.teach[2]}</a></p></div>
      <div class="mons">${mon('5-sing')}${mon(2)}</div>
    </div></section>

    ${visit(H.visit, 'home_visit', mon(4) + mon('1-sing'))}
  </main>
  ${footer(page)}
</div>
<main id="app" hidden></main>
<noscript><p class="narrow">${H.noscript}</p></noscript>`,
    });
  }

  const article = ({ page, head, main, visitBand, teacher }) => `  <div class="pagehead${teacher ? ' teacher' : ''}">
  ${header(page)}
    ${head}
  </div>
  <main class="narrow${teacher ? '' : ' article'}">
${main}
  </main>${visitBand ? `
    ${visitBand}` : ''}
  ${footer(page)}`;

  // ── 給老師 ──
  function teacher() {
    const T = C.teacher;
    const page = { path: 'teacher/' };
    return shell({
      page, title: T.title, desc: T.desc, theme: '#4FD3E6', script: 'teacher',
      body: article({
        page, teacher: true, head: duo(T.h1, T.lead, ['5-sing', 2]),
        main: `    <form id="hw-form" novalidate>
      <label>${T.song}<select id="f-song"></select></label>
      <fieldset id="custom" hidden>
        <legend>${T.custom}</legend>
        <p class="note">${T.how}</p>
        <label>${T.name}<input id="f-title" maxlength="40" autocomplete="off" /></label>
        <label>${T.right}<textarea id="f-r" rows="3" maxlength="1200" spellcheck="false">${T.sample}</textarea></label>
        <label>${T.left}<textarea id="f-l" rows="2" maxlength="1200" spellcheck="false"></textarea></label>
        <label>${T.pos}<select id="f-pos"><option value="C">${T.posC}</option><option value="G">${T.posG}</option></select></label>
      </fieldset>
      <div class="pair">
        <label>${T.bpm}<input id="f-bpm" type="number" min="40" max="160" value="76" inputmode="numeric" /></label>
        <label>${T.times}<input id="f-times" type="number" min="1" max="20" value="3" inputmode="numeric" /></label>
      </div>
      <label>${T.note}<textarea id="f-note" rows="2" maxlength="300" placeholder="${T.noteEg}"></textarea></label>
      <label>${T.who}<input id="f-who" maxlength="20" autocomplete="off" /></label>
      <p class="note">${T.privacy}</p>
      <p id="hw-error" class="warn" role="alert" tabindex="-1"></p>
      <div id="preview" class="staff-box free"></div>
      <p class="row"><button class="cta" type="submit">${T.submit}</button><button class="btn" type="button" id="hear">${T.hear}</button></p>
    </form>
    <section id="hw-out" class="result" hidden aria-live="polite"></section>
    <section>
      <h2>${T.help}</h2>
      <ul class="plain">
${T.points.map(([b, s]) => `        <li><b>${b}</b>${gap}${s}</li>`).join('\n')}
      </ul>
      <p>${T.limits}</p>
      <p class="note">${T.scope}</p>
    </section>`,
      }),
    });
  }

  // ── 文章：沒有鋼琴怎麼練 ──
  function guide() {
    const G = C.guide;
    const page = { path: 'no-piano/' };
    return shell({
      page, title: G.title, desc: G.desc, script: 'guide',
      ld: { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: G.faq[1].map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
      body: article({
        page, head: duo(G.h1, G.lead, [4, 3]), visitBand: visit(G.visit, 'guide_visit'),
        main: `
    <h2>${G.why[0]}</h2>
    <p>${G.why[1]}</p>

    <h2>${G.hand[0]}</h2>
    <ul class="plain">${li(G.hand[1])}</ul>

    <h2>${G.ten[0]}</h2>
    <ol class="plain">
${G.ten[1].map(([b, s]) => `      <li><b>${b}</b>${gap}${s}</li>`).join('\n')}
    </ol>
    <p>${G.ten[2]}</p>
    <p class="row"><a class="cta" href="${B}#/start">${C.home.cta}</a><a class="link" href="${B}#/keys">${C.home.alt}</a></p>

    <h2>${G.faq[0]}</h2>
${G.faq[1].map(([q, a]) => `    <h3>${q}</h3>\n    <p>${a}</p>`).join('\n')}${G.more ? `
    <p><a class="link" href="${site(G.more[0], 'guide')}">${G.more[1]}</a></p>` : ''}`,
      }),
    });
  }

  // ── 曲譜頁 ──
  const songList = (list) => `<ul class="lessons songs">${list.map((s) => `<li><a href="${B}songs/${s.slug}/"><span class="chip num" aria-hidden="true">♪</span><span><b>${s.name}</b><span class="note">${s.level}</span></span></a></li>`).join('')}</ul>`;

  function songPage(song) {
    const S = C.song;
    const { name, slug, lesson, hard } = song;
    const { piece: id, hands } = findLesson(lesson);
    const piece = resolvePiece(id);
    const two = hands === 'both';
    const bars = (piece.line || piece.R).split('|');
    const score = buildScore(piece, hands);
    const staff = (width) => drawStaff(score, { width, hands, hints: 'full' });
    const i = C.songs.indexOf(song);
    const next = [1, 2, 3].map((d) => C.songs[(i + d) % C.songs.length]);
    const label = two ? (ch) => (ch === '0' ? '0' : relayLabel(ch, piece.tonic)) : S.names ? (n) => (n === '0' ? '0' : note(Number(n))) : undefined;
    const strip = (b) => (two ? relayBar : stripBar)(b, label, S.hold);
    const said = sliceScore(score, hard.bar - 1, hard.bar - 1).steps.map(({ notes: [n] }) => S.dur(S.names ? noteName(n.midi) : two ? S.two.by(handName(n.hand), fingerName(n.finger)) : fingerName(n.finger), n.dur));
    const page = { song: song.key };
    return shell({
      page, title: S.title(song), desc: S.desc(song), script: 'song',
      ld: crumbs([['Maestro', B], [C.index.crumb, `${B}songs/`], [name, `${B}songs/${slug}/`]]),
      body: article({
        page, visitBand: visit(S.visit, 'songs_visit'),
        head: duo(S.h1(song), song.intro, ['3-sing', 1], `
      <p class="row"><a class="cta" href="${B}#/l/${lesson}">${S.cta}</a></p>`, false),
        main: `    <p class="note"><a class="link" href="${B}songs/">${S.all}</a></p>
    <dl class="facts"><div><dt>${S.facts[0]}</dt><dd>${bars.length}</dd></div><div><dt>${S.facts[1]}</dt><dd>${piece.bpm}</dd></div><div><dt>${S.facts[2]}</dt><dd>${score.beatsPerBar}/4</dd></div></dl>
    <p class="note">${(two ? S.two : S).about(song)}</p>

    <h2>${S.staff[0]}</h2>
    <p>${S.staff[1]}</p>
    <div class="sheet song-staff" data-song="${lesson}"><div class="wide">${staff(640)}</div><div class="slim">${staff(330)}</div></div>
    <p class="row"><button class="btn" type="button" data-play hidden>${ui.song.play}</button></p>

    <h2>${S.strip[0]}</h2>
    <p>${two ? S.two.strip(score.beatsPerBar, piece.tonic) : S.strip[1](score.beatsPerBar)}</p>
    <ol class="jianpu${S.names ? ' names' : ''}">${bars.map((b) => `<li${b.trim().split(' ').length > 6 ? ' class="dense"' : ''}>${strip(b)}</li>`).join('')}</ol>
    <p class="note">${S.strip[2]}</p>

    <h2>${S.form}</h2>
    <p>${song.form}</p>

    <h2>${S.hard(hard.bar)}</h2>
    <p>${hard.text}</p>
    <p class="note">${S.order(bars[hard.bar - 1].trim().startsWith('0'), said)}</p>
    <p class="row"><a class="btn" href="${B}#/l/${lesson}/${hard.bar}">${S.only(hard.bar)}</a></p>

    <h2>${S.tips}</h2>
    <ul class="plain">${li(song.tips)}</ul>${song.more ? `
    <p>${song.more.text}${gap}<a href="${B}#/l/${song.more.lesson}">${S.both}</a></p>` : ''}

    <h2>${S.noPiano[0]}</h2>
    <p>${S.noPiano[1]}</p>

    <h2>${S.next}</h2>
    ${songList(next)}`,
      }),
    });
  }

  function songIndex() {
    const I = C.index;
    const page = { path: 'songs/' };
    return shell({
      page, title: I.title(C.songs.length), desc: I.desc(C.songs.map((s) => s.name)), script: 'guide',
      ld: crumbs([['Maestro', B], [I.crumb, `${B}songs/`]]),
      body: article({
        page, visitBand: visit(C.song.visit, 'songs_visit'), head: duo(I.h1, I.lead, ['2-sing', 5], '', false),
        main: `    <h2>${I.order[0]}</h2>
    <p>${I.order[1]}</p>
    <ol class="song-index">${C.songs.map((s) => `<li><h3><a class="link" href="${B}songs/${s.slug}/">${s.name}</a></h3><p><b>${s.level}${I.stop}</b>${gap}${s.intro}</p></li>`).join('')}</ol>
    <h2>${I.new[0]}</h2>
    <p>${I.new[1]}</p>
    <p class="row"><a class="cta" href="${B}#/l/l1">${I.new[2]}</a></p>`,
      }),
    });
  }

  // 中日文的句子之間不空格，其他語言要
  const gap = ['zh', 'ja'].includes(loc.id) ? '' : ' ';
  const dir = B.slice(1);
  return [
    [`${dir}index.html`, home()], [`${dir}teacher/index.html`, teacher()], [`${dir}no-piano/index.html`, guide()], [`${dir}songs/index.html`, songIndex()],
    ...C.songs.map((s) => [`${dir}songs/${s.slug}/index.html`, songPage(s)]),
  ];
}

/** @returns {Record<string,string>} 相對路徑 → HTML */
export const renderSite = () => Object.fromEntries(LOCALES.flatMap(renderLocale));

export function sitemap(pages) {
  const urls = Object.values(pages).map((html) => {
    const alts = [...html.matchAll(/rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)];
    return `  <url><loc>${html.match(/rel="canonical" href="([^"]+)"/)[1]}</loc>${alts.map(([, l, u]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${u}"/>`).join('')}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
}

/** 寫出檔案，回傳給 Rollup 的 input。 */
export function writeSite(root = process.cwd()) {
  const pages = renderSite();
  const input = {};
  for (const [file, html] of Object.entries(pages)) {
    mkdirSync(resolve(root, file, '..'), { recursive: true });
    writeFileSync(resolve(root, file), html);
    input[file.replace(/\/?index\.html$/, '').replace(/\//g, '-') || 'home'] = file;
  }
  writeFileSync(resolve(root, 'public/sitemap.xml'), sitemap(pages));
  return input;
}
