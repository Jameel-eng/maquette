// Turns structured content into placed, measured elements. Every position below comes from real text measurements.
import { W, H, uid, clamp, isRTL, clone } from './util.js';
import { toParas, toText } from './rich.js';
import { measure, fitSize, overflows, textArea, collide } from './render.js';
import { ICONS } from './icons.js';

export const LAYOUTS = {
  cover: 'Cover', agenda: 'Agenda', section: 'Section', statement: 'Big idea', text: 'Text', bullets: 'Key points', cards: 'Cards', steps: 'Steps', timeline: 'Timeline',
  stats: 'Numbers', chart: 'Chart', compare: 'Compare', table: 'Table', quote: 'Quote', image: 'Picture', closing: 'Closing', blank: 'Blank',
};
const SCHEME = {
  base: { bg: '@bg', ink: '@text', soft: '@muted', acc: '@accentInk', line: '@line', surf: '@surface', d1: '@accent', d2: '@accent2', d3: '@accent/bg:28' },
  accent: { bg: '@accent', ink: '@onAccent', soft: '@onAccent/accent:80', acc: '@onAccent', line: '@onAccent/accent:35', surf: '@onAccent/accent:12', d1: '@onAccent/accent:18', d2: '@accent2', d3: '@onAccent/accent:30' },
};
export const emptyContent = (layout = 'bullets') => ({ layout, kicker: '', title: '', subtitle: '', body: '', items: [], chart: null, table: null, image: '', notes: '' });

