import { h, W, H, clamp } from './util.js';
import { color, fontStack, chartColors } from './themes.js';
import { paraNodes, toText } from './rich.js';
import { shapePath, toD, roundRect, ell, slice } from './shapes.js';
import { iconD } from './icons.js';

export const assets = new Map(); // id -> data URL
let host; const cache = new Map();
export const clearFit = () => cache.clear();
export function textCSS(el, theme, size) {
  const head = !el.font || el.font === '@head';
  return { fontFamily: fontStack(theme, el.font || '@body'), fontSize: size + 'px', fontWeight: el.weight || (el.font === '@head' ? theme.hw : 400),
    lineHeight: el.lh || (el.font === '@head' ? 1.12 : 1.42), letterSpacing: (el.ls ?? (el.font === '@head' && head ? theme.hls : 0)) + 'em',
    color: color(theme, el.color || '@text'), textAlign: el.align || 'start', fontStyle: el.italic ? 'italic' : '', textDecoration: el.underline ? 'underline' : '' };
}
function textBox(el, theme, size) {
  return h('div', { class: 'tx' + (el.list ? ' list-' + el.list : ''), dir: el.dir || 'auto', style: textCSS(el, theme, size) }, paraNodes(el.paras, el.dir, (c) => color(theme, c)));
}
// Real height and overflow of a text at a given size, measured by the browser itself.
export function measure(el, theme, size = el.size, w = el.w) {
  host ||= document.body.appendChild(h('div', { class: 'measure', 'aria-hidden': 'true' }));
  const n = textBox(el, theme, size); n.style.width = w + 'px'; host.replaceChildren(n);
  return { h: n.offsetHeight, over: n.scrollWidth > Math.ceil(w) + 1 };
}
export const minSize = (el) => Math.max(11, Math.min(el.size, el.size * .5));
export function fitSize(el, theme) {
  if (!toText(el.paras).trim()) return el.size;
  if (el.fit === false) return el.size;
  const key = JSON.stringify([el.paras, el.w, el.h, el.size, el.font, el.weight, el.lh, el.ls, el.list, el.italic, theme.head, theme.body, theme.hw, theme.hls]);
  if (cache.has(key)) return cache.get(key);
  const ok = (s) => { const m = measure(el, theme, s); return !m.over && m.h <= el.h + 2; };
  let s = el.size;
  if (!ok(s)) { let lo = minSize(el), hi = el.size; for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; ok(m) ? lo = m : hi = m; } s = Math.floor(lo * 2) / 2; }
  if (cache.size > 4000) cache.clear();
  cache.set(key, s); return s;
}
// The area the words really cover, not the box around them.
export function textArea(e, theme) { const hh = measure(e, theme, fitSize(e, theme)).h, free = Math.max(0, e.h - hh); return { x: e.x, w: e.w, h: hh, y: e.y + (e.valign === 'middle' ? free / 2 : e.valign === 'bottom' ? free : 0) }; }
export const collide = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 8 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 8;
export function overflows(el, theme) { const m = measure(el, theme, fitSize(el, theme)); return m.over || m.h > el.h + 6; }

