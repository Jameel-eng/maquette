// Design check: finds real problems by measuring the slide, and fixes them.
import { W, H, contrast } from './util.js';
import { color, bestInk } from './themes.js';
import { fitSize, overflows, textArea, collide } from './render.js';
import { toText } from './rich.js';
import { relayout } from './layouts.js';
import { setText } from './editor.js';
const inside = (o, x, y) => x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h;
export function behind(s, e, theme) { // the colour actually sitting behind an item
  const i = s.elements.indexOf(e), cx = e.x + (e.type === 'text' && (e.align || 'start') === 'start' && e.dir !== 'rtl' ? Math.min(e.w / 2, 40) : e.w / 2), cy = e.y + e.h / 2;
  for (let j = i - 1; j >= 0; j--) { const o = s.elements[j]; if (!inside(o, cx, cy) || (o.opacity ?? 1) < .5) continue; if (o.type === 'image') return null; if (o.type === 'shape' && ['rect', 'ellipse'].includes(o.shape) && (o.fill || '') !== 'none') return color(theme, o.fill || '@accent'); }
  return s.bgImage ? null : color(theme, s.bg || '@bg');
}
export function checkSlide(s, deck) {
  const out = [], th = deck.theme, add = (msg, fix, id, level = 1) => out.push({ msg, fix, id, level }), tidy = () => relayout(s, deck), texts = s.elements.filter((e) => e.type === 'text');
  for (const e of texts) {
    const t = toText(e.paras).trim(), name = `“${t.slice(0, 28)}${t.length > 28 ? '…' : ''}”`;
    if (!t) { add('Empty text box', () => { s.elements = s.elements.filter((x) => x !== e); }, e.id); continue; }
    const over = e.fit !== false && overflows(e, th), size = fitSize(e, th);
    if (over) add(`${name} does not fit its box`, s.content && !e.own ? tidy : () => { e.h = Math.min(H - e.y - 20, e.h * 1.6); }, e.id, 2);
    else if (size < 14) add(`${name} is too small to read from a distance`, () => { e.size = 16; e.fit = false; }, e.id);
    const bg = behind(s, e, th); if (bg) { const c = color(th, e.color || '@text'), need = size >= 24 ? 3 : 4.5; if (contrast(c, bg) < need - .05) add(`${name} is hard to read against its background`, () => { e.color = bestInk(th, bg); e.paras.forEach((p) => p.forEach((r) => delete r.c)); }, e.id, 2); }
    if (/\[[^\]]+\]/.test(t)) add(`${name} still has text to replace`, null, e.id);
    if (/\b(\w+) \1\b/i.test(t) && !/\b(that that|had had)\b/i.test(t) && !/\d/.test(t.match(/\b(\w+) \1\b/i)[0])) { add(`${name} repeats a word`, () => setText(s, e, e.paras.map((p) => p.map((r) => ({ ...r, t: r.t.replace(/\b(\w+) \1\b/gi, '$1') })))), e.id); }
  }
  for (const e of s.elements) if (!e.deco && (e.x < -2 || e.y < -2 || e.x + e.w > W + 2 || e.y + e.h > H + 2) && !e.rot) add(`${{ text: 'A text', image: 'A picture', chart: 'The chart', table: 'The table', icon: 'An icon', shape: 'A shape' }[e.type]} runs off the slide`, () => { e.w = Math.min(e.w, W); e.h = Math.min(e.h, H); e.x = Math.max(0, Math.min(e.x, W - e.w)); e.y = Math.max(0, Math.min(e.y, H - e.h)); }, e.id);
  const areas = texts.map((e) => textArea(e, th));
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) if (collide(areas[i], areas[j]) && !texts[i].rot && !texts[j].rot) { add('Two texts overlap', s.content && (!texts[i].own || !texts[j].own) ? tidy : () => { texts[j].y = Math.min(H - texts[j].h, texts[i].y + texts[i].h + 12); }, texts[j].id, 2); i = texts.length; break; }
  if (s.elements.some((e) => e.type === 'image' && !e.src)) add('A picture is still the placeholder artwork', null, s.elements.find((e) => e.type === 'image' && !e.src).id, 0);
  const words = texts.reduce((n, e) => n + toText(e.paras).split(/\s+/).filter(Boolean).length, 0); if (words > 130) add(`${words} words is a lot for one slide. Ask the AI to shorten it or split it in two.`, null, null);
  return out;
}
export const checkDeck = (d) => d.slides.flatMap((s, i) => checkSlide(s, d).map((p) => ({ ...p, slide: i })));
export function fixAll(d) { let n = 0; for (const s of d.slides) for (let r = 0; r < 4; r++) { const p = checkSlide(s, d).find((x) => x.fix); if (!p) break; p.fix(); n++; } return n; }
