// Tiny DOM helpers. Text is ALWAYS inserted with textContent / text nodes, never innerHTML, so user content cannot inject markup.
import { iconize } from './drawings.js';
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && k !== 'list') { try { el[k] = v; } catch { el.setAttribute(k, v); } }
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, kids);
  return el;
}
export function append(el, kids) {
  for (const k of kids.flat(Infinity)) { if (k == null || k === false) continue; if (k instanceof Node) { el.append(k); continue; } const t = String(k), ic = iconize(el, t); if (ic) el.append(...ic); else el.append(document.createTextNode(t)); }
  return el;
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
export const svgEl = (markup) => { const t = document.createElement('template'); t.innerHTML = markup.trim(); return t.content.firstChild; }; // trusted constants only

export function fmtClock(ms, tenths = true) {
  ms = Math.max(0, ms); const s = ms / 1000;
  if (s >= 3600) return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const m = Math.floor(s / 60), sec = Math.floor(s % 60);
  if (s < 10 && tenths) return `${m}:${String(sec).padStart(2, '0')}.${Math.floor((s * 10) % 10)}`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}
export const fmtTc = (i, inc) => `${i % 60 === 0 && i >= 60 ? i / 60 : i < 60 ? i + 's' : (i / 60).toFixed(1)}${i % 60 === 0 || i < 60 ? '' : ''}+${inc}`;
export function ago(ts) { const s = (Date.now() - ts) / 1000; if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s / 60)}m ago`; if (s < 86400) return `${Math.floor(s / 3600)}h ago`; if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`; return new Date(ts).toLocaleDateString(); }
export const fmtDate = (ts) => new Date(ts).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
export const cap = (s) => s ? s[0].toUpperCase() + s.slice(1) : s;
export const CAT_ICON = { bullet: '⚡', blitz: '🔥', rapid: '⏱', classical: '🏛', puzzle: '🧩' };

