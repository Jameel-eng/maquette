// Claude integration. The key stays in this browser and is only ever sent to api.anthropic.com (also enforced by the page's CSP).
import { THEMES, themeById, color } from './themes.js';
import { ICON_NAMES } from './icons.js';
import { SHAPES } from './shapes.js';
import { LAYOUTS, normalize, makeSlide, setBound } from './layouts.js';
import { toParas, toText } from './rich.js';
import { uid, clamp, clone, W, H } from './util.js';
import { measure, fitSize, clearFit } from './render.js';
import { setText } from './editor.js';

export const MODELS = [['claude-opus-5-5', 'Claude Opus 5.5 (best quality)'], ['claude-sonnet-5-5', 'Claude Sonnet 5.5 (faster)'], ['claude-haiku-5-5', 'Claude Haiku 5.5 (lowest cost)']];
export const getKey = () => localStorage.getItem('maquette.key') || sessionStorage.getItem('maquette.key') || '';
export function setKey(k, remember) { localStorage.removeItem('maquette.key'); sessionStorage.removeItem('maquette.key'); if (k) (remember ? localStorage : sessionStorage).setItem('maquette.key', k); }
export const getModel = () => { const m = localStorage.getItem('maquette.model'); return MODELS.some(([id]) => id === m) ? m : MODELS[0][0]; };
export const setModel = (m) => localStorage.setItem('maquette.model', m);
// ---------- Schema ----------
const str = { type: 'string' }, int = { type: 'integer' }, num = { type: 'number' }, arr = (items) => ({ type: 'array', items }), obj = (p) => ({ type: 'object', properties: p, required: Object.keys(p), additionalProperties: false }), opt = (s) => ({ anyOf: [s, { type: 'null' }] });
const CONTENT = obj({ layout: { type: 'string', enum: Object.keys(LAYOUTS) }, kicker: str, title: str, subtitle: str, body: str, items: arr(obj({ title: str, text: str, value: str, icon: str })),
  chart: opt(obj({ type: { type: 'string', enum: ['column', 'bar', 'line', 'area', 'donut'] }, unit: str, labels: arr(str), series: arr(obj({ name: str, values: arr(num) })) })), table: opt(obj({ rows: arr(arr(str)) })), image: str, notes: str });
const THEME = { type: 'string', enum: THEMES.map((t) => t.id) };
const DECK_SCHEMA = obj({ title: str, theme: THEME, slides: arr(CONTENT), to_verify: arr(str) });
const PROPS = ['text', 'x', 'y', 'w', 'h', 'size', 'color', 'fill', 'bold', 'italic', 'align', 'opacity', 'rotation', 'icon', 'shape'];
const EDIT_SCHEMA = obj({ reply: str, deck_title: str, theme: { type: 'string', enum: ['keep', ...THEMES.map((t) => t.id)] },
  elements: arr(obj({ action: { type: 'string', enum: ['update', 'add', 'delete'] }, slide: int, id: str, type: { type: 'string', enum: ['text', 'shape', 'icon'] }, set: arr(obj({ prop: { type: 'string', enum: PROPS }, value: str })) })),
  slides: arr(obj({ action: { type: 'string', enum: ['replace', 'insert', 'delete', 'move'] }, slide: int, to: int, content: opt(CONTENT) })) });
