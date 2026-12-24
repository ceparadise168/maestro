/** dom.js — 極簡的 DOM 小工具。文字一律走 textContent，不拼 HTML 字串。 */
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  setProps(el, props);
  append(el, kids);
  return el;
}
export function svg(tag, props = {}, ...kids) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  setProps(el, props);
  append(el, kids);
  return el;
}
function setProps(el, props) {
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.setAttribute('class', v);
    else if (k === 'value' || k === 'checked' || k === 'hidden' || k === 'disabled') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
}
function append(el, kids) {
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k);
}
export const mount = (root, ...kids) => { root.replaceChildren(); append(root, kids); };
export const out = (href, ...kids) => h('a', { href, target: '_blank', rel: 'noopener' }, kids);
/** 黏土小怪圖片。旁邊一定有文字或指號，所以 alt 留空。 */
export const creature = (finger, { sing = false, flip = false } = {}) => h('img', { class: `mon${sing ? ' sing' : ''}${flip ? ' flip' : ''}`, src: `/clay/${finger}${sing ? '-sing' : ''}.webp`, alt: '', width: 384, height: 384, draggable: 'false' });