// ---- toasts & modals
let toastBox;
export function toast(msg, kind = 'info', ms = 3800) {
  if (!toastBox) toastBox = document.body.appendChild(h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }));
  const t = h('div', { class: 'toast ' + kind }, msg); toastBox.append(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, ms);
}
export function modal(title, body, { actions = [], onClose, wide = false } = {}) {
  const back = h('div', { class: 'modal-back', onclick: (e) => { if (e.target === back) close(); } });
  const box = h('div', { class: 'modal' + (wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'modal-head' }, h('h3', null, title), h('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: () => close() }, '✕')),
    h('div', { class: 'modal-body' }, body), actions.length ? h('div', { class: 'modal-actions' }, actions) : null);
  back.append(box); document.body.append(back);
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  function close() { document.removeEventListener('keydown', onKey); back.remove(); onClose?.(); }
  setTimeout(() => (box.querySelector('input,button.primary,button') || box).focus?.(), 30);
  return { close, box };
}
export function confirmBox(title, text, okLabel = 'Confirm') {
  return new Promise((res) => { let done = false; const m = modal(title, h('p', null, text), { onClose: () => { if (!done) res(false); }, actions: [h('button', { class: 'btn', onclick: () => m.close() }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => { done = true; m.close(); res(true); } }, okLabel)] }); });
}
export function promptBox(title, label, { value = '', type = 'text', okLabel = 'OK', textarea = false } = {}) {
  return new Promise((res) => {
    let done = false; const inp = textarea ? h('textarea', { rows: 6, value }) : h('input', { type, value, onkeydown: (e) => { if (e.key === 'Enter') ok(); } });
    const ok = () => { done = true; m.close(); res(inp.value); };
    const m = modal(title, h('label', { class: 'field' }, h('span', null, label), inp), { onClose: () => { if (!done) res(null); }, actions: [h('button', { class: 'btn', onclick: () => m.close() }, 'Cancel'), h('button', { class: 'btn primary', onclick: ok }, okLabel)] });
  });
}
export const spinner = () => h('div', { class: 'spinner', role: 'progressbar', 'aria-label': 'Loading' });
export function errorBox(msg) { return h('div', { class: 'card error-box' }, h('strong', null, 'Something went wrong'), h('p', null, msg)); }
export function download(name, text, type = 'text/plain') { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); }
// Turn any photo (including big iPhone shots / HEIC) into a small square JPEG data URL.
export async function photoToAvatar(f, px = 384, maxBytes = 120_000) {
  if (!f) throw new Error('No image chosen.');
  if (f.size > 80 * 1024 * 1024) throw new Error('That file is too large to read (80 MB maximum).');
  let src, done = () => {};
  try { src = await createImageBitmap(f, { imageOrientation: 'from-image' }); done = () => src.close?.(); } catch (e) { src = null; }
  if (!src) {
    const url = URL.createObjectURL(f); done = () => URL.revokeObjectURL(url);
    src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That image could not be read. Try a JPEG or PNG.')); i.src = url; });
  }
  try {
    const w = src.naturalWidth || src.width, hh = src.naturalHeight || src.height, side = Math.min(w, hh); if (!side) throw new Error('That image could not be read.');
    const out = Math.min(px, side), c = document.createElement('canvas'); c.width = c.height = out; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, out, out); g.imageSmoothingQuality = 'high'; g.drawImage(src, (w - side) / 2, (hh - side) / 2, side, side, 0, 0, out, out);
    let q = 0.88, data = c.toDataURL('image/jpeg', q);
    while (data.length * 0.75 > maxBytes && q > 0.4) { q -= 0.08; data = c.toDataURL('image/jpeg', q); }
    return data;
  } finally { done(); }
}
export function pickFile(accept) { return new Promise((res) => { const i = h('input', { type: 'file', accept, onchange: () => res(i.files[0] || null) }); i.click(); }); }
const GLYPHS = { king: '♚', queen: '♛', rook: '♜', bishop: '♝', knight: '♞', pawn: '♟' };
// Avatar values: a data URL / image URL (photo), or "preset:<kind>[:#rrggbb]" where kind is a piece name or "letter".
export function parseAvatar(src) { const m = /^preset:([a-z0-9-]{1,20})(?::(#[0-9a-fA-F]{6}))?$/.exec(src || ''); return m ? { kind: m[1], color: m[2] || null } : null; }
export const avatarValue = (kind, color) => 'preset:' + kind + (color ? ':' + color.toLowerCase() : '');
const inkOn = (hex) => { const n = parseInt(hex.slice(1), 16), l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; return l > 0.62 ? '#14161c' : '#ffffff'; };
export const AVATAR_COLORS = ['#2f8f9d', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#64748b', '#1f2937', '#f5f5f4'];
export const avatar = (u, size = 32) => {
  const name = u?.username || '?'; const src = u?.avatar;
  const pre = parseAvatar(src);
  if (src && !pre) return h('img', { class: 'avatar', src, alt: '', width: size, height: size, style: { width: size + 'px', height: size + 'px' } });
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0) * 7, 0) % 360;
  const icon = pre ? GLYPHS[pre.kind] || null : null;
  const bg = pre?.color || `hsl(${hue} 45% 38%)`;
  return h('span', { class: 'avatar init', style: { width: size + 'px', height: size + 'px', fontSize: size * 0.5 + 'px', background: bg, color: pre?.color ? inkOn(pre.color) : '' }, 'aria-hidden': 'true' }, icon || name[0].toUpperCase());
};
/** Colour picker for premade avatars: swatches, a custom colour and a reset. onPick(colorOrNull). */
export function avatarColorPicker(current, onPick) {
  const sw = (c) => h('button', { class: 'av-swatch' + (current?.toLowerCase() === c ? ' on' : ''), type: 'button', style: { background: c }, 'aria-label': 'Background colour ' + c, 'aria-pressed': current?.toLowerCase() === c, onclick: () => onPick(c) });
  const custom = h('input', { type: 'color', class: 'av-swatch-custom', value: current || '#2f8f9d', 'aria-label': 'Custom background colour', onchange: () => onPick(custom.value) });
  return h('div', { class: 'av-swatches', role: 'group', 'aria-label': 'Avatar background colour' }, h('span', { class: 'muted small' }, 'Background'), ...AVATAR_COLORS.map(sw), custom, h('button', { class: 'btn ghost small', type: 'button', onclick: () => onPick(null) }, 'Reset'));
}
/** Button that switches a board between moving pieces and drawing arrows/circles with taps. iOS only. */
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/** iPhone/iPad have no right-click, so only they get this button; everywhere else right-click (or Shift/Ctrl/Alt + right-click) draws. */
export function drawToggle(getBoard) {
  if (!isIOS()) return document.createDocumentFragment();
  const sync = () => { const on = !!getBoard()?.drawMode; b.setAttribute('aria-pressed', on); b.classList.toggle('primary', on); b.textContent = on ? '✏ Drawing' : '✏ Draw'; };
  const b = h('button', { class: 'btn ghost small', type: 'button', title: 'Draw arrows and circles. While on, drag between squares for an arrow or tap one square for a circle. Hold Shift, Ctrl or Alt for other colours. Turning it off clears your drawings.', onclick: () => { const bd = getBoard(); if (!bd) return; bd.setDrawMode(!bd.drawMode); sync(); } }, '✏ Draw');
  sync(); return b;
}
// ---- custom titles and name styles the owner gives to players (filled from /api/flair by api.js)
export const FLAIR = {};
/** The player's name, in their colour and animation when they have one. */
export function flairName(name) {
  const fl = FLAIR[name]; if (!fl || (!fl.nameColor && fl.nameFx === 'none')) return document.createTextNode(name);
  const el = h('span', { class: 'fl-name' + (fl.nameFx !== 'none' ? ' fx-' + fl.nameFx : '') }); if (fl.nameColor) el.style.setProperty('--nc', fl.nameColor);
  if (fl.nameFx === 'wave') [...name].forEach((c, i) => { const l = h('span', { class: 'fl-l' }, c); l.style.animationDelay = i * 0.08 + 's'; el.append(l); }); else el.append(name);
  return el;
}
/** The title pill that sits next to the name, or null. */
export function flairTag(name) {
  const fl = FLAIR[name]; if (!fl || !fl.tag) return null;
  const el = h('span', { class: 'utag' + (fl.tagFx !== 'none' ? ' tfx-' + fl.tagFx : ''), title: 'Title' }, fl.tag); el.style.setProperty('--tc', fl.tagColor || '#81b64c'); return el;
}
export function userLink(name, extra) {
  const link = h('a', { class: 'ulink', href: '#/u/' + encodeURIComponent(name) }, flairName(name), extra), tag = flairTag(name);
  return tag ? h('span', { class: 'uflair' }, link, tag) : link;
}
export function tabs(items, active, onSelect) {
  const el = h('div', { class: 'tabs', role: 'tablist' }, items.map(([id, label]) => h('button', { class: 'tab' + (id === active ? ' active' : ''), role: 'tab', 'aria-selected': id === active, onclick: () => { $$('.tab', el).forEach((b) => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); }); const b = el.querySelector(`[data-id="${id}"]`); b.classList.add('active'); b.setAttribute('aria-selected', 'true'); onSelect(id); }, dataset: { id } }, label)));
  return el;
}
export const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

