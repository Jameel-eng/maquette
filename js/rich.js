// Rich text is stored as paragraphs of runs: [[{t,b,i,u,c}], ...]. Nothing is ever stored as HTML.
import { h } from './util.js';
export function toParas(str) {
  return String(str ?? '').replace(/\r/g, '').split('\n').map((line) => {
    const runs = [];
    line.split(/(\*\*[^*]+\*\*)/).forEach((s) => { if (!s) return; const b = /^\*\*[^*]+\*\*$/.test(s); runs.push(b ? { t: s.slice(2, -2), b: 1 } : { t: s }); });
    return runs;
  });
}
export const toText = (paras, marks) => (paras || []).map((p) => p.map((r) => (marks && r.b && r.t.trim() ? `**${r.t}**` : r.t)).join('')).join('\n');
export function runStyle(r, colorOf) {
  const s = {};
  if (r.b) s.fontWeight = 700; if (r.i) s.fontStyle = 'italic'; if (r.u) s.textDecoration = 'underline'; if (r.c) s.color = colorOf ? colorOf(r.c) : r.c;
  return s;
}
export function paraNodes(paras, dir, colorOf) {
  return (paras?.length ? paras : [[]]).map((p) => h('div', { class: 'p', dir: dir || 'auto' },
    p.length ? p.map((r) => h('span', { style: runStyle(r, colorOf), data: r.c ? { c: r.c } : {} }, r.t)) : h('br')));
}
const BLOCK = new Set(['DIV', 'P', 'LI', 'UL', 'OL']);
const toHex = (c) => { const m = String(c).match(/rgba?\((\d+), ?(\d+), ?(\d+)/); return m ? '#' + m.slice(1, 4).map((v) => (+v).toString(16).padStart(2, '0')).join('') : c; };
export function fromDOM(root) {
  const out = []; let cur = null, fresh = false;
  const start = () => { cur = []; out.push(cur); };
  const walk = (node, m) => {
    for (const n of node.childNodes) {
      if (n.nodeType === 3) {
        const t = n.data.replace(/\u200b/g, '').replace(/\u00a0/g, ' ');
        if (!t) continue;
        if (!cur || fresh) { start(); fresh = false; }
        const last = cur[cur.length - 1];
        if (last && last.b === m.b && last.i === m.i && last.u === m.u && last.c === m.c) last.t += t; else cur.push({ t, ...m });
      } else if (n.nodeName === 'BR') {
        if (n.nextSibling || !BLOCK.has(node.nodeName)) { if (!cur || fresh) { start(); fresh = false; } if (n.nextSibling) start(); }
      } else if (BLOCK.has(n.nodeName)) { start(); fresh = false; walk(n, m); fresh = true; }
      else {
        const k = { ...m }, s = n.style || {};
        if (/^(B|STRONG)$/.test(n.nodeName) || +s.fontWeight >= 600 || s.fontWeight === 'bold') k.b = 1; else if (s.fontWeight === '400' || s.fontWeight === 'normal') delete k.b;
        if (/^(I|EM)$/.test(n.nodeName) || s.fontStyle === 'italic') k.i = 1;
        if (n.nodeName === 'U' || /underline/.test(s.textDecoration + s.textDecorationLine)) k.u = 1;
        if (n.dataset?.c) k.c = n.dataset.c; else if (n.nodeName === 'FONT' && n.color) k.c = n.color; else if (s.color) k.c = toHex(s.color);
        walk(n, k);
      }
    }
  };
  walk(root, {});
  while (out.length > 1 && !out[out.length - 1].length) out.pop();
  return out.length ? out : [[]];
}
