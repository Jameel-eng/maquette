// The canvas: selecting, moving, resizing, rotating, writing.
import { h, $, W, H, uid, clone, clamp, pickFile } from './util.js';
import { S, slide, selected, change, snap, touched, select, go, addAsset, emit, undo, redo } from './store.js';
import { renderSlide, renderEl, fitSize, measure, clearFit } from './render.js';
import { fromDOM, toText, toParas } from './rich.js';
import { setBound, makeSlide, relayout, emptyContent } from './layouts.js';
import { menu, toast, ibtn } from './ui.js';
import { icon } from './icons.js';

export const V = { zoom: 1, ox: 0, oy: 0, fit: true };
let wrap, stage, over, node;
export const hooks = { dataDialog() {}, ask() {}, present() {}, iconDialog() {} };
export function mount(el) {
  wrap = el; stage = h('div', { class: 'stage' }); over = h('div', { class: 'overlay' }); wrap.replaceChildren(stage, over);
  new ResizeObserver(() => { if (S.deck) { layout(); } }).observe(wrap);
  wrap.addEventListener('pointerdown', down); wrap.addEventListener('dblclick', dbl); wrap.addEventListener('contextmenu', ctx);
  wrap.addEventListener('dragover', (e) => { e.preventDefault(); }); wrap.addEventListener('drop', drop);
  wrap.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); setZoom(V.zoom * Math.exp(-e.deltaY * .004)); }, { passive: false });
}
export function setZoom(z) { if (z === 'fit') V.fit = true; else { V.fit = false; V.zoom = clamp(z, .2, 4); } layout(); }
export function layout() {
  const w = wrap.clientWidth, hh = wrap.clientHeight, pad = w < 700 ? 14 : 44; if (!w) return;
  if (V.fit) V.zoom = Math.min((w - pad * 2) / W, (hh - pad * 2) / H);
  const sw = W * V.zoom, sh = H * V.zoom; V.ox = Math.max(pad, (w - sw) / 2); V.oy = Math.max(pad, (hh - sh) / 2);
  Object.assign(stage.style, { left: V.ox + 'px', top: V.oy + 'px', width: sw + 'px', height: sh + 'px' });
  Object.assign(over.style, { left: V.ox + 'px', top: V.oy + 'px', width: sw + 'px', height: sh + 'px' });
  if (node) node.style.transform = `scale(${V.zoom})`; draw(); document.dispatchEvent(new CustomEvent('zoom'));
}
export function paint() { if (S.editing) return; const s = slide(); if (!s) return; node = renderSlide(s, S.deck, S.cur, 'edit'); node.style.transform = `scale(${V.zoom})`; stage.replaceChildren(node); draw(); }
const nodeOf = (id) => node?.querySelector(`:scope > [data-id="${id}"]`);
const repaintEl = (e) => { const n = nodeOf(e.id); if (n) n.replaceWith(renderEl(e, S.deck.theme, 'edit')); };
export const bounds = (els) => { const x = Math.min(...els.map((e) => e.x)), y = Math.min(...els.map((e) => e.y)); return { x, y, w: Math.max(...els.map((e) => e.x + e.w)) - x, h: Math.max(...els.map((e) => e.y + e.h)) - y }; };
const HANDLES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
export function draw(guides = []) {
  if (!over) return; const z = V.zoom, els = selected(), out = [];
  const box = (b, rot, cls) => h('div', { class: cls, style: { left: b.x * z + 'px', top: b.y * z + 'px', width: b.w * z + 'px', height: b.h * z + 'px', transform: rot ? `rotate(${rot}deg)` : '' } });
  if (els.length === 1 && !S.editing) {
    const e = els[0], b = box(e, e.rot, 'selbox'); out.push(b);
    if (!e.locked) {
      const small = Math.min(e.w, e.h) * z < 34;
      HANDLES.forEach(([x, y]) => { if (e.type === 'shape' && e.shape === 'line' && !(y === 0)) return; if (small && x * y === 0 && !(e.shape === 'line') && Math.min(e.w, e.h) * z < 34 && (x ? e.h : e.w) * z < 34) return; const c = { '-1-1': 'nwse', '11': 'nwse', '1-1': 'nesw', '-11': 'nesw', '0-1': 'ns', '01': 'ns', '10': 'ew', '-10': 'ew' }[`${x}${y}`]; b.append(h('i', { class: 'hd' + (x && y ? '' : x ? ' side' : ' flat'), data: { hx: x, hy: y }, style: { left: (x + 1) * 50 + '%', top: (y + 1) * 50 + '%', cursor: c + '-resize' } })); });
      b.append(h('i', { class: 'rot', data: { rot: 1 }, title: 'Rotate' }));
    } else b.classList.add('locked');
  } else if (els.length > 1) { els.forEach((e) => out.push(box(e, e.rot, 'selbox thin'))); out.push(box(bounds(els), 0, 'selbox multi')); }
  for (const g of guides) out.push(h('div', { class: 'guide', style: g.x != null ? { left: g.x * z + 'px', top: 0, width: '1px', height: '100%' } : { top: g.y * z + 'px', left: 0, height: '1px', width: '100%' } }));
  over.replaceChildren(...out); bar(els);
}
// Small toolbar floating above the selection
function bar(els) {
  if (!els.length || drag || S.editing) return; const b = bounds(els), z = V.zoom, top = b.y * z - 50 + V.oy < 6 ? Math.min((b.y + b.h) * z + 14, H * z - 44) : b.y * z - 50;
  const m = h('div', { class: 'floatbar', style: { left: clamp((b.x + b.w / 2) * z, 110, W * z - 110) + 'px', top: top + 'px' } },
    h('button', { type: 'button', class: 'ask', onclick: () => hooks.ask() }, icon('sparkle', 16), 'Ask AI'), ibtn('copy', 'Duplicate', duplicate), ibtn('up', 'Bring forward', () => order(1)), ibtn('down', 'Send backward', () => order(-1)), ibtn('trash', 'Delete', remove));
  over.append(m);
}
const pt = (e) => { const r = stage.getBoundingClientRect(); return { x: (e.clientX - r.left) / V.zoom, y: (e.clientY - r.top) / V.zoom }; };
// Empty space inside a text box never hides what is underneath it.
function hit(e) {
  const found = [];
  for (const n of document.elementsFromPoint(e.clientX, e.clientY)) { const el = n.closest?.('.el'); if (!el || !node?.contains(el) || el.classList.contains('foot')) continue; const m = slide().elements.find((x) => x.id === el.dataset.id); if (m && !found.some((f) => f.m === m)) found.push({ m, solid: m.type !== 'text' || inText(el, e) }); }
  return (found.find((f) => f.solid && S.sel.has(f.m.id) && !f.m.deco) || found.find((f) => f.solid) || found[0])?.m || null;
}
const inText = (el, e) => { const r = el.firstChild.getBoundingClientRect(); return e.clientY >= r.top - 3 && e.clientY <= r.bottom + 3; };
let drag = null;
function down(e) {
  if (e.button || e.target.closest('.floatbar')) return;
  if (S.editing) { if (nodeOf(S.editing)?.contains(e.target)) return; commitText(); }
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  const hd = e.target.closest('.hd,.rot'), p = pt(e);
  if (hd) { const el = selected()[0]; e.preventDefault(); return start(e, { kind: hd.dataset.rot ? 'rot' : 'size', hx: +hd.dataset.hx, hy: +hd.dataset.hy, p, el, o: clone(el) }); }
  const el = hit(e); e.preventDefault();
  if (!el) { if (!e.shiftKey) select([]); return start(e, { kind: 'marquee', p }); }
  if (e.shiftKey) return select([el.id], true);
  if (!S.sel.has(el.id)) select([el.id]);
  if (selected().some((x) => x.locked)) return;
  start(e, { kind: 'move', p, alt: e.altKey, els: selected(), o: selected().map((x) => ({ x: x.x, y: x.y })), b: bounds(selected()) });
}
function start(e, d) { drag = d; d.moved = false; wrap.setPointerCapture(e.pointerId); wrap.addEventListener('pointermove', move); wrap.addEventListener('pointerup', up); wrap.addEventListener('pointercancel', up); }
function snapTo(b, skip) {
  const t = 6 / V.zoom, xs = [0, 80, W / 2, W - 80, W], ys = [0, 60, H / 2, H - 76, H];
  for (const e of slide().elements) if (!skip.has(e.id) && !e.deco) { xs.push(e.x, e.x + e.w / 2, e.x + e.w); ys.push(e.y, e.y + e.h / 2, e.y + e.h); }
  const best = (list, pts) => { let r = null; for (const l of list) for (const q of pts) { const d = l - q; if (Math.abs(d) < t && (!r || Math.abs(d) < Math.abs(r.d))) r = { d, l }; } return r; };
  return [best(xs, [b.x, b.x + b.w / 2, b.x + b.w]), best(ys, [b.y, b.y + b.h / 2, b.y + b.h])];
}
function move(e) {
  const d = drag, p = pt(e); let dx = p.x - d.p.x, dy = p.y - d.p.y; if (!d) return;
  if (!d.moved) { if (Math.hypot(dx, dy) * V.zoom < 3) return; d.moved = true; if (d.kind !== 'marquee') { snap(); slide().custom = true;
    if (d.alt) { const cp = copies(d.els); slide().elements.push(...cp); d.els = cp; S.sel = new Set(cp.map((x) => x.id)); paint(); } } }
  let guides = [];
  if (d.kind === 'marquee') { const b = { x: Math.min(p.x, d.p.x), y: Math.min(p.y, d.p.y), w: Math.abs(dx), h: Math.abs(dy) }; d.b = b; draw(); over.append(h('div', { class: 'marquee', style: { left: b.x * V.zoom + 'px', top: b.y * V.zoom + 'px', width: b.w * V.zoom + 'px', height: b.h * V.zoom + 'px' } })); return; }
  if (d.kind === 'move') {
    if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? dy = 0 : dx = 0;
    if (!e.metaKey && !e.ctrlKey) { const [sx, sy] = snapTo({ ...d.b, x: d.b.x + dx, y: d.b.y + dy }, S.sel); if (sx) { dx += sx.d; guides.push({ x: sx.l }); } if (sy) { dy += sy.d; guides.push({ y: sy.l }); } }
    d.els.forEach((x, i) => { x.x = Math.round(d.o[i].x + dx); x.y = Math.round(d.o[i].y + dy); const n = nodeOf(x.id); if (n) { n.style.left = x.x + 'px'; n.style.top = x.y + 'px'; } });
  } else if (d.kind === 'rot') { const o = d.o, a = Math.atan2(p.y - o.y - o.h / 2, p.x - o.x - o.w / 2) * 180 / Math.PI + 90; let r = Math.round(a); if (e.shiftKey) r = Math.round(r / 15) * 15; else for (const k of [0, 90, 180, 270, -90]) if (Math.abs(r - k) < 4) r = k; d.el.rot = (r + 360) % 360; nodeOf(d.el.id).style.transform = `rotate(${d.el.rot}deg)`; }
  else {
    const o = d.o, el = d.el, a = (o.rot || 0) * Math.PI / 180, lx = dx * Math.cos(a) + dy * Math.sin(a), ly = -dx * Math.sin(a) + dy * Math.cos(a), min = 12;
    let w = Math.max(min, o.w + d.hx * lx), hh = el.shape === 'line' && el.type === 'shape' ? o.h : Math.max(min, o.h + d.hy * ly); const corner = d.hx && d.hy, keep = corner && (['text', 'icon'].includes(el.type) || (el.type === 'image') !== e.shiftKey || (el.type === 'shape' && e.shiftKey));
    if (corner && (keep && !(el.type === 'shape' && !e.shiftKey) && !(['chart', 'table'].includes(el.type)))) { const k = Math.max(w / o.w, hh / o.h); w = o.w * k; hh = o.h * k; }
    if (!a && !corner) { const edge = d.hx ? o.x + (d.hx > 0 ? w : o.w - w) : o.y + (d.hy > 0 ? hh : o.h - hh); const [sx, sy] = snapTo({ x: d.hx ? edge : -9999, y: d.hy ? edge : -9999, w: 0, h: 0 }, S.sel); if (d.hx && sx) { w += sx.d * d.hx; guides.push({ x: sx.l }); } if (d.hy && sy) { hh += sy.d * d.hy; guides.push({ y: sy.l }); } }
    if (el.type === 'text') { if (corner) el.size = Math.max(8, Math.round(o.size * w / o.w * 2) / 2); else if (el.fit === false || d.hx) { el.w = w; const need = measure(el, S.deck.theme).h; if (d.hx && (el.fit === false || need > hh)) hh = el.fit === false ? need : Math.min(need, Math.max(hh, o.h)); } }
    const cx = o.x + o.w / 2 + (d.hx * (w - o.w) / 2) * Math.cos(a) - (d.hy * (hh - o.h) / 2) * Math.sin(a), cy = o.y + o.h / 2 + (d.hx * (w - o.w) / 2) * Math.sin(a) + (d.hy * (hh - o.h) / 2) * Math.cos(a);
    Object.assign(el, { w: Math.round(w * 10) / 10, h: Math.round(hh * 10) / 10 }); el.x = Math.round((cx - w / 2) * 10) / 10; el.y = Math.round((cy - hh / 2) * 10) / 10; repaintEl(el);
  }
  draw(guides);
}
function up() {
  wrap.removeEventListener('pointermove', move); wrap.removeEventListener('pointerup', up); wrap.removeEventListener('pointercancel', up);
  const d = drag; drag = null; if (!d) return;
  if (d.kind === 'marquee') { if (d.moved) { const b = d.b; select(slide().elements.filter((e) => !e.locked && e.x < b.x + b.w && e.x + e.w > b.x && e.y < b.y + b.h && e.y + e.h > b.y && !(e.w > 1000 && e.h > 600)).map((e) => e.id)); } else draw(); return; }
  if (d.moved) touched(); else draw();
}
// ---------- Writing ----------
function dbl(e) {
  if (S.editing || e.target.closest('.floatbar')) return; const el = hit(e); if (!el) return; select([el.id]);
  if (el.type === 'text') editText(el.id); else if (el.type === 'chart' || el.type === 'table') hooks.dataDialog(el); else if (el.type === 'image') chooseImage(el); else if (el.type === 'icon') hooks.iconDialog(el);
}
export function editText(id) {
  const el = slide().elements.find((e) => e.id === id), n = nodeOf(id)?.firstChild; if (!n || el.locked) return;
  S.editing = id; draw(); n.contentEditable = 'true'; n.classList.add('editing'); delete n.dataset.ph; n.focus(); getSelection().selectAllChildren(n);
  document.execCommand('styleWithCSS', false, false); document.execCommand('defaultParagraphSeparator', false, 'div');
  n.addEventListener('paste', (e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
  n.addEventListener('input', () => { const t = { ...el, paras: fromDOM(n) }; n.style.fontSize = fitSize(t, S.deck.theme) + 'px'; });
  n.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); commitText(); } if ((e.metaKey || e.ctrlKey) && /^[biu]$/i.test(e.key)) { e.preventDefault(); format({ b: 'bold', i: 'italic', u: 'underline' }[e.key.toLowerCase()]); } });
  n.addEventListener('blur', () => setTimeout(() => { if (S.editing === id && !n.contains(document.activeElement) && !document.activeElement?.closest?.('.textbar, .inspector')) commitText(); }, 0));
  over.append(textbar(el));
}
export const format = (cmd, v) => document.execCommand(cmd, false, v);
function textbar(el) {
  const z = V.zoom, keep = (f) => (e) => { e.preventDefault(); f(); }, b = (l, cmd, t, st) => h('button', { type: 'button', title: t, 'aria-label': t, style: st, onpointerdown: keep(() => format(cmd)) }, l);
  const col = (c) => h('button', { type: 'button', class: 'sw', title: 'Text colour', style: { background: c }, onpointerdown: keep(() => format('foreColor', c)) }), t = S.deck.theme;
  return h('div', { class: 'floatbar textbar', style: { left: clamp((el.x + el.w / 2) * z, 130, W * z - 130) + 'px', top: (el.y * z - 50 + V.oy < 6 ? (el.y + el.h) * z + 12 : el.y * z - 50) + 'px' } }, b('B', 'bold', 'Bold', { fontWeight: 800 }), b('I', 'italic', 'Italic', { fontStyle: 'italic' }), b('U', 'underline', 'Underline', { textDecoration: 'underline' }), [t.text, t.accent, t.accent2, t.muted].map(col), h('button', { type: 'button', onpointerdown: keep(commitText) }, 'Done'));
}
export function commitText() {
  const id = S.editing; if (!id) return; S.editing = null; const el = slide().elements.find((e) => e.id === id), n = nodeOf(id)?.firstChild; if (!el || !n) { paint(); return; }
  const paras = fromDOM(n), same = JSON.stringify(paras) === JSON.stringify(el.paras); getSelection().removeAllRanges(); n.blur();
  if (same) { if (!toText(paras).trim() && el.own) change((_, s) => { s.elements = s.elements.filter((e) => e !== el); S.sel.clear(); }); else paint(); return; }
  change((_, s) => setText(s, el, paras));
}
export function setText(s, el, paras) { el.paras = paras; if (el.fit === false) el.h = Math.ceil(measure(el, S.deck.theme).h) + 2; setBound(s, el.bind, toText(paras, true)); if (!toText(paras).trim()) s.elements = s.elements.filter((e) => e !== el); }
// ---------- Commands ----------
export const edit = (fn, key) => change((d, s) => { s.custom = true; for (const e of s.elements) if (S.sel.has(e.id)) fn(e, s, d); }, key);
const copies = (els) => { const g = {}; return els.map((e) => { const c = clone(e); c.id = uid(); c.own = 1; delete c.bind; delete c.item; delete c.deco; if (c.group) c.group = g[c.group] ||= uid(); return c; }); };
export function add(el) { const e = { id: uid(), own: 1, ...el }; if (e.x == null) { e.x = Math.round((W - e.w) / 2); e.y = Math.round((H - e.h) / 2); } change((_, s) => { while (s.elements.some((o) => o.own && Math.abs(o.x - e.x) < 4 && Math.abs(o.y - e.y) < 4)) { e.x += 24; e.y += 24; } s.elements.push(e); S.sel = new Set([e.id]); }); return e; }
export function addText(kind = 'body') { const o = kind === 'title' ? { font: '@head', size: 54, w: 700, t: 'Heading' } : { font: '@body', size: 26, w: 460, t: 'Your text' }; const e = { type: 'text', font: o.font, size: o.size, w: o.w, h: 60, color: slide().scheme === 'accent' ? '@onAccent' : '@text', fit: false, paras: toParas(o.t) }; e.h = measure(e, S.deck.theme).h + 2; const x = add(e); editText(x.id); }
export function remove() { const locked = selected().filter((e) => e.locked).length; if (!S.sel.size) return; if (locked) return toast('That item is locked. Unlock it first.'); change((_, s) => { selected().forEach((e) => { if (e.bind) setBound(s, e.bind, ['chart', 'table'].includes(e.bind) ? null : ''); }); s.elements = s.elements.filter((e) => !S.sel.has(e.id)); s.custom = true; S.sel.clear(); }); }
export function duplicate() { if (!S.sel.size) return; change((_, s) => { const c = copies(selected()); c.forEach((e) => { e.x += 24; e.y += 24; }); s.elements.push(...c); S.sel = new Set(c.map((e) => e.id)); }); }
export function order(d) { change((_, s) => { const a = s.elements, pick = a.filter((e) => S.sel.has(e.id)), rest = a.filter((e) => !S.sel.has(e.id)); if (!pick.length) return; const at = d === Infinity ? rest.length : d === -Infinity ? 0 : clamp(rest.filter((e) => a.indexOf(e) < a.indexOf(pick[0])).length + d, 0, rest.length); rest.splice(at, 0, ...pick); s.elements = rest; s.custom = true; }); }
export function align(how) { const els = selected(), b = els.length > 1 ? bounds(els) : { x: 80, y: 60, w: W - 160, h: H - 136 }, c = els.length > 1 ? b : { x: 0, y: 0, w: W, h: H }; edit((e) => { if (how === 'left') e.x = b.x; if (how === 'center') e.x = c.x + (c.w - e.w) / 2; if (how === 'right') e.x = b.x + b.w - e.w; if (how === 'top') e.y = b.y; if (how === 'middle') e.y = c.y + (c.h - e.h) / 2; if (how === 'bottom') e.y = b.y + b.h - e.h; }); }
export function distribute(ax) { const s = ax === 'x' ? 'w' : 'h', els = selected().slice().sort((a, b) => a[ax] - b[ax]); if (els.length < 3) return; const b = bounds(els), gap = (b[s] - els.reduce((t, e) => t + e[s], 0)) / (els.length - 1); let p = b[ax]; const pos = new Map(els.map((e) => { const v = p; p += e[s] + gap; return [e.id, v]; })); edit((e) => { e[ax] = pos.get(e.id); }); }
export function group() { const els = selected(); if (els.length < 2) return; const same = els[0].group && els.every((e) => e.group === els[0].group), g = uid(); edit((e) => { if (same) delete e.group; else e.group = g; }); }
let clipb = null;
const copySel = () => { if (S.sel.size) { clipb = { els: clone(selected()) }; navigator.clipboard?.writeText(selected().map((e) => e.type === 'text' ? toText(e.paras) : '').filter(Boolean).join('\n') || ' ').catch(() => {}); } else clipb = { slide: clone(slide()) }; };
export async function readImage(file) {
  if (!file || !/^image\//.test(file.type)) throw new Error('That file is not a picture.');
  const url = URL.createObjectURL(file);
  try { const img = new Image(); img.src = url; await img.decode(); const iw = img.naturalWidth || 800, ih = img.naturalHeight || 600, k = Math.min(1, 2000 / Math.max(iw, ih)), c = h('canvas'); c.width = Math.round(iw * k); c.height = Math.round(ih * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); const jpg = file.type === 'image/jpeg'; return { src: await addAsset(c.toDataURL(jpg ? 'image/jpeg' : 'image/png', .9)), w: c.width, h: c.height }; }
  catch { throw new Error('This picture could not be read. Try a JPG or PNG.'); } finally { URL.revokeObjectURL(url); }
}
export async function placeImage(file, target, at) {
  try { const im = await readImage(file); if (target) change(() => { target.src = im.src; }); else { const k = Math.min(560 / im.w, 420 / im.h), w = Math.round(im.w * k), hh = Math.round(im.h * k); add({ type: 'image', src: im.src, w, h: hh, cover: true, ...(at ? { x: Math.round(at.x - w / 2), y: Math.round(at.y - hh / 2) } : {}) }); } } catch (e) { toast(e.message); }
}
export async function chooseImage(target) { const f = await pickFile('image/*'); if (f) placeImage(f, target); }
function drop(e) { e.preventDefault(); const f = [...e.dataTransfer.files].find((x) => /^image\//.test(x.type)); if (!f) return; const t = hit(e); placeImage(f, t?.type === 'image' ? t : null, pt(e)); }
// Slides
export function addSlide(content, at = S.cur + 1) { change((d) => { d.slides.splice(at, 0, makeSlide(content || { layout: 'bullets', title: 'New slide', items: [{ title: 'First point' }, { title: 'Second point' }, { title: 'Third point' }] }, d)); S.cur = at; S.sel.clear(); }); emit('slide'); }
export function dupSlide(i = S.cur) { change((d) => { const c = clone(d.slides[i]); c.id = uid(); c.elements.forEach((e) => { e.id = uid(); }); d.slides.splice(i + 1, 0, c); S.cur = i + 1; S.sel.clear(); }); emit('slide'); }
export function delSlide(i = S.cur) { if (S.deck.slides.length === 1) return toast('A presentation needs at least one slide.'); change((d) => { d.slides.splice(i, 1); S.cur = clamp(S.cur > i ? S.cur - 1 : S.cur, 0, d.slides.length - 1); S.sel.clear(); }); emit('slide'); toast('Slide deleted', { label: 'Undo', run: undo }); }
export function moveSlide(a, b) { if (a === b || b < 0 || b >= S.deck.slides.length) return; change((d) => { const [x] = d.slides.splice(a, 1); d.slides.splice(b, 0, x); S.cur = b; }); emit('slide'); }
function ctx(e) {
  e.preventDefault(); if (S.editing) return; const el = hit(e); if (el && !S.sel.has(el.id)) select([el.id]); if (!el) select([]);
  const one = selected()[0];
  menu({ x: e.clientX, y: e.clientY }, el ? [{ label: 'Ask AI about this', icon: 'sparkle', run: () => hooks.ask() }, '-', { label: 'Duplicate', icon: 'copy', key: '⌘D', run: duplicate }, { label: 'Bring to front', icon: 'up', run: () => order(Infinity) }, { label: 'Send to back', icon: 'down', run: () => order(-Infinity) }, ...(S.sel.size > 1 ? [{ label: one.group ? 'Ungroup' : 'Group', icon: 'layers', key: '⌘G', run: group }] : []), { label: one.locked ? 'Unlock' : 'Lock in place', icon: 'lock', run: () => edit((x) => { x.locked = one.locked ? undefined : true; }) }, '-', { label: 'Delete', icon: 'trash', danger: true, run: remove }]
    : [{ label: 'Paste', icon: 'copy', disabled: !clipb, run: paste }, { label: 'Select everything', icon: 'grid', run: () => select(slide().elements.map((x) => x.id)) }, { label: 'Tidy this slide', icon: 'shuffle', run: tidy }]);
}
export function tidy() { if (!slide().content) return toast('This slide has no layout to return to.'); change((d, s) => { clearFit(); relayout(s, d); S.sel.clear(); }); }
function paste() { if (clipb?.els) { change((_, s) => { const c = copies(clipb.els); c.forEach((e) => { e.x += 24; e.y += 24; }); s.elements.push(...c); S.sel = new Set(c.map((e) => e.id)); }); } else if (clipb?.slide) { change((d) => { const c = clone(clipb.slide); c.id = uid(); c.elements.forEach((e) => { e.id = uid(); }); d.slides.splice(S.cur + 1, 0, c); S.cur++; S.sel.clear(); }); emit('slide'); } }
document.addEventListener('paste', (e) => { if (!S.deck || typing(e.target) || document.querySelector('dialog[open], .show')) return; const f = [...(e.clipboardData?.files || [])].find((x) => /^image\//.test(x.type)); if (f) { e.preventDefault(); placeImage(f); } else if (clipb) { e.preventDefault(); paste(); } else { const t = e.clipboardData?.getData('text/plain')?.trim(); if (t) { e.preventDefault(); const x = { type: 'text', font: '@body', size: 24, w: 600, h: 60, fit: false, color: '@text', paras: toParas(t.slice(0, 2000)) }; x.h = measure(x, S.deck.theme).h + 2; add(x); } } });
const typing = (t) => t?.closest?.('input, textarea, select, [contenteditable="true"]');
export function keys(e) {
  if (!S.deck || typing(e.target) || document.querySelector('dialog[open], .show')) return; const m = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), done = (f) => { e.preventDefault(); f(); };
  if (m && k === 'z') return done(e.shiftKey ? redo : undo); if (m && k === 'y') return done(redo); if (m && k === 'd') return done(() => S.sel.size ? duplicate() : dupSlide());
  if (m && k === 'a') return done(() => select(slide().elements.filter((x) => !x.locked).map((x) => x.id))); if (m && k === 'c') return copySel(); if (m && k === 'x') return done(() => { copySel(); S.sel.size ? remove() : delSlide(); });
  if (m && k === 'g') return done(group); if (m && k === ']') return done(() => order(e.shiftKey ? Infinity : 1)); if (m && k === '[') return done(() => order(e.shiftKey ? -Infinity : -1)); if (m && (k === '=' || k === '+')) return done(() => setZoom(V.zoom * 1.2)); if (m && k === '-') return done(() => setZoom(V.zoom / 1.2)); if (m && k === '0') return done(() => setZoom('fit')); if (m && k === 'm') return done(() => addSlide());
  if (m || e.altKey) return; if (k === 'f5') return done(() => hooks.present(0));
  if (k === 'escape') return select([]); const inSlides = e.target.closest?.('.slides');
  if (k === 'delete' || k === 'backspace') return done(() => S.sel.size ? remove() : inSlides && delSlide());
  if (k.startsWith('arrow')) { const st = e.shiftKey ? 10 : 1, dx = { arrowleft: -st, arrowright: st }[k] || 0, dy = { arrowup: -st, arrowdown: st }[k] || 0; if (S.sel.size) return done(() => edit((x) => { if (!x.locked) { x.x += dx; x.y += dy; } }, 'nudge')); if (e.target.closest?.('button') && !inSlides) return; return done(() => go(S.cur + (dx + dy > 0 ? 1 : -1))); }
  if (k === 'pagedown') return done(() => go(S.cur + 1)); if (k === 'pageup') return done(() => go(S.cur - 1));
  if (k === 'enter' && selected().length === 1 && selected()[0].type === 'text' && !e.target.closest?.('button')) return done(() => editText(selected()[0].id));
  if (k === 't') return done(() => addText());
}
