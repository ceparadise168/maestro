/** report.js — 老師打開學生回報連結時看到的頁面。 */
import { L, base } from '../i18n/index.js';
import { h, mount, creature } from './dom.js';

export function renderReport(root, r) {
  const T = L.report;
  const weak = r.bars.map((v, i) => [i + 1, v]).filter(([, v]) => v < 90).map(([i]) => i);
  mount(root, h('div', { class: 'pagehead teacher' }, h('div', { class: 'duo' },
    h('div', {}, h('p', { class: 'note' }, T.head(r.date && L.date(r.date))), h('h1', {}, T.title(r.who, r.title))),
    h('div', { class: 'mons' }, creature(1, { sing: true }), creature(5, { sing: true })))),
  h('div', { class: 'narrow' },
    h('dl', { class: 'facts' }, [r.tries, T.min(r.minutes), L.pct(r.accuracy), L.pct(r.onTime), `${r.bpm}${r.goal ? ` / ${r.goal}` : ''}`].map((v, i) => [v, T.facts[i]]).map(([v, k]) => h('div', {}, h('dd', {}, String(v)), h('dt', {}, k)))),
    r.bars.length > 0 && h('div', {}, h('h2', {}, T.bars),
      h('ol', { class: 'heat' }, r.bars.map((v, i) => h('li', { class: v >= 90 ? 'g' : v >= 60 ? 'm' : 'b' }, h('b', {}, String(i + 1)), h('span', {}, L.pct(v)))))),
    h('p', {}, r.finding && T.finding(r.finding), ' ', weak.length ? T.look(weak.slice(0, 4)) : ''),
    h('p', { class: 'note' }, T.caveat),
    h('p', {}, h('a', { class: 'btn', href: `${base()}teacher/` }, T.again))));
}