import { badgeInfo } from '/shared/badges.js';
// ---- Badges -------------------------------------------------------------------------------------------------------
// Achievement medals come in four tiers (bronze, silver, gold, legend); the tier sets the colour of the rim.
const TIER = { 'first-game': 'bronze', 'first-friend': 'bronze', 'join-club': 'bronze', 'lesson-1': 'bronze', 'puzzle-10': 'bronze', 'first-win': 'bronze', 'tournament-play': 'silver', 'ten-wins': 'silver', 'puzzle-streak-10': 'silver', 'rush-20': 'silver', 'checkmate-fast': 'silver', 'lesson-all-beginner': 'silver', 'rating-1600': 'silver',
  'puzzle-100': 'gold', 'beat-ai-expert': 'gold', 'rating-1800': 'gold', 'upset': 'gold', 'tournament-win': 'legend' };
export const achTier = (id) => TIER[id] || 'bronze';
// a = { id, name, icon, description }; locked shows a padlock and greys the medal out.
export const medal = (a, { locked = false, note = '' } = {}) => h('div', { class: `medal ${achTier(a.id)}${locked ? ' locked' : ''}`, title: (a.description || '') + (note ? ' \u2014 ' + note : ''), tabindex: 0 },
  h('span', { class: 'medal-disc', 'aria-hidden': 'true' }, h('span', { class: 'medal-icon' }, locked ? '\ud83d\udd12' : a.icon || '\ud83c\udfc5')), h('span', { class: 'medal-name' }, a.name), a.description && locked ? h('span', { class: 'medal-desc' }, a.description) : null);
