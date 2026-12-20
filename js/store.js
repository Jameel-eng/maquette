import { uid, clone, isRTL } from './util.js';
import { ensureFonts, themeById } from './themes.js';
import { assets, clearFit } from './render.js';
import { makeSlide, relayout } from './layouts.js';

export const S = { deck: null, cur: 0, sel: new Set(), editing: null };
const subs = new Set(); export const on = (f) => subs.add(f); export const emit = (why = '') => subs.forEach((f) => f(why));
export const slide = () => S.deck?.slides[S.cur];
export const selected = () => (slide()?.elements || []).filter((e) => S.sel.has(e.id));
// ---------- Local database ----------
let dbp; const db = () => (dbp ||= new Promise((res, rej) => { const r = indexedDB.open('maquette', 1); r.onupgradeneeded = () => { r.result.createObjectStore('decks', { keyPath: 'id' }); r.result.createObjectStore('assets'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
const tx = async (store, mode, f) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(store, mode), q = f(t.objectStore(store)); t.oncomplete = () => res(q?.result); t.onerror = t.onabort = () => rej(t.error); }); };
export const listDecks = async () => (await tx('decks', 'readonly', (s) => s.getAll())).sort((a, b) => b.updated - a.updated);
export const putDeck = (d) => tx('decks', 'readwrite', (s) => s.put(clone(d)));
export const deckAssets = (d) => [...new Set(d.slides.flatMap((s) => [s.bgImage, s.keptImage, ...s.elements.map((e) => e.src)]).filter(Boolean))];
export async function removeDeck(id) {
  const all = await listDecks(), gone = all.find((d) => d.id === id), kept = new Set(all.filter((d) => d.id !== id).flatMap(deckAssets));
  await tx('decks', 'readwrite', (s) => s.delete(id));
  for (const a of gone ? deckAssets(gone) : []) if (!kept.has(a)) await tx('assets', 'readwrite', (s) => s.delete(a));
}
export async function addAsset(data) { const id = uid() + uid(); assets.set(id, data); await tx('assets', 'readwrite', (s) => s.put(data, id)); return id; }
export async function loadAssets(deck) { for (const id of deckAssets(deck)) if (!assets.has(id)) { const v = await tx('assets', 'readonly', (s) => s.get(id)); if (v) assets.set(id, v); } }
let timer, pending = false; export let saveState = 'Saved';
const mark = (s) => { saveState = s; document.dispatchEvent(new CustomEvent('savestate')); };
export async function flush() { clearTimeout(timer); if (!pending || !S.deck) return; pending = false; try { S.deck.updated = Date.now(); await putDeck(S.deck); mark('Saved'); } catch { pending = true; mark('Could not save'); } }
const save = () => { pending = true; mark('Saving'); clearTimeout(timer); timer = setTimeout(flush, 500); };
addEventListener('visibilitychange', () => document.hidden && flush()); addEventListener('pagehide', flush);
// ---------- History ----------
let undoS = [], redoS = [], lastKey = null, lastT = 0;
export const canUndo = () => undoS.length > 0, canRedo = () => redoS.length > 0;
export function snap(key) { const now = Date.now(); if (!(key && key === lastKey && now - lastT < 900)) { undoS.push(JSON.stringify(S.deck)); if (undoS.length > 120) undoS.shift(); } lastKey = key || null; lastT = now; redoS = []; }
export function change(fn, key) { snap(key); fn(S.deck, slide()); save(); emit('change'); }
export function touched() { save(); emit('change'); }
function travel(from, to) {
  if (!from.length) return; to.push(JSON.stringify(S.deck)); S.deck = JSON.parse(from.pop()); lastKey = null;
  S.cur = Math.min(S.cur, S.deck.slides.length - 1); const ids = new Set(slide().elements.map((e) => e.id)); S.sel = new Set([...S.sel].filter((i) => ids.has(i)));
  save(); prepFonts(S.deck).then(() => emit('history'));
}
export const undo = () => travel(undoS, redoS), redo = () => travel(redoS, undoS);
export function open(deck) { S.deck = deck; S.cur = 0; S.sel.clear(); S.editing = null; undoS = []; redoS = []; lastKey = null; emit('open'); }
export function go(i) { const n = Math.max(0, Math.min(S.deck.slides.length - 1, i)); if (n === S.cur) return; S.cur = n; S.sel.clear(); emit('slide'); }
export function select(ids, add) { const all = slide().elements, want = new Set(add ? S.sel : []); for (const id of ids) { const g = all.find((e) => e.id === id)?.group, set = g ? all.filter((e) => e.group === g).map((e) => e.id) : [id]; const off = add && want.has(id); set.forEach((i) => (off ? want.delete(i) : want.add(i))); } S.sel = want; emit('select'); }
// ---------- Decks ----------
export async function prepFonts(deck) { const t = JSON.stringify(deck.slides); await ensureFonts(deck.theme, [...t.matchAll(/"font":"([^@"][^"]*)"/g)].map((m) => m[1]), /[\u0600-\u06ff]/.test(t + (deck.rtl ? 'ا' : ''))); clearFit(); }
export function newDeck(title, themeId) { return { id: uid() + uid(), v: 1, title: title || 'Untitled presentation', theme: clone(themeById(themeId)), transition: 'fade', footer: { num: true, text: '' }, slides: [], created: Date.now(), updated: Date.now() }; }
export async function deckFromSpecs(title, themeId, specs) {
  const d = newDeck(title, themeId); d.rtl = isRTL(title + specs.map((s) => s.title).join(' '));
  await ensureFonts(d.theme, [], d.rtl || /[\u0600-\u06ff]/.test(JSON.stringify(specs))); clearFit();
  d.slides = specs.map((s) => makeSlide(s, d)); return d;
}
export async function setTheme(theme) {
  await ensureFonts(theme, [], /[\u0600-\u06ff]/.test(JSON.stringify(S.deck.slides))); clearFit();
  change((d) => { d.theme = clone(theme); d.slides.forEach((s) => { if (!s.custom && s.content) relayout(s, d); }); }, null); emit('theme');
}
