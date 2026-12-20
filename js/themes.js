import { mix, contrast, h } from './util.js';
// css = Google Fonts axis spec, ar = companion used for Arabic script.
export const FONTS = {
  'Newsreader': ['wght@400;500;600;700', 'serif'], 'Figtree': ['wght@400;500;600;700', 'sans'],
  'Cormorant Garamond': ['wght@400;500;600;700', 'serif'], 'Manrope': ['wght@400;500;600;700', 'sans'],
  'Archivo': ['wght@400;500;600;700;800', 'sans'], 'Playfair Display': ['wght@400;500;600;700', 'serif'],
  'Karla': ['wght@400;500;600;700', 'sans'], 'Inter Tight': ['wght@400;500;600;700', 'sans'],
  'Bricolage Grotesque': ['wght@400;500;600;700;800', 'sans'], 'DM Serif Display': ['', 'serif'],
  'DM Sans': ['wght@400;500;600;700', 'sans'], 'Space Grotesk': ['wght@400;500;600;700', 'sans'],
  'Hanken Grotesk': ['wght@400;500;600;700', 'sans'], 'Young Serif': ['', 'serif'],
  'Work Sans': ['wght@400;500;600;700', 'sans'], 'Familjen Grotesk': ['wght@400;500;600;700', 'sans'],
  'IBM Plex Sans Arabic': ['wght@400;500;600;700', 'sans'], 'Amiri': ['wght@400;700', 'serif'],
  'Cairo': ['wght@400;500;600;700;800', 'sans'],
};
const T = (id, name, mood, c, f, o) => ({ id, name, mood, bg: c[0], surface: c[1], text: c[2], muted: c[3], line: c[4], accent: c[5], onAccent: c[6], accent2: c[7], head: f[0], body: f[1], hw: f[2], hls: f[3], ...o });
export const THEMES = [
  T('viridian', 'Viridian', 'calm, refined, trustworthy', ['#f6f8f6', '#e7eeea', '#10231d', '#4d635b', '#cbd8d2', '#0b6b57', '#ffffff', '#e0a53a'], ['Newsreader', 'Figtree', 500, -.02], { radius: 6, motif: 'orbits', cover: 'accent' }),
  T('nocturne', 'Nocturne', 'cinematic, evening, premium', ['#0e1528', '#19233d', '#eef1f9', '#a3aecb', '#2c3858', '#96b6ff', '#0e1528', '#f4c58e'], ['Cormorant Garamond', 'Manrope', 600, -.01], { radius: 10, motif: 'horizon', cover: 'base' }),
  T('gallery', 'Gallery', 'Swiss, bold, confident', ['#ffffff', '#f1f1f2', '#0c0c0e', '#5d5d64', '#d9d9dd', '#d3122f', '#ffffff', '#0c0c0e'], ['Archivo', 'Archivo', 700, -.03], { radius: 0, motif: 'rule', cover: 'base' }),
  T('rosewood', 'Rosewood', 'warm, intimate, luxurious', ['#2b1119', '#3d1c26', '#f9ebe9', '#d2aeb0', '#57303b', '#f0a9a0', '#2b1119', '#d9b36c'], ['Playfair Display', 'Karla', 500, -.015], { radius: 4, motif: 'arches', cover: 'base' }),
  T('fjord', 'Fjord', 'clear, analytical, technical', ['#e9f0f4', '#d9e5ec', '#102f3e', '#46626f', '#bdd0da', '#14617f', '#ffffff', '#e2562f'], ['Inter Tight', 'Inter Tight', 600, -.025], { radius: 8, motif: 'columns', cover: 'accent' }),
  T('saffron', 'Saffron', 'energetic, friendly, young', ['#ffffff', '#fff4d6', '#211b0e', '#665c46', '#eadfbe', '#f5b315', '#211b0e', '#2f6f5e'], ['Bricolage Grotesque', 'Figtree', 700, -.03], { radius: 18, motif: 'tiles', cover: 'accent' }),
  T('lilac', 'Lilac', 'thoughtful, creative, soft', ['#f4f2fa', '#e6e1f4', '#221a3a', '#5f5679', '#d2cae6', '#5a3ea6', '#ffffff', '#e98b6d'], ['DM Serif Display', 'DM Sans', 400, -.01], { radius: 14, motif: 'orbits', cover: 'base' }),
  T('graphite', 'Graphite', 'modern, minimal, product', ['#17191c', '#23262b', '#f2f3f4', '#a8adb5', '#363a41', '#ff8562', '#17191c', '#7fd1c1'], ['Hanken Grotesk', 'Hanken Grotesk', 600, -.03], { radius: 12, motif: 'dots', cover: 'base' }),
  T('orchard', 'Orchard', 'natural, sustainable, fresh', ['#eff4e6', '#dfe9cf', '#1e2912', '#54633f', '#c6d4b0', '#47701a', '#ffffff', '#c2452c'], ['Young Serif', 'Work Sans', 400, -.015], { radius: 10, motif: 'arches', cover: 'accent' }),
  T('blueprint', 'Blueprint', 'inventive, bold, engineering', ['#1b3cb4', '#2a4bc4', '#ffffff', '#c6d2fb', '#4865cf', '#ffd94a', '#14286f', '#ff9d85'], ['Familjen Grotesk', 'Familjen Grotesk', 600, -.025], { radius: 2, motif: 'tiles', cover: 'base' }),
];
export const themeById = (id) => THEMES.find((t) => t.id === id) || THEMES[0];
// Colours are stored as tokens ('@accent', '@text/bg:60' = 60% text mixed into bg) so a new theme restyles everything.
export function color(theme, c) {
  if (!c || c === 'none') return c || 'none';
  if (c[0] !== '@') return c;
  if (c === '@accentInk') return accentInk(theme);
  const m = c.slice(1).match(/^(\w+)(?:\/(\w+):(\d+))?$/);
  if (!m) return theme.text;
  return m[2] ? mix(theme[m[1]] || theme.text, theme[m[2]] || theme.bg, m[3] / 100) : theme[m[1]] || theme.text;
}
// The accent, deepened only as far as small text needs to stay readable on this theme.
export function accentInk(t) { for (let k = 1; k > 0; k -= .06) { const c = mix(t.accent, t.text, k); if (contrast(c, t.bg) >= 4.55 && contrast(c, t.surface) >= 4.55) return c; } return t.text; }
export const chartColors = (t) => [t.accent, t.accent2, mix(t.accent, t.text, .55), mix(t.accent, t.bg, .5), mix(t.accent2, t.bg, .55), t.muted];
export const bestInk = (theme, bg) => ['text', 'onAccent', 'bg', 'accent'].map((k) => ['@' + k, contrast(theme[k], bg)]).sort((a, b) => b[1] - a[1])[0][0];
const arabicFor = (f) => (FONTS[f]?.[1] === 'serif' ? 'Amiri' : 'IBM Plex Sans Arabic');
export const fontName = (theme, f) => (f === '@head' ? theme.head : f === '@body' || !f ? theme.body : f);
export const fontStack = (theme, f) => { const n = fontName(theme, f); return `"${n}", "${arabicFor(n)}", ${FONTS[n]?.[1] === 'serif' ? 'Georgia, serif' : 'system-ui, sans-serif'}`; };
const loaded = new Map();
export const fontUrl = (n) => `https://fonts.googleapis.com/css2?family=${n.replace(/ /g, '+')}${FONTS[n]?.[0] ? ':' + FONTS[n][0] : ''}&display=swap`;
function loadFont(n, arabic) {
  const key = n + (arabic ? '+ar' : '');
  if (!FONTS[n]) return Promise.resolve();
  if (!loaded.has(key)) loaded.set(key, (async () => {
    if (!document.querySelector(`link[data-font="${n}"]`)) await new Promise((r) => {
      document.head.append(h('link', { rel: 'stylesheet', href: fontUrl(n), 'data-font': n, onload: r, onerror: r }));
    });
    const ws = (FONTS[n][0].match(/\d+/g) || ['400']);
    await Promise.all(ws.map((w) => document.fonts.load(`${w} 20px "${n}"`, arabic ? 'ابجد' : 'Aa').catch(() => {})));
  })());
  return loaded.get(key);
}
export async function ensureFonts(theme, extra = [], arabic = false) {
  const names = [...new Set([theme.head, theme.body, ...extra].filter((n) => n && n[0] !== '@'))];
  const jobs = names.map((n) => loadFont(n));
  if (arabic) for (const n of new Set(names.map(arabicFor))) jobs.push(loadFont(n, true));
  await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, 5000))]);
}
