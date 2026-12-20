// Slideshow with presenter window, laser pointer, pen, overview and step-by-step reveals.
import { h, W, H, clamp } from './util.js';
import { renderSlide } from './render.js';
import { icon } from './icons.js';
let P = null;
const stepsOf = (s) => { const v = (e) => e.build || (s.reveal && e.item != null ? e.item + 1 : 0), u = [...new Set(s.elements.map(v).filter(Boolean))].sort((a, b) => a - b); return { n: u.length, at: (e) => (v(e) ? u.indexOf(v(e)) + 1 : 0) }; };
export function present(deck, from, onend) {
  if (P) return; const idx = deck.slides.map((s, i) => i).filter((i) => !deck.slides[i].hidden); if (!idx.length) idx.push(from);
  const box = h('div', { class: 'stagebox' }), laser = h('div', { class: 'laser' }), pen = h('canvas', { class: 'pen' }), black = h('div', { class: 'black' }), ov = h('div', { class: 'overview' }), prog = h('div', { class: 'prog' });
  const b = (ic, t, f) => h('button', { type: 'button', title: t, 'aria-label': t, onclick: (e) => { e.stopPropagation(); f(); e.currentTarget.blur(); } }, icon(ic, 20));
  const bar = h('div', { class: 'showbar' }, b('back', 'Previous (←)', () => step(-1)), h('span', { class: 'cnt' }), b('play', 'Next (→)', () => step(1)), b('grid', 'All slides (G)', overview), b('target', 'Laser pointer (L)', () => mode('laser')), b('pencil', 'Draw (P)', () => mode('pen')), b('laptop', 'Presenter window (S)', speaker), b('close', 'End (Esc)', end));
  const root = h('div', { class: 'show', tabindex: '-1', role: 'region', 'aria-label': 'Slideshow' }, box, pen, laser, black, prog, ov, bar); document.body.append(root); root.focus();
  P = { deck, idx, i: Math.max(0, idx.findIndex((i) => i >= from)), step: 0, t0: Date.now(), mode: '' }; if (idx.findIndex((i) => i >= from) < 0) P.i = idx.length - 1;
  const real = () => deck.slides[idx[P.i]];
  function size() { const k = Math.min(innerWidth / W, innerHeight / H); Object.assign(box.style, { width: W + 'px', height: H + 'px', transform: `translate(${(innerWidth - W * k) / 2}px, ${(innerHeight - H * k) / 2}px) scale(${k})` }); pen.width = innerWidth * devicePixelRatio; pen.height = innerHeight * devicePixelRatio; }
  function show(dir) {
    const s = real(), n = renderSlide(s, deck, idx[P.i], 'show'), st = stepsOf(s), tr = s.transition || deck.transition || 'fade';
    s.elements.forEach((e) => { const k = st.at(e); if (!k) return; const d = n.querySelector(`:scope > [data-id="${e.id}"]`); d.dataset.k = k; d.classList.add('bld'); if (k > P.step) d.classList.add('off'); });
    const old = box.lastElementChild; n.classList.add('cur'); box.append(n); [...box.children].slice(0, -2).forEach((x) => x.remove());
    if (old && tr !== 'none' && dir && !matchMedia('(prefers-reduced-motion: reduce)').matches) { n.classList.add('in-' + tr, dir > 0 ? 'fwd' : 'rev'); old.classList.add('out-' + tr, dir > 0 ? 'fwd' : 'rev'); setTimeout(() => old.remove(), 520); } else old?.remove();
    pen.getContext('2d').clearRect(0, 0, pen.width, pen.height); sync();
  }
  const sync = () => { bar.querySelector('.cnt').textContent = `${P.i + 1} / ${idx.length}`; prog.style.width = (P.i + 1) / idx.length * 100 + '%'; drawSpeaker(); };
  function step(d) {
    if (ov.classList.contains('on')) return; if (black.classList.contains('on')) { if (P.done && d > 0) return end(); P.done = false; black.textContent = ''; black.style.background = ''; black.classList.remove('on'); return; } const st = stepsOf(real());
    if (d > 0 && P.step < st.n) { P.step++; box.querySelectorAll('.cur .bld').forEach((x) => x.classList.toggle('off', +x.dataset.k > P.step)); return sync(); }
    if (d < 0 && P.step > 0) { P.step--; box.querySelectorAll('.cur .bld').forEach((x) => x.classList.toggle('off', +x.dataset.k > P.step)); return sync(); }
    if (d > 0 && P.i === idx.length - 1) { P.done = true; black.textContent = 'End of presentation. Click to close.'; black.style.background = '#000'; black.classList.add('on'); return; }
    const i = clamp(P.i + d, 0, idx.length - 1); if (i === P.i) return; P.i = i; P.step = d < 0 ? stepsOf(real()).n : 0; show(d);
  }
  function jump(i) { ov.classList.remove('on'); if (i !== P.i) { const d = i > P.i ? 1 : -1; P.i = i; P.step = 0; show(d); } }
  function overview() { const on = ov.classList.toggle('on'); if (on) { ov.replaceChildren(...idx.map((r, i) => { const s = renderSlide(deck.slides[r], deck, r, 'thumb'), w = 260; s.style.transform = `scale(${w / W})`; return h('button', { type: 'button', class: i === P.i ? 'on' : '', 'aria-label': `Slide ${i + 1}`, onclick: (e) => { e.stopPropagation(); jump(i); } }, h('div', { class: 'thumb', style: { width: w + 'px', height: w * H / W + 'px' } }, s), String(i + 1)); })); ov.querySelector('.on')?.focus(); } }
  function mode(m) { P.mode = P.mode === m ? '' : m; root.dataset.mode = P.mode; }
  // Presenter window
  function speaker() {
    if (P.win && !P.win.closed) return P.win.focus(); const w = P.win = window.open('', 'maquette-presenter', 'width=1080,height=680'); if (!w) { alert('Your browser blocked the presenter window. Allow pop-ups for this site and press S again.'); return; }
    const d = w.document; d.title = 'Presenter'; d.head.replaceChildren(...[...document.querySelectorAll('link[rel=stylesheet]')].map((l) => { const x = d.createElement('link'); x.rel = 'stylesheet'; x.href = l.href; return x; })); d.body.className = 'speaker'; w.addEventListener('keydown', key); w.addEventListener('pagehide', () => { if (P) P.win = null; }); drawSpeaker();
  }
  function drawSpeaker() {
    const w = P?.win; if (!w || w.closed) return; const s = real(), nx = idx[P.i + 1], view = (i, wd) => { const x = renderSlide(deck.slides[i], deck, i, 'thumb'); x.style.transform = `scale(${wd / W})`; return h('div', { class: 'thumb', style: { width: wd + 'px', height: wd * H / W + 'px' } }, x); };
    const st = stepsOf(s); w.document.body.replaceChildren(h('div', { class: 'sp-l' }, view(idx[P.i], 620), h('div', { class: 'sp-c' }, h('button', { onclick: () => step(-1) }, 'Back'), h('button', { class: 'go', onclick: () => step(1) }, st.n > P.step ? 'Next point' : 'Next slide'), h('b', {}, `${P.i + 1} / ${idx.length}`), h('time', {}, clock()), h('button', { onclick: () => { P.t0 = Date.now(); drawSpeaker(); } }, 'Reset timer'))), h('div', { class: 'sp-r' }, h('h2', {}, nx == null ? 'Last slide' : 'Next'), nx != null && view(nx, 320), h('div', { class: 'sp-n', dir: 'auto' }, s.notes || 'No notes for this slide.')));
  }
  const clock = () => { const s = Math.floor((Date.now() - P.t0) / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
  const tick = setInterval(() => { const t = P?.win && !P.win.closed && P.win.document.querySelector('time'); if (t) t.textContent = clock(); }, 1000);
  function key(e) {
    const k = e.key.toLowerCase(), act = { arrowright: () => step(1), arrowdown: () => step(1), pagedown: () => step(1), ' ': () => step(e.shiftKey ? -1 : 1), enter: () => step(1), arrowleft: () => step(-1), arrowup: () => step(-1), pageup: () => step(-1), backspace: () => step(-1), home: () => jump(0), end: () => jump(idx.length - 1), g: overview, l: () => mode('laser'), p: () => mode('pen'), s: speaker, b: () => { black.style.background = '#000'; black.classList.toggle('on'); }, w: () => { black.style.background = '#fff'; black.classList.toggle('on'); }, e: () => pen.getContext('2d').clearRect(0, 0, pen.width, pen.height), f: fs, escape: () => (ov.classList.contains('on') ? ov.classList.remove('on') : end()) }[k];
    if (e.metaKey || e.ctrlKey || e.altKey) return; if (ov.classList.contains('on') && (k === 'enter' || k === ' ')) return; if (/^\d$/.test(k)) { P.num = (P.num || '') + k; clearTimeout(P.nt); P.nt = setTimeout(() => { const n = +P.num; P.num = ''; if (n >= 1 && n <= idx.length) jump(n - 1); }, 600); return; }
    if (act) { e.preventDefault(); e.stopPropagation(); act(); }
  }
  function fs() { document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen?.().catch(() => {}); }
  let idle; const wake = (e) => { root.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => root.classList.add('idle'), 2200); if (P?.mode === 'laser') laser.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; };
  let last = null, sx = 0; const ink = pen.getContext('2d');
  pen.addEventListener('pointerdown', (e) => { if (P.mode !== 'pen') return; e.stopPropagation(); last = [e.clientX, e.clientY]; pen.setPointerCapture(e.pointerId); });
  pen.addEventListener('pointermove', (e) => { if (!last) return; const r = devicePixelRatio; ink.strokeStyle = deck.theme.accent2; ink.lineWidth = 4 * r; ink.lineCap = 'round'; ink.beginPath(); ink.moveTo(last[0] * r, last[1] * r); last = [e.clientX, e.clientY]; ink.lineTo(last[0] * r, last[1] * r); ink.stroke(); });
  pen.addEventListener('pointerup', () => { last = null; });
  root.addEventListener('pointermove', wake); root.addEventListener('pointerdown', (e) => { sx = e.clientX; }); root.addEventListener('click', (e) => { if (P?.mode === 'pen' || e.target.closest('.showbar,.overview')) return; const dx = e.clientX - sx; if (Math.abs(dx) > 40) return step(dx < 0 ? 1 : -1); step(e.clientX < innerWidth * .2 ? -1 : 1); });
  addEventListener('keydown', key, true); addEventListener('resize', size);
  let wasFs = false; const fsc = () => { if (document.fullscreenElement) wasFs = true; else if (wasFs) { wasFs = false; end(); } }; document.addEventListener('fullscreenchange', fsc);
  function end() { if (!P) return; const at = idx[P.i]; P.win?.close(); clearInterval(tick); clearTimeout(idle); removeEventListener('keydown', key, true); removeEventListener('resize', size); document.removeEventListener('fullscreenchange', fsc); root.remove(); P = null; if (document.fullscreenElement) document.exitFullscreen(); onend?.(at); }
  size(); show(0); fs(); wake({ clientX: 0, clientY: 0 });
}
// PDF through the browser's own print engine: text stays sharp and selectable.
export async function printDeck(deck) {
  const box = h('div', { id: 'print' }, deck.slides.map((s, i) => !s.hidden && h('div', { class: 'page' }, renderSlide(s, deck, i, 'show')))); document.body.append(box); document.body.classList.add('printing'); const t = document.title; document.title = deck.title;
  await Promise.all([...box.querySelectorAll('img')].map((i) => i.decode().catch(() => {}))); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const done = () => { box.remove(); document.body.classList.remove('printing'); document.title = t; removeEventListener('afterprint', done); }; addEventListener('afterprint', done); window.print();
}
