/** report.js — 老師打開學生回報連結時看到的頁面。 */
import { h, mount, creature } from './dom.js';

export function renderReport(root, r) {
  const weak = r.bars.map((v, i) => [i + 1, v]).filter(([, v]) => v < 90).map(([i]) => i);
  mount(root, h('div', { class: 'pagehead teacher' }, h('div', { class: 'duo' },
    h('div', {}, h('p', { class: 'note' }, `練習回報${r.date ? `・${r.date}` : ''}`), h('h1', {}, `${r.who || '學生'}練了「${r.title}」`)),
    h('div', { class: 'mons' }, creature(1, { sing: true }), creature(5, { sing: true })))),
  h('div', { class: 'narrow' },
    h('dl', { class: 'facts' }, [[r.tries, '跟拍子彈了幾次'], [`${r.minutes} 分`, '這次待了多久'], [`${r.accuracy}%`, '最好一次：音彈對'], [`${r.onTime}%`, '最好一次：拍子準'], [`${r.bpm}${r.goal ? ` / ${r.goal}` : ''}`, '速度 / 目標']].map(([v, k]) => h('div', {}, h('dd', {}, String(v)), h('dt', {}, k)))),
    r.bars.length > 0 && h('div', {}, h('h2', {}, '每小節彈對多少'),
      h('ol', { class: 'heat' }, r.bars.map((v, i) => h('li', { class: v >= 90 ? 'g' : v >= 60 ? 'm' : 'b' }, h('b', {}, String(i + 1)), h('span', {}, `${v}%`))))),
    h('p', {}, r.finding && `Maestro 看到的重點：${r.finding}。`, weak.length ? `上課可以先看第 ${weak.slice(0, 4).join('、')} 小節。` : ''),
    h('p', { class: 'note' }, '數字來自學生自己的裝置。鏡頭看得出是哪根手指、什麼時候落下，看不出力度和音色，請以上課聽到的為準。'),
    h('p', {}, h('a', { class: 'btn', href: '/teacher/' }, '再出一份作業'))));
}
