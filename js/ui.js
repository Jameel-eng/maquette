import { h, $ } from './util.js';
import { icon } from './icons.js';
export const btn = (label, onclick, o = {}) => h('button', { type: 'button', class: 'btn ' + (o.class || ''), onclick, title: o.title, disabled: o.disabled, 'aria-label': o.aria }, o.icon && icon(o.icon, o.size || 17), label);
export const ibtn = (ic, title, onclick, o = {}) => h('button', { type: 'button', class: 'ibtn ' + (o.class || ''), onclick, title, 'aria-label': title, disabled: o.disabled, 'aria-pressed': o.on == null ? null : String(!!o.on) }, icon(ic, o.size || 18));
export function toast(msg, act) {
  const t = h('div', { class: 'toast', role: 'status' }, h('span', {}, msg), act && h('button', { type: 'button', onclick: () => { act.run(); t.remove(); } }, act.label));
  let box = $('#toasts'); if (!box) document.body.append(box = h('div', { id: 'toasts' })); box.replaceChildren(t); setTimeout(() => t.remove(), act ? 8000 : 4200);
}
export function modal(title, body, o = {}) {
  const d = h('dialog', { tabindex: '-1', autofocus: true, class: 'modal ' + (o.class || ''), 'aria-label': title }, h('header', {}, h('h2', {}, title), ibtn('close', 'Close', () => d.close())), h('div', { class: 'mbody' }, body), o.actions && h('footer', {}, o.actions));
  d.addEventListener('close', () => { d.remove(); o.onclose?.(); }); d.addEventListener('mousedown', (e) => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal(); return d;
}
export function confirmBox(title, text, yes) { return new Promise((r) => { let ok = false; const d = modal(title, h('p', {}, text), { class: 'small', onclose: () => r(ok), actions: [btn('Cancel', () => d.close()), btn(yes, () => { ok = true; d.close(); }, { class: 'danger' })] }); }); }
let openMenu;
export function closeMenu() { openMenu?.remove(); openMenu = null; }
export function menu(anchor, content, o = {}) {
  const same = openMenu?.anchor === anchor && anchor.nodeType; closeMenu(); if (same) return;
  const m = h('div', { class: 'menu ' + (o.class || ''), role: 'menu' }, Array.isArray(content) ? content.map((i) => i === '-' ? h('hr') : i.nodeType ? i : h('button', { type: 'button', role: 'menuitem', class: i.danger ? 'danger' : '', disabled: i.disabled, onclick: () => { closeMenu(); i.run(); } }, i.icon && icon(i.icon, 17), h('span', {}, i.label), i.key && h('kbd', {}, i.key))) : content);
  document.body.append(m); m.anchor = anchor; openMenu = m;
  const r = anchor.nodeType ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y }, b = m.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(o.end ? r.right - b.width : r.left, innerWidth - b.width - 8)) + 'px';
  m.style.top = Math.max(8, r.bottom + 6 + b.height > innerHeight ? Math.max(8, r.top - b.height - 6) : r.bottom + 6) + 'px';
  if (Array.isArray(content)) m.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
}
addEventListener('pointerdown', (e) => { if (openMenu && !openMenu.contains(e.target) && !(openMenu.anchor.contains?.(e.target))) closeMenu(); }, true);
addEventListener('keydown', (e) => { if (!openMenu) return; if (e.key === 'Escape') { closeMenu(); e.stopPropagation(); } if (/^Arrow(Up|Down)$/.test(e.key)) { const b = [...openMenu.querySelectorAll('button:not(:disabled)')], i = b.indexOf(document.activeElement); if (i >= 0) { b[(i + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length].focus(); e.preventDefault(); e.stopPropagation(); } } }, true);
