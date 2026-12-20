// One geometry source: the same path commands draw the SVG on screen and the native shape in PowerPoint.
const K = .5523;
export function ell(cx, cy, rx, ry, ccw) {
  const k = K, p = [['M', cx + rx, cy],
    ['C', cx + rx, cy + ry * k, cx + rx * k, cy + ry, cx, cy + ry], ['C', cx - rx * k, cy + ry, cx - rx, cy + ry * k, cx - rx, cy],
    ['C', cx - rx, cy - ry * k, cx - rx * k, cy - ry, cx, cy - ry], ['C', cx + rx * k, cy - ry, cx + rx, cy - ry * k, cx + rx, cy], ['Z']];
  if (!ccw) return p;
  return [['M', cx + rx, cy], ['C', cx + rx, cy - ry * k, cx + rx * k, cy - ry, cx, cy - ry], ['C', cx - rx * k, cy - ry, cx - rx, cy - ry * k, cx - rx, cy],
    ['C', cx - rx, cy + ry * k, cx - rx * k, cy + ry, cx, cy + ry], ['C', cx + rx * k, cy + ry, cx + rx, cy + ry * k, cx + rx, cy], ['Z']];
}
const poly = (w, h, pts) => [...pts.map(([x, y], i) => [i ? 'L' : 'M', x * w, y * h]), ['Z']];
export function roundRect(x, y, w, h, r) {
  r = Math.max(0, Math.min(r || 0, w / 2, h / 2)); const c = r * (1 - K);
  if (!r) return [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']];
  return [['M', x + r, y], ['L', x + w - r, y], ['C', x + w - c, y, x + w, y + c, x + w, y + r], ['L', x + w, y + h - r], ['C', x + w, y + h - c, x + w - c, y + h, x + w - r, y + h],
    ['L', x + r, y + h], ['C', x + c, y + h, x, y + h - c, x, y + h - r], ['L', x, y + r], ['C', x, y + c, x + c, y, x + r, y], ['Z']];
}
export const SHAPES = {
  rect: (w, h, o) => roundRect(0, 0, w, h, o.radius),
  ellipse: (w, h) => ell(w / 2, h / 2, w / 2, h / 2),
  ring: (w, h, o) => { const t = Math.min(w, h) * (o.thick || .12); return [...ell(w / 2, h / 2, w / 2, h / 2), ...ell(w / 2, h / 2, w / 2 - t, h / 2 - t, true)]; },
  quarter: (w, h) => [['M', 0, 0], ['C', w * K, 0, w, h * (1 - K), w, h], ['L', 0, h], ['Z']],
  half: (w, h) => [['M', 0, h], ['C', 0, h * (1 - K), w / 2 * (1 - K), 0, w / 2, 0], ['C', w / 2 * (1 + K), 0, w, h * (1 - K), w, h], ['Z']],
  arch: (w, h) => { const r = Math.min(w / 2, h), c = r * (1 - K); return [['M', 0, h], ['L', 0, r], ['C', 0, c, w / 2 - r * K, 0, w / 2, 0], ['C', w / 2 + r * K, 0, w, c, w, r], ['L', w, h], ['Z']]; },
  triangle: (w, h) => poly(w, h, [[.5, 0], [1, 1], [0, 1]]),
  diamond: (w, h) => poly(w, h, [[.5, 0], [1, .5], [.5, 1], [0, .5]]),
  hexagon: (w, h) => poly(w, h, [[.25, 0], [.75, 0], [1, .5], [.75, 1], [.25, 1], [0, .5]]),
  star: (w, h) => poly(w, h, Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .21 : .5; return [.5 + r * Math.cos(a), .5 + r * Math.sin(a)]; })),
  arrow: (w, h) => { const d = Math.min(h * .6, w * .6) / w; return poly(w, h, [[0, .3], [1 - d, .3], [1 - d, 0], [1, .5], [1 - d, 1], [1 - d, .7], [0, .7]]); },
  chevron: (w, h) => { const d = Math.min(h * .45, w * .5) / w; return poly(w, h, [[0, 0], [1 - d, 0], [1, .5], [1 - d, 1], [0, 1], [d, .5]]); },
  bubble: (w, h, o) => { const b = h * .8, r = Math.min(o.radius || 16, b / 2); const p = roundRect(0, 0, w, b, r); return [...p.slice(0, -1), ['Z'], ['M', w * .18, b - 1], ['L', w * .18, h], ['L', w * .34, b - 1], ['Z']]; },
  dots: (w, h) => { const n = 6, m = Math.max(1, Math.round(n * h / w)), g = w / n, out = []; for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) out.push(...ell(g * (x + .5), g * (y + .5), g * .13, g * .13)); return out; },
  line: (w, h) => [['M', 0, h / 2], ['L', w, h / 2]],
};
export const SHAPE_NAMES = { rect: 'Rectangle', ellipse: 'Circle', ring: 'Ring', line: 'Line', arrow: 'Arrow', chevron: 'Chevron', triangle: 'Triangle', diamond: 'Diamond', hexagon: 'Hexagon', star: 'Star', bubble: 'Speech bubble', quarter: 'Quarter circle', half: 'Half circle', arch: 'Arch', dots: 'Dot grid' };
export const shapePath = (el) => (SHAPES[el.shape] || SHAPES.rect)(el.w, el.h, el);
const n = (v) => Math.round(v * 100) / 100;
export const toD = (cmds) => cmds.map((c) => c[0] + c.slice(1).map(n).join(' ')).join('');
export function slice(cx, cy, r0, r1, a0, a1) {
  const P = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)], out = [['M', ...P(r1, a0)]];
  const arc = (r, s, e) => { const k = Math.max(1, Math.ceil(Math.abs(e - s) / (Math.PI / 2))), d = (e - s) / k, t = 4 / 3 * Math.tan(d / 4);
    for (let i = 0; i < k; i++) { const a = s + d * i, b = a + d; const [x0, y0] = P(r, a), [x1, y1] = P(r, b); out.push(['C', x0 - t * r * Math.sin(a), y0 + t * r * Math.cos(a), x1 + t * r * Math.sin(b), y1 - t * r * Math.cos(b), x1, y1]); } };
  arc(r1, a0, a1);
  if (r0 > 0) { out.push(['L', ...P(r0, a1)]); arc(r0, a1, a0); } else out.push(['L', cx, cy]);
  out.push(['Z']); return out;
}
