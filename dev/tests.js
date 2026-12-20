// Run in the browser: dev/tests.html. Layouts depend on real text measurement, so they are tested in a real browser.
import { THEMES, ensureFonts, color } from '../js/themes.js';
import { makeSlide, LAYOUTS, normalize, relayout } from '../js/layouts.js';
import { checkSlide } from '../js/check.js';
import { contrast, W, H, clone } from '../js/util.js';
import { toParas, toText, fromDOM } from '../js/rich.js';
import { partialSlides, parseReply, applyEdits, outline } from '../js/ai.js';
import { S, newDeck } from '../js/store.js';
import { buildPptx } from '../js/pptx.js';
import { TEMPLATES } from '../js/templates.js';
const fails = []; let n = 0; const ok = (c, m) => { n++; if (!c) fails.push(m); }; const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)}`);
const w = (s, k) => Array.from({ length: k }, (_, i) => s.split(' ')[i % s.split(' ').length]).join(' ');
const en = 'Responsible organisations consistently communicate measurable improvements before requesting additional investment', ar = 'تعمل المؤسسات المسؤولة على تحسين الخدمات وتطوير المهارات بشكل مستمر';
const sample = (layout, t, k, items) => ({ layout, kicker: w(t, 2), title: w(t, Math.round(7 * k)), subtitle: w(t, Math.round(9 * k)), body: w(t, Math.round(24 * k)), image: 'x', items: Array.from({ length: items }, (_, i) => ({ title: w(t, Math.round(4 * k)), text: layout === 'compare' ? Array.from({ length: 4 }, () => w(t, Math.round(5 * k))).join('\n') : w(t, Math.round(13 * k)), value: ['97.5%', '$1.2M', '2026', '48'][i % 4], icon: 'star' })), chart: { type: ['column', 'bar', 'line', 'area', 'donut'][items % 5], unit: '%', labels: ['North region', 'South', 'East', 'West'], series: [{ name: 'A', values: [10, -4, 22, 30] }, { name: 'B', values: [5, 8, 12, 9] }].slice(0, 1 + items % 2) }, table: { rows: Array.from({ length: 6 }, () => Array.from({ length: 4 }, () => w(t, 3))) } });
const COUNT = { agenda: [2, 5], bullets: [1, 3, 5], cards: [2, 3, 4, 6], steps: [3, 5], timeline: [3, 4, 6], stats: [1, 2, 3, 4], compare: [2], chart: [0, 3] };
for (const th of THEMES) {
  await ensureFonts(th, [], true);
  for (const [a, b] of [['text', 'bg'], ['muted', 'bg'], ['text', 'surface'], ['muted', 'surface'], ['onAccent', 'accent']]) ok(contrast(th[a], th[b]) >= 4.5, `${th.id}: ${a} on ${b} contrast ${contrast(th[a], th[b]).toFixed(2)}`);
  for (const [lang, t] of [['en', en], ['ar', ar]]) for (const k of [.5, 1, 1.5]) for (const l of Object.keys(LAYOUTS)) for (const c of COUNT[l] || [0]) {
    const deck = { ...newDeck('t', th.id), rtl: lang === 'ar' }, s = makeSlide(sample(l, t, k, c), deck); ok(s.layout === l, `${l} became ${s.layout}`);
    for (const p of checkSlide(s, deck)) if (p.level === 2 || /runs off/.test(p.msg)) fails.push(`${th.id}/${lang}/${k}/${l}/${c}: ${p.msg}`);
    ok(s.elements.every((e) => [e.x, e.y, e.w, e.h].every(Number.isFinite) && e.w > 0 && e.h > 0), `${th.id}/${l}/${c}: bad geometry`); relayout(s, deck); n++;
  }
}
// Content cleaning
eq(normalize({ layout: 'chart' }).layout, 'statement', 'chart without data'); eq(normalize({ layout: 'NOPE', items: ['a'] }).items[0].title, 'a', 'string items'); eq(normalize(null).layout, 'statement', 'null content');
eq(normalize({ layout: 'chart', chart: { type: 'x', labels: ['a'], series: [{ values: ['1,200'] }] } }).chart.series[0].values[0], 1200, 'text numbers');
// Rich text
eq(toText(toParas('a **b** c\nd'), true), 'a **b** c\nd', 'rich round trip'); const div = document.createElement('div'); div.innerHTML = 'one<div>two <b>bold</b></div><div><br></div><div>three</div>'; eq(toText(fromDOM(div), true), 'one\ntwo **bold**\n\nthree', 'dom to text');
const dirty = new DOMParser().parseFromString('<img src=x onerror=alert(1)><b onclick=x>hi</b>', 'text/html').body; eq(fromDOM(dirty), [[{ t: 'hi', b: 1 }]], 'no markup stored');
// AI parsing
eq(partialSlides('{"title":"a","slides":[{"t":"x}"},{"t":"y","c":{"d":1}},{"t":"z').length, 2, 'partial stream'); eq(parseReply('Sure!\n```json\n{"a":[1,2,],}\n```').a, [1, 2], 'pasted reply'); try { parseReply('none'); ok(false, 'bad reply accepted'); } catch { ok(true); }
const o = outline('# My talk\n## First\n- One: detail\n- Two\n## Second\nA sentence'); eq([o.title, o.slides.length, o.slides[1].items.length, o.slides[1].items[0].text, o.slides[2].layout], ['My talk', 3, 2, 'detail', 'statement'], 'outline'); eq(outline('Trip plan\n\nDay one\n- Museum\n- Lunch\n\nDay two\n- Beach').slides.length, 3, 'plain outline');
// Assistant edits, including wrong ones
const d = newDeck('x', 'viridian'); await ensureFonts(d.theme); d.slides = TEMPLATES[0].slides.map((s) => makeSlide(s, d)); S.deck = d; const id = d.slides[0].elements.find((e) => e.bind === 'title').id;
let r = applyEdits(d, { elements: [{ action: 'update', slide: 1, id, set: [{ prop: 'text', value: 'New' }, { prop: 'color', value: 'javascript:1' }, { prop: 'size', value: 'huge' }] }, { action: 'update', slide: 99, id: 'zz', set: [] }, { action: 'add', slide: 1, id: '', type: 'shape', set: [{ prop: 'shape', value: 'star' }, { prop: 'x', value: '5000' }] }], slides: [{ action: 'delete', slide: 2 }, { action: 'insert', slide: 1, content: { layout: 'statement', title: 'Added' } }, { action: 'replace', slide: 3, content: { layout: 'bullets', title: 'R', items: [{ title: 'a' }] } }] }, 2);
eq([d.slides[0].content.title, d.slides.length, d.slides[1].content.title, d.slides[2].content.title, r.cur], ['New', 7, 'Added', 'R', 2], 'apply edits'); ok(d.slides[0].elements.every((e) => e.x <= W && e.y <= H), 'added item stays on slide'); applyEdits(d, {}, 0); applyEdits(d, { slides: 'x', elements: null }, 0);
// PowerPoint: every part is well-formed XML
for (const t of TEMPLATES) { const dk = newDeck(t.title + ' & <co>', t.theme); await ensureFonts(dk.theme); dk.slides = t.slides.map((s) => makeSlide(s, dk)); const buf = new Uint8Array(await (await buildPptx(dk)).arrayBuffer()), dv = new DataView(buf.buffer); let p = 0, parts = 0; while (dv.getUint32(p, true) === 0x04034b50) { const size = dv.getUint32(p + 18, true), nl = dv.getUint16(p + 26, true), name = new TextDecoder().decode(buf.subarray(p + 30, p + 30 + nl)), data = buf.subarray(p + 30 + nl, p + 30 + nl + size); if (/xml|rels/.test(name)) { const x = new TextDecoder().decode(data); ok(!new DOMParser().parseFromString(x, 'text/xml').querySelector('parsererror'), `${t.name} ${name} is not valid XML`); ok(!/NaN|undefined/.test(x), `${t.name} ${name} has a broken value`); } parts++; p += 30 + nl + size; } ok(parts > 20, 'zip parts'); }
void clone; void color; window.result = { n, fails: fails.length, list: [...new Set(fails)].slice(0, 400) };
document.getElementById('out').textContent = fails.length ? `${fails.length} of ${n} failed\n\n` + [...new Set(fails)].join('\n') : `All ${n} checks passed`;