// ---------- Make any incoming content safe and complete ----------
const str = (v, n = 600) => String(v ?? '').replace(/\s+\n/g, '\n').trim().slice(0, n);
export function normalize(raw) {
  const c = emptyContent(), r = raw || {}; let lay = String(r.layout || '').toLowerCase().trim(); c.layout = LAYOUTS[lay] ? lay : 'bullets';
  for (const k of ['kicker', 'title', 'subtitle']) c[k] = str(r[k], 240).replace(/\n+/g, ' ');
  c.body = str(r.body, 1200); c.notes = str(r.notes, 4000); c.image = str(r.image, 300);
  c.items = (Array.isArray(r.items) ? r.items : []).map((i) => (typeof i === 'string' ? { title: i } : i || {})).map((i) => ({ title: str(i.title, 160), text: str(i.text, 500), value: str(i.value, 40), icon: ICONS[String(i.icon || '').toLowerCase()] ? String(i.icon).toLowerCase() : '' })).filter((i) => i.title || i.text || i.value).slice(0, 8);
  if (r.chart && Array.isArray(r.chart.labels) && Array.isArray(r.chart.series)) {
    const num = (v) => { const x = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^\d.eE-]/g, '')); return Number.isFinite(x) ? x : 0; };
    const labels = r.chart.labels.map((l) => str(l, 60)).slice(0, 24), t = String(r.chart.type || '').toLowerCase();
    const series = r.chart.series.filter((s) => s && Array.isArray(s.values) && s.values.length).slice(0, 5).map((s) => ({ name: str(s.name, 60), values: labels.map((_, i) => num(s.values[i])) }));
    if (labels.length && series.length) c.chart = { type: ['column', 'bar', 'line', 'area', 'donut', 'pie'].includes(t) ? t : 'column', unit: str(r.chart.unit, 12), labels, series };
  }
  const rows = r.table && (Array.isArray(r.table) ? r.table : r.table.rows);
  if (Array.isArray(rows) && rows.length) { const t = rows.filter(Array.isArray).slice(0, 10).map((x) => x.slice(0, 7).map((v) => str(v, 160))); const n = Math.max(0, ...t.map((x) => x.length)); if (n && t.length > 1) c.table = { header: true, rows: t.map((x) => Array.from({ length: n }, (_, i) => x[i] || '')) }; }
  // A layout that lacks what it needs falls back to one that works.
  const need = { agenda: 2, cards: 2, steps: 2, timeline: 2, stats: 1, compare: 2, bullets: 1 }[c.layout];
  if (c.layout === 'chart' && !c.chart) c.layout = c.items.length ? 'bullets' : c.body ? 'text' : 'statement';
  else if (c.layout === 'table' && !c.table) c.layout = c.items.length ? 'bullets' : c.body ? 'text' : 'statement';
  else if (c.layout === 'quote' && !c.body) { c.body = c.title; c.title = ''; }
  else if (need > c.items.length) c.layout = c.items.length ? 'bullets' : c.body ? 'text' : 'statement';
  if (c.layout === 'stats' && !c.items.some((i) => i.value)) c.layout = 'cards', c.items.length < 2 && (c.layout = 'bullets');
  if (c.layout === 'cards' || c.layout === 'timeline' || c.layout === 'steps') c.items = c.items.slice(0, 6);
  if (c.layout === 'stats') c.items = c.items.slice(0, 4);
  if (c.layout === 'compare') c.items = c.items.slice(0, 2);
  return c;
}
export function options(c) {
  const n = c.items.length, o = [];
  if (n) o.push('bullets'); if (n >= 2) o.push('cards', 'agenda'); if (n >= 2 && n <= 6) o.push('steps', 'timeline'); if (n === 2) o.push('compare');
  if (c.items.some((i) => i.value) && n <= 4) o.push('stats'); if (c.chart) o.push('chart'); if (c.table) o.push('table');
  if (c.body && !n) o.push('text', 'statement', 'quote'); o.push('image');
  return [...new Set(o)];
}
// ---------- Motifs: each theme's signature artwork, built from ordinary editable shapes ----------
function motif(name, p, big) {
  const s = (shape, x, y, w, h, fill, o = {}) => ({ id: uid(), type: 'shape', shape, x, y, w, h, fill, deco: 1, ...o });
  const k = big ? 1 : .72, X = (v) => W - (W - v) * k, Y = (v) => H - (H - v) * k, Z = (v) => v * k;
  const S = (shape, x, y, w, h, f, o) => s(shape, X(x), Y(y), Z(w), Z(h), f, o);
  switch (name) {
    case 'orbits': return [S('ring', 820, 90, 560, 560, p.d3, { thick: .012 }), S('ring', 910, 180, 380, 380, p.d3, { thick: .02 }), S('ellipse', 1000, 270, 200, 200, p.d1), S('ellipse', 884, 178, 58, 58, p.d2)];
    case 'horizon': return [S('half', 780, 400, 640, 320, p.d3), S('half', 880, 500, 440, 220, p.d1), S('ellipse', 1060, 190, 80, 80, p.d2)];
    case 'rule': return [S('rect', 860, 0, 420, 300, p.d1), S('ellipse', 860, 300, 420, 420, p.d2)].map((e) => (big ? e : { ...e }));
    case 'arches': return [S('arch', 830, 250, 210, 470, p.d3), S('arch', 1040, 120, 240, 600, p.d1), S('ellipse', 1110, 200, 100, 100, p.d2)];
    case 'columns': return [.28, .46, .38, .64, .82].map((v, i) => S('rect', 850 + i * 86, 720 - 620 * v, 62, 620 * v, i === 3 ? p.d2 : i % 2 ? p.d3 : p.d1));
    case 'tiles': { const u = 180, t = []; const g = [['quarter', p.d1], ['ellipse', p.d2], ['rect', p.d3], ['quarter', p.d3], ['half', p.d1], ['ellipse', p.d1], ['quarter', p.d2], ['rect', p.d1]];
      g.forEach(([sh, f], i) => { const c = i % 2, r = i >> 1; t.push(S(sh, 920 + c * u, r * u, u, u, f, { flip: r % 2 ? 1 : 0 })); }); return t; }
    case 'dots': return [S('dots', 800, 60, 420, 490, p.d3), S('ellipse', 940, 330, 260, 260, p.d1), S('ellipse', 1150, 270, 84, 84, p.d2)];
  }
  return [];
}
// ---------- Layout ----------
// Crowded slides are planned again at a tighter scale until every text fits and none touch.
export function build(c, theme, deckOpts = {}) {
  let r; for (const q of [1, .9, .8, .7, .6, .5]) { r = plan(c, theme, deckOpts, q); const t = r.elements.filter((e) => e.type === 'text'); if (t.some((e) => overflows(e, theme))) continue; const a = t.map((e) => textArea(e, theme)); if (!a.some((x, i) => a.slice(i + 1).some((y) => collide(x, y)))) break; }
  return r;
}
function plan(c, theme, deckOpts, q) {
  const els = [], lay = c.layout, scheme = ['section', 'closing'].includes(lay) ? 'accent' : lay === 'cover' ? theme.cover : c.scheme || 'base', p = SCHEME[scheme];
  const T = (bind, text, o) => { const m = bind.match(/^items\.(\d+)/); const e = { id: uid(), type: 'text', bind, font: '@body', size: 20, color: p.ink, paras: toParas(text), ...(m ? { item: +m[1] } : {}), ...o }; e.size *= bind === 'title' ? Math.max(q, .66) : q; e.h ??= measure(e, theme).h + 2; return e; };
  const add = (...e) => { els.push(...e.flat().filter(Boolean)); return e[0]; };
  const S = (shape, x, y, w, h, fill, o = {}) => ({ id: uid(), type: 'shape', shape, x, y, w, h, fill, deco: 1, ...o });
  const cap = (e, max) => { e.h = Math.min(e.h, max); return e; };
  const even = (list) => { const s = Math.min(...list.map((e) => fitSize(e, theme))); list.forEach((e) => { e.size = s; }); return s; };
  const I = c.items, n = I.length, M = 80, CW = W - M * 2, BOT = H - 76, R = theme.radius;
  const head = (w = CW, max = 124, size = 48) => {
    let y = 60;
    if (c.kicker) { add(T('kicker', c.kicker, { x: M, y, w, h: 26, size: 17, color: p.acc, weight: 600 })); y += 34; }
    if (c.title) { const t = add(cap(T('title', c.title, { x: M, y, w, size, font: '@head' }), max)); y += t.h; }
    if (c.subtitle) { const t = add(cap(T('subtitle', c.subtitle, { x: M, y: y + 10, w: Math.min(w, 900), size: 20, color: p.soft }), 60)); y += t.h + 10; }
    return y + (y > 60 ? 36 : 0);
  };
  const list = (x, y0, w, bottom, numbered) => { // ruled rows, evenly spaced
    const pad = 16, nx = numbered ? 64 : 0, has = I.some((i) => i.text), av = (bottom - y0) / n;
    const ts = I.map((it, i) => it.title ? T(`items.${i}.title`, it.title, { x: x + nx, w: w - nx, size: 30, weight: 600, font: '@body', lh: 1.25 }) : null), bs = I.map((it, i) => it.text ? T(`items.${i}.text`, it.text, { x: x + nx, w: w - nx, size: 22, color: p.soft }) : null);
    let k = 1; const row = (i) => (ts[i]?.h || 0) + (bs[i]?.h || 0) + (ts[i] && bs[i] ? 4 : 0);
    const re = () => [...ts, ...bs].forEach((e) => { if (e) { e.h = measure(e, theme, e.size).h + 2; } });
    while (k > .5 && I.reduce((s, _, i) => s + row(i) + pad * 2, 0) > bottom - y0) { k -= .05; ts.forEach((e) => e && (e.size = Math.round(30 * k * 2) / 2)); bs.forEach((e) => e && (e.size = Math.round(22 * k * 2) / 2)); re(); }
    const total = I.reduce((s, _, i) => s + row(i) + pad * 2, 0), extra = clamp((bottom - y0 - total) / n, 0, 56); let y = y0;
    I.forEach((_, i) => { const hh = row(i) + pad * 2 + extra; add(S('rect', x, y, w, 1.5, p.line, { item: i })); const ty = y + pad + extra / 2;
      if (numbered) add({ ...T(`n${i}`, String(i + 1), { x, y: ty, w: 44, size: 28, color: p.acc, font: '@head', lh: 1.25 }), bind: undefined, item: i });
      if (ts[i]) { ts[i].y = ty; add(ts[i]); } if (bs[i]) { bs[i].y = ty + (ts[i] ? ts[i].h + 4 : 0); add(bs[i]); } y += hh; });
    return av;
  };
  if (lay === 'cover' || lay === 'closing' || lay === 'section') {
    add(motif(theme.motif, p, lay === 'cover'));
    const w = lay === 'cover' ? 690 : 760, sz = { cover: 78, closing: 66, section: 62 }[lay];
    const t = cap(T('title', c.title || 'Untitled', { x: M, w, size: sz, font: '@head', lh: 1.04 }), 330), sub = c.subtitle || (lay !== 'cover' ? c.body : ''), bind = c.subtitle ? 'subtitle' : 'body';
    const s = sub ? cap(T(bind, sub, { x: M, w: Math.min(w, 600), size: 24, color: p.soft, lh: 1.4 }), 140) : null;
    const total = t.h + (s ? s.h + 24 : 0); let y = lay === 'cover' ? H - 84 - total : Math.max(120, (H - total) / 2);
    if (lay !== 'cover' && c.kicker) add(T('kicker', c.kicker, { x: M, y: y - 44, w, h: 28, size: 20, color: p.acc, weight: 600 }));
    if (lay === 'cover' && c.kicker) add(T('kicker', c.kicker, { x: M, y: 76, w, h: 28, size: 20, color: p.acc, weight: 600 }));
    t.y = y; add(t); if (s) { s.y = y + t.h + 24; add(s); }
  } else if (lay === 'statement') {
    const t = cap(T('title', c.title || c.body, { x: M, w: 1040, size: 64, font: '@head', lh: 1.1 }), 400), b = c.title && c.body ? cap(T('body', c.body, { x: M, w: 780, size: 24, color: p.soft }), 150) : null;
    if (!c.title) t.bind = 'body';
    const y = (H - t.h - (b ? b.h + 30 : 0)) / 2; t.y = y; add(S('rect', M, y - 46, 72, 6, p.d2)); add(t); if (b) { b.y = y + t.h + 30; add(b); }
    if (c.kicker) add(T('kicker', c.kicker, { x: M, y: 60, w: CW, h: 26, size: 17, color: p.acc, weight: 600 }));
  } else if (lay === 'text') {
    const y = head(); const b = T('body', c.body, { x: M, y, w: 900, size: 26, lh: 1.5 }); b.h = BOT - y; add(b);
  } else if (lay === 'bullets' || lay === 'agenda') {
    const lw = 360, x = M + lw + 80; let y = 60;
    if (c.kicker) { add(T('kicker', c.kicker, { x: M, y, w: lw, h: 26, size: 17, color: p.acc, weight: 600 })); y += 38; }
    const t = add(cap(T('title', c.title || (lay === 'agenda' ? 'Agenda' : ''), { x: M, y, w: lw, size: 44, font: '@head' }), 340)); y += t.h + 20;
    const sub = c.subtitle || c.body; if (sub) add(T(c.subtitle ? 'subtitle' : 'body', sub, { x: M, y, w: lw, size: 19, color: p.soft, h: Math.max(60, BOT - y) }));
    list(x, 64, W - M - x, BOT, lay === 'agenda');
  } else if (lay === 'cards') {
    const y = head(), cols = n <= 3 ? n : n === 4 ? 2 : 3, rows = Math.ceil(n / cols), g = 20, w = (CW - g * (cols - 1)) / cols, availH = BOT - y, hh = Math.min((availH - g * (rows - 1)) / rows, q < 1 ? 600 : rows === 1 ? 380 : 260), pad = rows > 1 ? 24 : 30, icons = I.every((i) => i.icon);
    const ts = [], bs = [];
    I.forEach((it, i) => { const X = M + (i % cols) * (w + g), Y = y + Math.floor(i / cols) * (hh + g); add(S('rect', X, Y, w, hh, p.surf, { radius: R, item: i })); let cy = Y + pad; const side = rows > 1 && icons, ix = side ? 52 : 0, iw = w - pad * 2 - ix;
      if (icons) { add({ id: uid(), type: 'icon', bind: `items.${i}.icon`, item: i, icon: it.icon, x: X + pad, y: cy, w: side ? 34 : 44, h: side ? 34 : 44, color: p.acc }); if (!side) cy += 44 + (q < 1 ? 16 : Math.max(24, Math.min(70, hh - 310))); }
      if (it.value) { const v = add(T(`items.${i}.value`, it.value, { x: X + pad + ix, y: cy, w: iw, h: 40, size: 30, color: p.acc, font: '@head' })); cy += v.h + 6; }
      const t = it.title ? add(cap(T(`items.${i}.title`, it.title, { x: X + pad + ix, y: cy, w: iw, size: rows > 1 ? 24 : 28, weight: 600, lh: 1.22 }), hh * .42)) : null; if (t) { ts.push(t); cy += t.h + 8; }
      if (it.text) bs.push(add(T(`items.${i}.text`, it.text, { x: X + pad + ix, y: cy, w: iw, h: Math.max(30, Y + hh - pad + 8 - cy), size: rows > 1 ? 18 : 21, color: p.soft }))); });
    if (ts.length) even(ts); if (bs.length) even(bs);
  } else if (lay === 'steps' || lay === 'timeline') {
    const y = head(), g = 28, w = (CW - g * (n - 1)) / n, time = lay === 'timeline', A = n <= 3 ? 30 : n === 4 ? 26 : 22, B = n <= 3 ? 22 : n === 4 ? 20 : 17, mid = y + Math.max(20, (BOT - y - 330) * .4 * (q < 1 ? 0 : 1)) + (time ? 60 : 0), ts = [], bs = [], vs = [];
    if (time) add(S('rect', M, mid + 8, CW, 2, p.line));
    I.forEach((it, i) => { const X = M + i * (w + g); let cy;
      if (time) { if (it.value || !it.title) vs.push(add(T(`items.${i}.value`, it.value || String(i + 1), { x: X, y: mid - 52, w, h: 40, size: 28, color: p.acc, font: '@head', valign: 'bottom' }))); add(S('ellipse', X, mid, 18, 18, i === n - 1 ? p.d2 : p.d1, { item: i })); cy = mid + 44; }
      else { add({ ...T(`n${i}`, String(i + 1), { x: X, y: mid, w: 70, size: 60, color: p.acc, font: '@head', lh: 1 }), bind: undefined, item: i }); if (i < n - 1) add(S('rect', X + 76, mid + 32, w + g - 92, 2, p.line, { item: i + 1 })); cy = mid + 92; }
      const t = it.title ? add(cap(T(`items.${i}.title`, it.title, { x: X, y: cy, w, size: A, weight: 600, lh: 1.22 }), 110)) : null; if (t) { ts.push(t); cy += t.h + 10; }
      if (it.text) bs.push(add(T(`items.${i}.text`, it.text, { x: X, y: cy, w, h: BOT - cy, size: B, color: p.soft }))); });
    if (vs.length) even(vs); if (ts.length) even(ts); if (bs.length) even(bs);
  } else if (lay === 'stats') {
    const y = head(), v = [], ts = [], bs = [];
    if (n === 1) { const it = I[0]; add(T('items.0.value', it.value, { x: M, y: y, w: 640, h: BOT - y, size: 190, font: '@head', color: p.acc, lh: 1, valign: 'middle' })); const t = T('items.0.title', it.title, { x: 780, w: 420, size: 30, weight: 600, lh: 1.25 }), b = it.text || c.body ? T(it.text ? 'items.0.text' : 'body', it.text || c.body, { x: 780, w: 420, size: 20, color: p.soft }) : null; cap(t, 160); if (b) cap(b, 260); const tot = t.h + (b ? b.h + 14 : 0); t.y = y + (BOT - y - tot) / 2; add(t); if (b) { b.y = t.y + t.h + 14; add(b); } }
    else { const g = 40, w = (CW - g * (n - 1)) / n, top = y + Math.max(0, (BOT - y - 330) * .45 * (q < 1 ? 0 : 1));
      I.forEach((it, i) => { const X = M + i * (w + g); add(S('rect', X, top, w, 3, i ? p.line : p.d1, { item: i })); v.push(add(T(`items.${i}.value`, it.value || '–', { x: X, y: top + 28, w, h: 100, size: n === 4 ? 70 : 88, font: '@head', color: p.acc, lh: 1.05, valign: 'bottom' }))); const t = add(cap(T(`items.${i}.title`, it.title, { x: X, y: top + 146, w, size: n === 4 ? 24 : 28, weight: 600, lh: 1.25 }), 100)); ts.push(t); if (it.text) bs.push(add(T(`items.${i}.text`, it.text, { x: X, y: t.y + t.h + 10, w, h: BOT - t.y - t.h - 10, size: n === 4 ? 19 : 21, color: p.soft }))); });
      even(v); even(ts); if (bs.length) even(bs); }
  } else if (lay === 'chart') {
    const y = head(), side = c.body || n, w = side ? 760 : CW;
    add({ id: uid(), type: 'chart', bind: 'chart', chart: clone(c.chart), x: M, y, w, h: BOT - y, color: p.ink, soft: p.soft, line: p.line });
    if (side) { const x = M + w + 60, sw = W - M - x; add(S('rect', x, y, 48, 5, p.d2)); if (c.body) add(T('body', c.body, { x, y: y + 28, w: sw, h: n ? 170 : BOT - y - 28, size: 22, lh: 1.45 })); if (n) { const h0 = y + (c.body ? 215 : 28), each = (BOT - h0) / Math.min(n, 4); const l = I.slice(0, 4).map((it, i) => add(T(`items.${i}.${it.title ? 'title' : 'text'}`, it.title || it.text, { x, y: h0 + i * each, w: sw, h: each - 8, size: 18, color: p.soft }))); even(l); } }
  } else if (lay === 'table') {
    const y = head(); add({ id: uid(), type: 'table', bind: 'table', table: clone(c.table), x: M, y, w: CW, h: Math.min(BOT - y, 64 * c.table.rows.length + 10), size: 21, color: p.ink });
  } else if (lay === 'compare') {
    const y = head(), g = 24, w = (CW - g) / 2, hh = BOT - y, ts = [], bs = [];
    I.slice(0, 2).forEach((it, i) => { const X = M + i * (w + g), on = i === 1 && scheme === 'base'; add(S('rect', X, y, w, hh, on ? '@accent' : p.surf, { radius: R, item: i })); let cy = y + 36; const ink = on ? '@onAccent' : p.ink;
      if (it.value) { add(T(`items.${i}.value`, it.value, { x: X + 36, y: cy, w: w - 72, h: 58, size: 48, font: '@head', color: on ? ink : p.acc, lh: 1.1 })); cy += 72; }
      const t = add(cap(T(`items.${i}.title`, it.title, { x: X + 36, y: cy, w: w - 72, size: 34, font: '@head', color: ink }), 90)); ts.push(t); cy += t.h + 18;
      if (it.text) bs.push(add(T(`items.${i}.text`, it.text.replace(/^[-•*]\s*/gm, ''), { x: X + 36, y: cy, w: w - 72, h: y + hh - 30 - cy, size: 24, color: on ? '@onAccent' : p.soft, list: it.text.includes('\n') ? 'bullet' : undefined, lh: 1.45 }))); });
    even(ts); if (bs.length) even(bs);
  } else if (lay === 'quote') {
    const q = cap(T('body', c.body, { x: 200, w: 920, size: 48, font: '@head', lh: 1.24 }), 400), by = c.subtitle || c.title ? T(c.subtitle ? 'subtitle' : 'title', c.subtitle || c.title, { x: 200, w: 920, size: 20, color: p.soft, weight: 500, h: 34 }) : null;
    const y = (H - q.h - (by ? 66 : 0)) / 2; q.y = y; add({ ...T('mark', '“', { x: M, y: y - 22, w: 100, h: 140, size: 150, font: '@head', color: p.acc, lh: 1 }), bind: undefined, deco: 1 }); add(q); if (by) { by.y = y + q.h + 32; add(by); }
  } else if (lay === 'image') {
    add({ id: uid(), type: 'image', bind: 'image', x: 680, y: 0, w: 600, h: H, alt: c.image, cover: true });
    const w = 520, t = cap(T('title', c.title, { x: M, w, size: 46, font: '@head' }), 250), body = c.body || I.map((i) => [i.title, i.text].filter(Boolean).join(': ')).join('\n') || c.subtitle;
    const b = body ? T(c.body ? 'body' : c.items.length ? 'list' : 'subtitle', body, { x: M, w, size: 21, color: p.soft, list: !c.body && n > 1 ? 'bullet' : undefined, lh: 1.5 }) : null; if (b) cap(b, 560 - t.h);
    if (b?.bind === 'list') b.bind = undefined;
    const tot = t.h + (b ? b.h + 24 : 0), y = Math.max(100, (H - tot) / 2); if (c.kicker) add(T('kicker', c.kicker, { x: M, y: y - 40, w, h: 26, size: 17, color: p.acc, weight: 600 })); t.y = y; add(t); if (b) { b.y = y + t.h + 24; add(b); }
  } else if (c.title) head();
  const out = els.filter((e) => e.type !== 'text' || toText(e.paras).trim());
  out.forEach((e) => { for (const k of ['x', 'y', 'w', 'h']) e[k] = Math.round(e[k] * 10) / 10; if (e.bind == null) delete e.bind; });
  if (deckOpts.rtl ?? isRTL(c.title + c.body + c.kicker + I.map((i) => i.title).join(''))) out.forEach((e) => { e.x = Math.round((W - e.x - e.w) * 10) / 10; if (e.type === 'shape') e.flip = e.flip ? 0 : 1; if (e.type === 'text' || e.type === 'table') e.dir = 'rtl'; });
  return { bg: p.bg, scheme, elements: out };
}
export function makeSlide(content, deck) {
  const c = normalize(content), b = build(c, deck.theme, { rtl: deck.rtl });
  return { id: uid(), layout: c.layout, content: c, notes: c.notes, transition: '', ...b };
}
// Re-flow a slide from its content. Anything the user added themselves is kept.
export function relayout(slide, deck, layout) {
  const c = slide.content || emptyContent('blank'); let picked = layout || c.layout;
  const next = normalize({ ...c, layout: picked });
  const own = slide.elements.filter((e) => e.own), imgs = slide.elements.find((e) => e.bind === 'image' && e.src), b = build(next, deck.theme, { rtl: deck.rtl });
  if (imgs) { const t = b.elements.find((e) => e.bind === 'image'); if (t) t.src = imgs.src; else slide.keptImage = imgs.src; }
  else if (slide.keptImage) { const t = b.elements.find((e) => e.bind === 'image'); if (t) t.src = slide.keptImage; }
  Object.assign(slide, { layout: next.layout, content: { ...next, notes: undefined }, bg: b.bg, scheme: b.scheme, elements: [...b.elements, ...own], custom: false });
}
export function setBound(slide, bind, value) {
  if (!bind || !slide.content) return; const ks = bind.split('.'); let o = slide.content;
  for (const k of ks.slice(0, -1)) { o = o[k]; if (!o) return; } o[ks[ks.length - 1]] = value;
}
