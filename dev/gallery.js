import { THEMES, ensureFonts } from '../js/themes.js';
import { makeSlide } from '../js/layouts.js';
import { thumb, overflows } from '../js/render.js';
import { TEMPLATES } from '../js/templates.js';
const g = document.getElementById('g'), q = new URLSearchParams(location.search), only = q.get('theme'), tpl = q.get('t');
window.bad = [];
for (const th of THEMES.filter((t) => !only || t.id === only)) {
  await ensureFonts(th, [], true);
  const deck = { theme: th, footer: { num: true } };
  for (const t of TEMPLATES.filter((t) => !tpl || t.name === tpl)) t.slides.forEach((c, i) => { const s = makeSlide(c, deck); g.append(thumb(s, deck, i, 400)); s.elements.forEach((e) => { if (e.type === 'text' && overflows(e, th)) bad.push([th.id, t.name, i, e.bind]); }); });
}
window.done = true;