// ---------- Charts: one list of primitives feeds both the SVG and PowerPoint ----------
let cx; const tw = (t, s, f) => { cx ||= document.createElement('canvas').getContext('2d'); cx.font = `500 ${s}px ${f}`; return cx.measureText(t).width; };
const nice = (m) => { if (m <= 0) return 1; const p = 10 ** Math.floor(Math.log10(m)), r = m / p; return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => x >= r - 1e-9) * p; };
export function fmt(v, unit = '') {
  const a = Math.abs(v); let s = a >= 1e9 ? +(v / 1e9).toFixed(1) + 'B' : a >= 1e6 ? +(v / 1e6).toFixed(1) + 'M' : a >= 1e4 ? +(v / 1e3).toFixed(1) + 'K' : a >= 1000 ? v.toLocaleString('en-US') : String(+(+v).toFixed(2));
  unit = String(unit || '').trim(); if (!unit) return s;
  return /^[$€£¥₹]$/.test(unit) ? (v < 0 ? '-' : '') + unit + s.replace('-', '') : unit === '%' ? s + '%' : unit.length <= 3 ? s + ' ' + unit : s;
}
export function chartPrims(el, theme) {
  const c = el.chart, out = [], pal = chartColors(theme), ink = color(theme, el.color || '@text'), bgc = theme.bg;
  const soft = color(theme, el.soft || '@muted'), line = color(theme, el.line || '@line'), f = fontStack(theme, '@body');
  const S = c.series, L = c.labels, n = L.length, fs = clamp(Math.min(el.w / 40, el.h / 16), 11, 20);
  const text = (x, y, w, hh, t, o = {}) => out.push({ k: 'text', x, y, w, h: hh, t: String(t), size: o.size || fs, color: o.color || soft, align: o.align || 'center', weight: o.weight || 500 });
  const path = (cmds, o) => out.push({ k: 'path', cmds, ...o });
  if (!n || !S.length) { text(0, 0, el.w, el.h, 'Add chart data'); return out; }
  if (c.type === 'donut' || c.type === 'pie') {
    const vals = L.map((_, i) => Math.max(0, +S[0].values[i] || 0)), sum = vals.reduce((a, b) => a + b, 0) || 1;
    const side = el.w > el.h * 1.25, r = side ? Math.min(el.h / 2, el.w * .27) : Math.min(el.w / 2, el.h * .34), x0 = side ? r : el.w / 2, y0 = side ? el.h / 2 : r;
    let a = -Math.PI / 2;
    vals.forEach((v, i) => { const d = Math.min(v / sum, .9999) * Math.PI * 2; if (d > 0) path(slice(x0, y0, c.type === 'pie' ? 0 : r * .62, r, a, a + d), { fill: pal[i % 6], stroke: bgc, sw: 2 }); a += d; });
    const lx = side ? r * 2 + el.w * .07 : 0, lw = el.w - lx, rowH = Math.min(fs * 2.5, (side ? el.h : el.h - r * 2 - 20) / n), top = side ? (el.h - rowH * n) / 2 : r * 2 + 20;
    L.forEach((l, i) => { const y = top + i * rowH; path(ell(lx + 6, y + rowH / 2, 6, 6), { fill: pal[i % 6] }); text(lx + 22, y, lw - 22 - fs * 5, rowH, l, { align: 'left', color: ink }); text(lx + lw - fs * 5, y, fs * 5, rowH, fmt(vals[i], c.unit), { align: 'right', color: ink, weight: 700 }); });
    return out;
  }
  let top = 4;
  if (S.length > 1) { let x = 0; S.forEach((s, i) => { const w = tw(s.name || '', fs, f) + 34; if (x + w > el.w && x) { x = 0; top += fs * 1.8; } path(ell(x + 6, top + fs * .7, 5.5, 5.5), { fill: pal[i % 6] }); text(x + 18, top, w - 18, fs * 1.4, s.name || `Series ${i + 1}`, { align: 'left', color: ink }); x += w; }); top += fs * 2.4; }
  const all = S.flatMap((s) => L.map((_, i) => +s.values[i] || 0)), hi = nice(Math.max(0, ...all)), lo = Math.min(0, ...all) < 0 ? -nice(-Math.min(0, ...all)) : 0;
  const maxW = Math.max(...L.map((l) => tw(l, fs, f)));
  if (c.type === 'bar' ) { // horizontal bars, for long category names
    const lw = Math.min(maxW + 14, el.w * .38), vw = fs * 4.6, pw = el.w - lw - vw, rh = (el.h - top) / n, bw = Math.min(rh * .62, 46), z = lw + pw * (-lo / (hi - lo));
    L.forEach((l, i) => { const y = top + rh * i; text(0, y, lw - 12, rh, l, { align: 'right', color: ink });
      S.forEach((s, j) => { const v = +s.values[i] || 0, len = Math.abs(v) / (hi - lo) * pw, b = bw / S.length, yy = y + (rh - bw) / 2 + j * b; path(roundRect(v < 0 ? z - len : z, yy, Math.max(len, 1), b - (S.length > 1 ? 2 : 0), Math.min(4, theme.radius)), { fill: pal[j % 6] }); if (b >= fs * .8) text(v < 0 ? z + 6 : z + len + 8, yy, vw, b, fmt(v, c.unit), { align: 'left', color: ink, weight: 600 }); }); });
    path([['M', z, top], ['L', z, el.h]], { stroke: line, sw: 1.5 });
    return out;
  }
  const direct = c.type === 'column' && S.length === 1 && n <= 12, ticks = 4, axW = direct ? 0 : Math.max(tw(fmt(hi, c.unit), fs, f), tw(fmt(lo, c.unit), fs, f)) + 14;
  if (direct) top += fs * 1.6; else top += fs * .5;
  const bw = (el.w - axW) / n, lines = maxW > bw - 6 ? 2 : 1, bot = el.h - fs * (lines * 1.3 + .8), Y = (v) => bot - (v - lo) / (hi - lo) * (bot - top);
  if (!direct) for (let i = 0; i <= ticks; i++) { const v = lo + (hi - lo) * i / ticks, y = Y(v); path([['M', axW, y], ['L', el.w, y]], { stroke: line, sw: 1 }); text(0, y - fs * .7, axW - 10, fs * 1.4, fmt(v, c.unit), { align: 'right' }); }
  const every = Math.ceil((maxW * (lines === 2 ? .55 : 1)) / Math.max(bw - 4, 1));
  L.forEach((l, i) => { if (i % every === 0) text(axW + bw * i - (every > 1 ? bw * .4 : 0), bot + fs * .5, bw * (every > 1 ? 1.8 : 1), fs * lines * 1.3, l, { color: ink }); });
  if (c.type === 'column') {
    const gw = Math.min(bw * .68, 110 * Math.min(S.length, 3)), b = gw / S.length;
    L.forEach((_, i) => S.forEach((s, j) => { const v = +s.values[i] || 0, x = axW + bw * i + (bw - gw) / 2 + j * b, y0 = Y(Math.max(v, 0)), hh = Math.max(Math.abs(Y(v) - Y(0)), 1); path(roundRect(x, y0, b - (S.length > 1 ? 3 : 0), hh, Math.min(4, theme.radius, hh / 2)), { fill: pal[j % 6] }); if (direct) text(x - 30, v < 0 ? y0 + hh + 2 : y0 - fs * 1.6, b + 60, fs * 1.5, fmt(v, c.unit), { color: ink, weight: 700 }); }));
    path([['M', axW, Y(0)], ['L', el.w, Y(0)]], { stroke: line, sw: 1.5 });
  } else {
    S.forEach((s, j) => { const pts = L.map((_, i) => [axW + bw * (i + .5), Y(+s.values[i] || 0)]), d = pts.map(([x, y], i) => [i ? 'L' : 'M', x, y]);
      if (c.type === 'area' && n > 1) path([...d, ['L', pts[n - 1][0], Y(0)], ['L', pts[0][0], Y(0)], ['Z']], { fill: pal[j % 6], op: .18 });
      if (n > 1) path(d, { stroke: pal[j % 6], sw: 3.5 });
      pts.forEach(([x, y], i) => { if (n <= 14) path(ell(x, y, 5, 5), { fill: pal[j % 6], stroke: bgc, sw: 2 }); if (S.length === 1 && i === n - 1) text(x - 50, y - fs * 2, 100, fs * 1.5, fmt(+s.values[i] || 0, c.unit), { color: ink, weight: 700 }); }); });
  }
  return out;
}
const clip = (t, w, s, f) => { if (tw(t, s, f) <= w) return t; let a = t; while (a.length > 1 && tw(a + '…', s, f) > w) a = a.slice(0, -1); return a.trimEnd() + '…'; };
export function wrapLabel(p, f) {
  if (tw(p.t, p.size, f) <= p.w + 2 || p.h < p.size * 2.4) return [clip(p.t, p.w + 2, p.size, f)];
  const ws = p.t.split(' '); let a = ws.shift(); while (ws.length && tw(a + ' ' + ws[0], p.size, f) <= p.w) a += ' ' + ws.shift();
  return [clip(a, p.w + 2, p.size, f), ws.length ? clip(ws.join(' '), p.w + 2, p.size, f) : null].filter(Boolean);
}
function chartNode(el, theme) {
  const f = fontStack(theme, '@body');
  return h('svg', { viewBox: `0 0 ${el.w} ${el.h}`, width: '100%', height: '100%', role: 'img', 'aria-label': 'Chart: ' + el.chart.labels.join(', '), style: 'overflow:visible' }, chartPrims(el, theme).map((p) => {
    if (p.k === 'path') return h('path', { d: toD(p.cmds), fill: p.fill || 'none', stroke: p.stroke, 'stroke-width': p.sw, 'fill-opacity': p.op, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    const ls = wrapLabel(p, f), x = p.align === 'left' ? p.x : p.align === 'right' ? p.x + p.w : p.x + p.w / 2;
    return ls.map((t, i) => h('text', { x, y: p.y + (p.h >= p.size * 2.4 && p.align === 'center' ? p.size * (.7 + i * 1.25) : p.h / 2 + (i - (ls.length - 1) / 2) * p.size * 1.2), 'text-anchor': p.align === 'left' ? 'start' : p.align === 'right' ? 'end' : 'middle', 'dominant-baseline': 'central', direction: 'ltr', fill: p.color, 'font-size': p.size, 'font-weight': p.weight, 'font-family': f }, t));
  }));
}
// ---------- Tables ----------
export function tableLayout(el, theme) {
  const rows = el.table.rows, cols = Math.max(1, ...rows.map((r) => r.length));
  let size = el.size || 20; const need = (s) => rows.reduce((sum, r) => sum + Math.max(...Array.from({ length: cols }, (_, i) => measure({ paras: [[{ t: String(r[i] ?? '') || ' ' }]], font: '@body', weight: 600, lh: 1.3 }, theme, s, el.w / cols - 28).h + s * .9)), 0);
  while (size > 11 && need(size) > el.h) size -= 1;
  return { cols, size };
}
function tableNode(el, theme) {
  const { cols, size } = tableLayout(el, theme), ink = color(theme, el.color || '@text'), line = color(theme, '@line');
  return h('div', { class: 'tbl', dir: el.dir || 'auto', style: { gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))`, gridTemplateRows: `repeat(${el.table.rows.length}, auto)`, fontFamily: fontStack(theme, '@body'), fontSize: size + 'px', color: ink } },
    el.table.rows.flatMap((r, y) => Array.from({ length: cols }, (_, x) => { const hd = y === 0 && el.table.header !== false; return h('div', { class: 'td', dir: el.dir || 'auto', data: { r: y, c: x }, style: { padding: `0 ${14}px`, fontWeight: hd ? 700 : x === 0 ? 600 : 400, background: hd ? color(theme, '@accent') : 'transparent', color: hd ? theme.onAccent : ink, borderBottom: hd ? 'none' : `1.5px solid ${line}` } }, String(r[x] ?? '')); })));
}
// Quiet artwork that stands in wherever a picture has not been chosen yet.
export function artPrims(el, theme) {
  const { w, h: hh } = el, m = Math.min(w, hh), o = [{ k: 'path', cmds: roundRect(0, 0, w, hh, 0), fill: color(theme, '@accent/bg:22') }];
  const a = color(theme, '@accent'), b = color(theme, '@accent2'), s = color(theme, '@accent/bg:48');
  const r = m * .36; o.push({ k: 'path', cmds: ell(w * .5, hh * .46, r, r), fill: s });
  o.push({ k: 'path', cmds: [['M', 0, hh * .72], ['C', w * .25, hh * .56, w * .45, hh * .62, w * .62, hh * .74], ['C', w * .78, hh * .85, w * .9, hh * .8, w, hh * .7], ['L', w, hh], ['L', 0, hh], ['Z']], fill: a });
  o.push({ k: 'path', cmds: ell(w * .5 + r * .72, hh * .46 - r * .72, m * .07, m * .07), fill: b });
  return o;
}
const primSVG = (el, prims) => h('svg', { viewBox: `0 0 ${el.w} ${el.h}`, width: '100%', height: '100%', preserveAspectRatio: 'none' }, prims.map((p) => h('path', { d: toD(p.cmds), fill: p.fill })));
// ---------- Elements and slides ----------
export function renderEl(el, theme, mode) {
  const n = h('div', { class: `el el-${el.type}`, data: { id: el.id }, style: { left: el.x + 'px', top: el.y + 'px', width: el.w + 'px', height: el.h + 'px', opacity: el.opacity ?? 1, transform: el.rot ? `rotate(${el.rot}deg)` : '' } });
  if (el.type === 'text') {
    n.style.justifyContent = { middle: 'center', bottom: 'flex-end' }[el.valign] || 'flex-start';
    const t = textBox(el, theme, fitSize(el, theme)); n.append(t);
    if (mode === 'edit' && !toText(el.paras).trim()) { t.dataset.ph = 'Double-click to write'; }
  } else if (el.type === 'shape') {
    const line = el.shape === 'line', st = color(theme, el.stroke), sw = line ? el.sw || 2 : el.sw || 0;
    n.append(h('svg', { width: el.w, height: el.h, viewBox: `0 0 ${el.w} ${el.h}`, style: { overflow: 'visible', display: 'block', transform: el.flip ? 'scaleX(-1)' : '' } },
      h('path', { d: toD(shapePath(el)), fill: line ? 'none' : color(theme, el.fill || '@accent'), stroke: sw ? (st === 'none' ? color(theme, line ? el.fill || '@text' : '@text') : st) : 'none', 'stroke-width': sw, 'stroke-dasharray': el.dash ? `${sw * 3} ${sw * 2.5}` : null })));
  } else if (el.type === 'image') {
    n.style.borderRadius = (el.radius || 0) + 'px'; n.style.overflow = 'hidden';
    const src = assets.get(el.src);
    if (src) n.append(h('img', { src, alt: el.alt || '', draggable: 'false', style: { objectFit: el.cover === false ? 'contain' : 'cover', objectPosition: `${el.px ?? 50}% ${el.py ?? 50}%` } }));
    else { n.append(primSVG(el, artPrims(el, theme))); if (mode === 'edit') n.append(h('div', { class: 'img-hint' }, 'Double-click or drop a picture')); }
  } else if (el.type === 'icon') {
    n.append(h('svg', { viewBox: '0 0 24 24', width: '100%', height: '100%' }, h('path', { d: iconD(el.icon), fill: 'none', stroke: color(theme, el.color || '@accent'), 'stroke-width': el.sw || 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })));
  } else if (el.type === 'chart') n.append(chartNode(el, theme));
  else if (el.type === 'table') n.append(tableNode(el, theme));
  return n;
}
export function footerEls(slide, deck, index) {
  if (['cover', 'section', 'closing'].includes(slide.layout) || slide.noFooter) return [];
  const f = deck.footer || {}, dark = slide.scheme === 'accent', col = dark ? '@onAccent/accent:78' : '@muted', out = [];
  const mk = (t, align) => ({ id: 'footer-' + align, type: 'text', x: align === 'end' ? W - 180 : 80, y: H - 44, w: align === 'end' ? 100 : 700, h: 22, size: 14, color: col, align, dir: 'ltr', valign: 'middle', paras: [[{ t }]] });
  if (f.num) out.push(mk(String(index + 1), 'end')); if (f.text) out.push(mk(f.text, 'start'));
  return out;
}
export function renderSlide(slide, deck, index, mode = 'show') {
  const theme = deck.theme;
  const s = h('div', { class: 'slide', style: { width: W + 'px', height: H + 'px', background: color(theme, slide.bg || '@bg') } });
  const img = slide.bgImage && assets.get(slide.bgImage);
  if (img) s.append(h('div', { class: 'bgimg', style: { backgroundImage: `url("${img}")` } }), h('div', { class: 'bgimg', style: { background: color(theme, slide.bg || '@bg'), opacity: slide.bgDim ?? .55 } }));
  for (const e of slide.elements) s.append(renderEl(e, theme, mode));
  for (const e of footerEls(slide, deck, index)) { const n = renderEl(e, theme, mode); n.classList.add('foot'); s.append(n); }
  return s;
}
export function thumb(slide, deck, index, width) {
  const s = renderSlide(slide, deck, index, 'thumb'); s.style.transform = `scale(${width / W})`;
  return h('div', { class: 'thumb', inert: true, style: { width: width + 'px', height: width * H / W + 'px' } }, s);
}