// ---------- Instructions ----------
const GUIDE = `Each slide is structured content; the app does all positioning. Fields that a layout does not use stay empty ("" , [] or null).
Layouts and what they use:
- cover: title (up to 8 words), subtitle, kicker. First slide.
- agenda: title, items (title only). Only for decks of 9 slides or more.
- section: title, body, kicker. Divides long decks.
- statement: title (one memorable sentence, up to 18 words), optional body.
- text: title, body (up to 70 words). Use sparingly.
- bullets: title, 2 to 5 items (title up to 8 words, text up to 18 words).
- cards: title, 2 to 6 parallel items (title up to 4 words, text up to 18 words, icon).
- steps: title, 3 to 5 ordered items (title up to 4 words, text up to 14 words).
- timeline: title, 3 to 6 items (value = the date or period, title, text up to 12 words).
- stats: title, 1 to 4 items (value = the number, up to 7 characters, title = what it measures, text = context).
- chart: title (states the finding), chart, body (what it means, up to 35 words). Use column for time or few categories, bar for long names, line or area for trends, donut for shares of a whole (max 5). unit is "%", "$", "km" and so on, or "".
- compare: title, exactly 2 items (title, text with 3 to 5 short lines separated by \\n). The second item is highlighted, so put the recommended or newer side there.
- table: title, table.rows with the header as the first row, up to 5 columns and 7 rows, short cells.
- quote: body (the words), subtitle (who said it). Only real quotations you are certain of, or ones the user gave.
- image: title, body (up to 45 words), image (describe the ideal picture; the user adds it).
- closing: title, body. Last slide.
Icons (cards only, one per item): ${ICON_NAMES.join(', ')}.
Kicker is a short label above the title, such as a chapter name. Leave it empty unless it adds information.
Write **bold** for emphasis inside text, rarely. No other markup.
Themes: ${THEMES.map((t) => `${t.id} (${t.mood})`).join('; ')}.`;
const WRITING = `Writing: the title of each slide says its point, not just its topic. Plain, specific words. No filler, no hype, no repeated sentences, no emoji. Parallel items share the same grammar and similar length. Check spelling and grammar in the language you write.
Accuracy: never invent statistics, quotations, names, dates or sources. Use figures only from the user's material or facts you are certain of. If a figure is needed but unknown, write a bracketed placeholder such as [revenue 2025] instead. Numbers must agree across slides, and shares of a whole must total 100.
Language: write everything, notes included, in the language of the user's request unless they name another one.`;
const SYS_DECK = `You are an expert presentation writer and designer working inside Maquette, a presentation app. Turn the user's request into a complete presentation that is ready to present.
Build a clear story: an opening that gives a reason to care, a logical middle with one idea per slide, and an ending with a conclusion or next step. Vary the layouts, choosing each because it fits that content; do not use the same layout twice in a row. Follow every instruction about length, audience, tone, and content. Give every slide speaker notes of 2 to 4 natural spoken sentences that add to what is on the slide.
${GUIDE}
${WRITING}
to_verify lists the specific facts or figures in the deck that the user should confirm before presenting, each in one short sentence, or is empty.`;
const SYS_EDIT = `You are the design assistant inside Maquette, a presentation app. You receive the current presentation and a request, and you return the edits that carry it out. Do exactly what is asked and leave everything else as it is. "This slide" means the current slide; "this" with selected items means those items.
Use "elements" for small edits: wording, colour, size, position, adding or deleting one item. The canvas is ${W} by ${H}. Values are strings. Colours are hex values or theme tokens: @text, @muted, @accent, @accent2, @surface, @bg, @onAccent. color is for text and icons, fill is for shapes. align is start, center or end. bold and italic are true or false. Opacity is 0 to 1. Shapes: ${Object.keys(SHAPES).join(', ')}. Keep items inside the canvas, do not cover existing text, and keep text readable against what is behind it. For "add", id is "".
Use "slides" to rewrite a slide, change its layout, or insert, delete or move slides. "replace" needs the complete content for the slide, including the parts that stay the same. "insert" places the new slide after position "slide" (0 puts it first). "move" takes the slide to position "to". content is null for delete and move; to is 0 when unused. All slide numbers start at 1 and refer to the presentation as you received it.
theme is "keep" and deck_title is "" unless the request changes them. reply is one or two short sentences that say what you changed, or answer the question if no change is needed, in the user's language. If something cannot be done with these edits, say so in reply.
${GUIDE}
${WRITING}`;
// ---------- Transport ----------
export class AIError extends Error { constructor(m, kind) { super(m); this.kind = kind; } }
async function call({ system, messages, schema, effort, onText, signal }) {
  const model = getModel(), fb = model !== 'claude-haiku-5-5';
  let res;
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-api-key': getKey(), 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true', ...(fb ? { 'anthropic-beta': 'server-side-fallback-2026-07-01' } : {}) },
      body: JSON.stringify({ model, max_tokens: 48000, stream: true, system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }], messages, output_config: { effort, format: { type: 'json_schema', schema } }, ...(fb ? { fallbacks: 'default' } : {}) }) });
  } catch (e) { if (e.name === 'AbortError') throw e; throw new AIError('Could not reach Claude. Check your internet connection and try again.'); }
  if (!res.ok) {
    let m = ''; try { m = (await res.json()).error?.message || ''; } catch { /* no body */ }
    if (res.status === 401) throw new AIError('Claude did not accept this API key. Check it in Settings.', 'key');
    if (/credit balance/i.test(m)) throw new AIError('This API account has no credit left. Add credit in the Claude Console, under Billing.', 'key');
    if (res.status === 403) throw new AIError('This API key is not allowed to use the selected model. Choose another model in Settings.', 'key');
    if (res.status === 429) throw new AIError('Too many requests right now. Wait a minute and try again.');
    if (res.status >= 500) throw new AIError('Claude is busy at the moment. Try again shortly.');
    throw new AIError(m || `Claude returned an error (${res.status}).`);
  }
  const blocks = []; let stop = null, buf = ''; const rd = res.body.getReader(), dec = new TextDecoder();
  const handle = (line) => {
    if (!line.startsWith('data:')) return; let d; try { d = JSON.parse(line.slice(5)); } catch { return; }
    if (d.type === 'content_block_start') blocks[d.index] = { type: d.content_block.type, text: d.content_block.text || '' };
    else if (d.type === 'content_block_delta' && d.delta.type === 'text_delta') { blocks[d.index].text += d.delta.text; onText?.(blocks.filter((b) => b?.type === 'text').map((b) => b.text).join('')); }
    else if (d.type === 'message_delta') stop = d.delta.stop_reason || stop;
    else if (d.type === 'error') throw new AIError(d.error?.type === 'overloaded_error' ? 'Claude is busy at the moment. Try again shortly.' : d.error?.message || 'The connection to Claude was interrupted.');
  };
  for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { handle(buf.slice(0, i).trim()); buf = buf.slice(i + 1); } }
  if (buf.trim()) handle(buf.trim());
  if (stop === 'refusal') throw new AIError('Claude declined this request. Try wording it differently.');
  if (stop === 'max_tokens') throw new AIError('The answer was too long to finish. Ask for fewer slides.');
  if (!stop) throw new AIError('The connection to Claude was interrupted. Try again.');
  const texts = blocks.filter((b) => b?.type === 'text').map((b) => b.text);
  for (const t of [texts.join(''), texts[texts.length - 1]]) { try { return JSON.parse(t); } catch { /* try next */ } }
  throw new AIError('The answer from Claude was incomplete. Try again.');
}
// Finds JSON inside a pasted chat reply.
export function parseReply(text) {
  const s = String(text || '').replace(/```(?:json)?/gi, ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); if (a < 0 || b < a) throw new AIError('No presentation was found in that text. Paste the whole reply.');
  const body = s.slice(a, b + 1); for (const t of [body, body.replace(/[“”]/g, '"'), body.replace(/,\s*([}\]])/g, '$1')]) { try { return JSON.parse(t); } catch { /* next */ } }
  throw new AIError('That reply is cut off or damaged. Ask the chat to send the complete JSON again.');
}
// Slides that are already complete inside a partial JSON stream.
export function partialSlides(t) {
  const at = t.search(/"slides"\s*:\s*\[/); if (at < 0) return []; const out = []; let depth = 0, st = -1, q = false;
  for (let i = t.indexOf('[', at) + 1; i < t.length; i++) { const c = t[i]; if (q) { if (c === '\\') i++; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === '{') { if (!depth++) st = i; } else if (c === '}') { if (!--depth) { try { out.push(JSON.parse(t.slice(st, i + 1))); } catch { return out; } } } else if (c === ']' && !depth) break; }
  return out;
}
const SHAPE_TEXT = `{"title":"","theme":"","slides":[{"layout":"","kicker":"","title":"","subtitle":"","body":"","items":[{"title":"","text":"","value":"","icon":""}],"chart":null or {"type":"column","unit":"","labels":[""],"series":[{"name":"","values":[0]}]},"table":null or {"rows":[["",""]]},"image":"","notes":""}],"to_verify":[""]}`;
const EDIT_TEXT = `{"reply":"","deck_title":"","theme":"keep","elements":[{"action":"update|add|delete","slide":1,"id":"","type":"text|shape|icon","set":[{"prop":"${PROPS.join('|')}","value":""}]}],"slides":[{"action":"replace|insert|delete|move","slide":1,"to":0,"content":null or {"layout":"","kicker":"","title":"","subtitle":"","body":"","items":[{"title":"","text":"","value":"","icon":""}],"chart":null,"table":null,"image":"","notes":""}}]}`;
export function deckRequest(o) {
  return [`<request>\n${o.prompt}\n</request>`, o.source && `<source_material>\n${o.source}\n</source_material>\nBase the content on the source material.`, o.pdf && `The attached PDF, "${o.pdf.name}", is the source material. Base the content on it: read every page, including tables, charts, formulas and handwriting.`, o.count ? `Number of slides: exactly ${o.count}, including cover and closing.` : 'Number of slides: as many as the request says; otherwise choose between 7 and 12.', o.audience && `Audience: ${o.audience}.`, o.tone && `Tone: ${o.tone}.`, o.language && `Language: ${o.language}.`, o.theme ? `Theme: ${o.theme}.` : 'Choose the theme whose mood suits the subject.'].filter(Boolean).join('\n\n');
}
export const deckPrompt = (o) => `${SYS_DECK}\n\n${deckRequest(o)}\n\nReply with only one JSON object in this exact form, complete and valid, with no other text:\n${SHAPE_TEXT}`;
export const generate = (o, onSlides, signal) => { let n = 0; return call({ system: SYS_DECK, messages: [{ role: 'user', content: o.pdf ? [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: o.pdf.data }, title: o.pdf.name }, { type: 'text', text: deckRequest(o) }] : deckRequest(o) }], schema: DECK_SCHEMA, effort: 'medium', signal, onText: (t) => { const s = partialSlides(t); if (s.length > n) { n = s.length; onSlides(s, t.match(/"theme"\s*:\s*"(\w+)"/)?.[1]); } } }); };
// ---------- Assistant ----------
export function describe(deck, cur, sel) {
  const els = (s) => s.elements.filter((e) => !e.deco).map((e) => ({ id: e.id, type: e.type, role: e.bind, x: Math.round(e.x), y: Math.round(e.y), w: Math.round(e.w), h: Math.round(e.h), ...(e.type === 'text' ? { text: toText(e.paras, true), size: fitSize(e, deck.theme), color: color(deck.theme, e.color || '@text') } : {}), ...(e.type === 'shape' ? { shape: e.shape, fill: color(deck.theme, e.fill || '@accent') } : {}), ...(e.type === 'icon' ? { icon: e.icon } : {}) }));
  const content = (s) => { const c = { ...(s.content || {}), notes: s.notes || '' }; for (const k of Object.keys(c)) if (c[k] === '' || c[k] == null || (Array.isArray(c[k]) && !c[k].length)) delete c[k]; const own = s.elements.filter((e) => e.own && e.type === 'text').map((e) => toText(e.paras)); return own.length ? { ...c, extra_text: own } : c; };
  return JSON.stringify({ title: deck.title, theme: deck.theme.id, current_slide: cur + 1, background_of_current_slide: color(deck.theme, deck.slides[cur].bg || '@bg'), selected_ids: [...sel], slides: deck.slides.map((s, i) => ({ slide: i + 1, content: content(s), ...(i === cur ? { elements: els(s) } : {}) })) });
}
const assistMsg = (deck, cur, sel, req) => `<presentation>\n${describe(deck, cur, sel)}\n</presentation>\n\n<request>\n${req}\n</request>`;
export const assist = (deck, cur, sel, req, history, signal) => call({ system: SYS_EDIT, effort: 'low', schema: EDIT_SCHEMA, signal, messages: [{ role: 'user', content: (history.length ? `Earlier in this conversation:\n${history.slice(-6).map((m) => `${m.who === 'me' ? 'User' : 'You'}: ${m.text}`).join('\n')}\n\n` : '') + assistMsg(deck, cur, sel, req) }] });
export const assistPrompt = (deck, cur, sel, req) => `${SYS_EDIT}\n\n${assistMsg(deck, cur, sel, req)}\n\nReply with only one JSON object in this exact form, with no other text:\n${EDIT_TEXT}`;
// Applies edits to a deck. Every value is checked first, so a bad answer cannot break a slide.
export function applyEdits(deck, r, cur) {
  let n = 0; const col = (v) => { v = String(v).trim(); if (/^#[0-9a-f]{6}$/i.test(v)) return v; if (/^#[0-9a-f]{3}$/i.test(v)) return '#' + [...v.slice(1)].map((c) => c + c).join(''); return /^@(text|muted|accent|accent2|surface|bg|onAccent|line)$/.test(v) ? v : null; }, fl = (v, a, b) => { const x = parseFloat(v); return Number.isFinite(x) ? clamp(x, a, b) : null; };
  const orig = deck.slides.slice(), curId = deck.slides[cur]?.id;
  for (const op of Array.isArray(r.elements) ? r.elements : []) {
    const s = orig[op.slide - 1]; if (!s) continue; let e = s.elements.find((x) => x.id === op.id); const set = Object.fromEntries((Array.isArray(op.set) ? op.set : []).map((p) => [p.prop, p.value]));
    if (op.action === 'delete') { if (e) { setBound(s, e.bind, ['chart', 'table'].includes(e.bind) ? null : ''); s.elements = s.elements.filter((x) => x !== e); s.custom = true; n++; } continue; }
    if (op.action === 'add') { if (op.type === 'text' && !set.text) continue; e = { id: uid(), own: 1, type: ['shape', 'icon'].includes(op.type) ? op.type : 'text', x: 80, y: 560, w: 400, h: 60 }; if (e.type === 'text') Object.assign(e, { font: '@body', size: 22, color: s.scheme === 'accent' ? '@onAccent' : '@text', paras: toParas(set.text) }); if (e.type === 'shape') Object.assign(e, { shape: 'rect', fill: '@accent' }); if (e.type === 'icon') Object.assign(e, { icon: 'star', w: 64, h: 64, color: '@accent' }); s.elements.push(e); }
    if (!e) continue; if (Object.keys(set).some((k) => k !== 'text')) s.custom = true; n++;
    if (set.text != null && e.type === 'text' && op.action !== 'add') setText(s, e, toParas(set.text));
    const a = { w: fl(set.w, 4, W), h: fl(set.h, 2, H), x: fl(set.x, -W, W), y: fl(set.y, -H, H), size: fl(set.size, 8, 300), opacity: fl(set.opacity, 0, 1), rot: fl(set.rotation, -360, 360) }; for (const k in a) if (a[k] != null) e[k] = a[k];
    if (set.color && col(set.color)) { e.color = col(set.color); e.paras?.forEach((p) => p.forEach((q) => delete q.c)); } if (set.fill && col(set.fill)) e.type === 'text' ? e.color = col(set.fill) : e.fill = col(set.fill);
    if (set.bold != null && e.type === 'text') { e.weight = /true|1/i.test(set.bold) ? 700 : 400; } if (set.italic != null) e.italic = /true|1/i.test(set.italic); if (['start', 'center', 'end'].includes(set.align)) e.align = set.align; if (set.icon && ICON_NAMES.includes(set.icon)) e.icon = set.icon; if (set.shape && SHAPES[set.shape]) e.shape = set.shape;
    if (e.type === 'text' && set.h == null) { const m = measure(e, deck.theme).h + 2; if (op.action === 'add' || set.size != null) e.h = Math.max(op.action === 'add' ? 0 : e.h, m); }
    if (op.action === 'add') { e.x = clamp(e.x, 0, Math.max(0, W - e.w)); e.y = clamp(e.y, 0, Math.max(0, H - e.h)); }
  }
  let list = orig.slice(); const after = new Map();
  for (const op of Array.isArray(r.slides) ? r.slides : []) {
    const s = orig[op.slide - 1], at = s ? list.indexOf(s) : -1;
    if (op.action === 'replace' && s && op.content) { const x = makeSlide({ notes: s.notes, ...op.content }, deck), pic = s.elements.find((e) => e.bind === 'image' && e.src)?.src || s.keptImage, t = x.elements.find((e) => e.bind === 'image'); if (pic) t ? t.src = pic : x.keptImage = pic; Object.assign(s, x, { id: s.id, transition: s.transition, custom: false, notes: x.notes || s.notes, elements: [...x.elements, ...s.elements.filter((e) => e.own && e.type !== 'text')] }); n++; }
    else if (op.action === 'insert' && op.content) { const x = makeSlide(op.content, deck), k = after.get(op.slide) || s; list.splice(k ? list.indexOf(k) + 1 : op.slide <= 0 ? 0 : list.length, 0, x); after.set(op.slide, x); n++; }
    else if (op.action === 'delete' && at >= 0 && list.length > 1) { list.splice(at, 1); n++; }
    else if (op.action === 'move' && at >= 0) { list.splice(at, 1); list.splice(clamp((op.to || 1) - 1, 0, list.length), 0, s); n++; }
  }
  deck.slides = list; if (r.deck_title && typeof r.deck_title === 'string') { deck.title = r.deck_title.slice(0, 200); n++; }
  clearFit(); const i = list.findIndex((s) => s.id === curId); return { n, cur: i >= 0 ? i : Math.min(cur, list.length - 1), theme: r.theme && r.theme !== 'keep' && r.theme !== deck.theme.id && THEMES.some((t) => t.id === r.theme) ? clone(themeById(r.theme)) : null };
}
// ---------- Outline to slides, no AI needed ----------
export function outline(text) {
  const lines = String(text).replace(/\r/g, '').split('\n'), slides = []; let cur = null, title = '';
  const push = (t) => { cur = { layout: 'bullets', title: t, body: '', items: [] }; slides.push(cur); }, hasH = lines.some((l) => /^#{1,3}\s/.test(l));
  let blank = true; for (const raw of lines) { const l = raw.trim(); if (!l) { blank = true; continue; } const hd = l.match(/^(#{1,3})\s+(.*)/), bl = l.match(/^(?:[-*•–]|\d+[.)])\s+(.*)/);
    if (hd && hd[1].length === 1 && !title) title = hd[2]; else if (hd) push(hd[2]); else if (bl) { if (!cur) push(title || bl[1]); const [a, ...b] = bl[1].split(/:\s+/); cur.items.push({ title: b.length ? a : bl[1], text: b.join(': ') }); }
    else if (!hasH && !title) title = l; else if (!hasH && blank) push(l); else if (cur) cur.body += (cur.body ? '\n' : '') + l; else push(l); blank = false; }
  title ||= slides[0]?.title || 'Untitled presentation'; let last = '';
  for (const s of slides) { const n = s.items.length; if (n > 5) { const rest = s.items.splice(5); slides.splice(slides.indexOf(s) + 1, 0, { layout: 'bullets', title: s.title, body: '', items: rest }); } if (!s.items.length) s.layout = s.body ? (s.body.length > 160 ? 'text' : 'statement') : 'section'; else if (s.items.length >= 3 && s.items.length <= 4 && s.items.every((i) => i.text) && last !== 'cards') s.layout = 'cards'; last = s.layout; }
  return { title, slides: [{ layout: 'cover', title }, ...slides].map(normalize) };
}
