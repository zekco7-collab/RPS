// 화면 조각을 만드는 작은 도우미
import {ICONS, FACES} from './atlas.js';
import {handCanvas} from '../view/textures.js';

/** h('div.a.b', {onclick, style: {...}}, 자식...) — 문자열 자식은 항상 글자로만 넣는다 */
export function h(sel, props, ...kids) {
  const [tag, ...cls] = sel.split('.'), e = document.createElement(tag || 'div'); if (cls.length) e.className = cls.join(' ');
  if (props != null && (typeof props !== 'object' || props.nodeType || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const k in props || {}) {
    const v = props[k]; if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') for (const s in v) s.startsWith('--') ? e.style.setProperty(s, v[s]) : e.style[s] = v[s];
    else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter(k => k != null && k !== false).map(k => k.nodeType ? k : document.createTextNode(k))); return e;
}
export const icon = (id, cls = '') => { const i = ICONS[id] || 0; return h('i.ic' + (cls && '.' + cls), {'aria-hidden': 'true', style: {'--x': i % 8 / 7 * 100 + '%', '--y': Math.floor(i / 8) / 3 * 100 + '%'}}); };
export const face = (id, cls = '') => { const i = FACES[id] || 0; return h('i.face' + (cls && '.' + cls), {'aria-hidden': 'true', style: {'--x': i % 5 / 4 * 100 + '%', '--y': Math.floor(i / 5) / 2 * 100 + '%'}}); };
export const hand = (a, cls = '') => h(`i.tok.a${a}` + (cls && '.' + cls), {role: 'img', 'aria-label': ['묵', '찌', '빠'][a]});
export function initHands() { [0, 1, 2].forEach(a => document.documentElement.style.setProperty('--h' + a, `url(${handCanvas(a, '#1d1016', '#fff1d8').toDataURL()})`)); }
export const btn = (label, onclick, cls = '', more = {}) => h('button.btn' + (cls && '.' + cls), {type: 'button', onclick, ...more}, label);
/** 문장 속 {묵}{찌}{빠}를 손 그림으로 바꾼다 */
export const rich = s => s.split(/(\{[묵찌빠]\})/).map(p => /^\{.\}$/.test(p) ? hand('묵찌빠'.indexOf(p[1]), 'in') : p);
export const num = n => Math.round(n).toLocaleString('ko-KR');