// Community badges (thank-you badges given by the owner/admins; not staff roles). ids = array of badge ids.
// compact: icons only, at most `max` of them, with a "+n" chip; otherwise every badge with its name.
export const communityBadges = (ids, { compact = true, max = 3 } = {}) => {
  const list = (ids || []).map(badgeInfo).filter(Boolean); if (!list.length) return null;
  const one = (b) => h('span', { class: 'cbadge clickable ' + b.tone, role: 'button', tabindex: 0, title: b.name + ' \u2014 ' + b.desc, onclick: (e) => { e.preventDefault(); e.stopPropagation(); explainBadge(b); }, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); explainBadge(b); } } }, h('span', { 'aria-hidden': 'true' }, b.icon), compact ? h('span', { class: 'sr-only' }, b.name) : [' ', b.name]);
  const shown = compact ? list.slice(0, max) : list;
  return h('span', { class: 'cbadges' }, shown.map(one), compact && list.length > max ? h('span', { class: 'cbadge more', title: list.slice(max).map((b) => b.name).join(', ') }, '+' + (list.length - max)) : null);
};
// Click a badge to see what it means.
const ROLE_INFO = { owner: ['\u265b', 'Owner', 'Runs Rookery. Can manage everything on the site.'], coowner: ['\u2655', 'Co-owner', 'Helps the owner run Rookery, with nearly every owner and admin power.'], admin: ['\u26e8', 'Admin', 'A Rookery staff member who manages players, badges and settings.'], mod: ['\u2694', 'Mod', 'A Rookery moderator who keeps games and chat fair and friendly.'] };
function explainBadge(b) { modal(b.name, h('div', { class: 'badge-explain' }, h('div', { class: 'badge-big ' + b.tone, 'aria-hidden': 'true' }, b.icon), h('p', null, h('strong', null, b.desc)), h('p', { class: 'muted small' }, 'A community badge. It is a thank-you from Rookery and gives no special powers.'))); }
function explainRole(kind) { const [i, n, d] = ROLE_INFO[kind]; modal(n, h('div', { class: 'badge-explain' }, h('div', { class: 'badge-big gold', 'aria-hidden': 'true' }, i), h('p', null, h('strong', null, d)), h('p', { class: 'muted small' }, 'A staff badge: staff can help with problems and enforce the rules.'))); }
// Role badge next to a name: owner (crown, animated gold), admin (shield), mod. Pass the user or a role string.
export const roleBadge = (u) => { const kind = u?.owner ? 'owner' : (typeof u === 'string' ? u : u?.role); const L = { owner: ['\u265b', 'Owner'], coowner: ['\u2655', 'Co-owner'], admin: ['\u26e8', 'Admin'], mod: ['\u2694', 'Mod'] }[kind]; return L ? h('span', { class: 'rbadge clickable ' + kind, role: 'button', tabindex: 0, title: L[1] + ' of Rookery \u2014 click to see what this means', onclick: (e) => { e.preventDefault(); e.stopPropagation(); explainRole(kind); }, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); explainRole(kind); } } }, h('span', { 'aria-hidden': 'true' }, L[0]), ' ', L[1]) : null; };
