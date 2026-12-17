// The owner's editor for a player's title and name style, with a live preview.
import { h, modal, toast, FLAIR, flairName, flairTag } from './util.js';
import { put, loadFlair } from './api.js';
const NAME_FX = [['none', 'None'], ['glow', 'Glow'], ['pulse', 'Pulse'], ['shimmer', 'Shimmer'], ['rainbow', 'Rainbow'], ['wave', 'Wave'], ['flame', 'Flame']];
const TAG_FX = [['none', 'None'], ['shine', 'Shine'], ['pulse', 'Pulse']];
// Ready-made roles: one click fills the title, colours and animations, which can then be adjusted.
export const PRESETS = [
  { tag: 'Foundation Team', tagColor: '#81b64c', nameColor: '#a8e063', nameFx: 'shimmer', tagFx: 'shine' },
  { tag: 'Founder', tagColor: '#ffd24a', nameColor: '#ffd24a', nameFx: 'glow', tagFx: 'shine' },
  { tag: 'Developer', tagColor: '#5dc9ff', nameColor: '#5dc9ff', nameFx: 'none', tagFx: 'none' },
  { tag: 'Designer', tagColor: '#c084fc', nameColor: '#c084fc', nameFx: 'none', tagFx: 'none' },
  { tag: 'Moderator', tagColor: '#ff8a3d', nameColor: '#ff8a3d', nameFx: 'none', tagFx: 'none' },
  { tag: 'Support', tagColor: '#2ee6a6', nameColor: '#2ee6a6', nameFx: 'none', tagFx: 'none' },
  { tag: 'Tester', tagColor: '#9aa0a6', nameColor: '', nameFx: 'none', tagFx: 'none' },
  { tag: 'Partner', tagColor: '#ff5f6d', nameColor: '#ff5f6d', nameFx: 'pulse', tagFx: 'none' },
  { tag: 'Champion', tagColor: '#ffb000', nameColor: '#ffb000', nameFx: 'wave', tagFx: 'shine' },
  { tag: 'Legend', tagColor: '#ff6a00', nameColor: '#ff8a3d', nameFx: 'flame', tagFx: 'pulse' },
  { tag: 'Coach', tagColor: '#81b64c', nameColor: '#81b64c', nameFx: 'none', tagFx: 'none' },
  { tag: 'Streamer', tagColor: '#b388ff', nameColor: '#b388ff', nameFx: 'glow', tagFx: 'none' },
  { tag: 'Community Hero', tagColor: '#ffd24a', nameColor: '', nameFx: 'rainbow', tagFx: 'shine' },
  { tag: 'Puzzle Master', tagColor: '#5dc9ff', nameColor: '#5dc9ff', nameFx: 'shimmer', tagFx: 'none' },
  { tag: 'Club Leader', tagColor: '#2ee6a6', nameColor: '', nameFx: 'none', tagFx: 'none' },
  { tag: 'Tournament Host', tagColor: '#ff8a3d', nameColor: '', nameFx: 'none', tagFx: 'pulse' },
  { tag: 'Translator', tagColor: '#7be495', nameColor: '', nameFx: 'none', tagFx: 'none' },
  { tag: 'Veteran', tagColor: '#c9b037', nameColor: '#c9b037', nameFx: 'none', tagFx: 'none' },
  { tag: 'Rising Star', tagColor: '#ff5fa2', nameColor: '', nameFx: 'glow', tagFx: 'none' },
  { tag: 'Helper', tagColor: '#9bd1ff', nameColor: '', nameFx: 'none', tagFx: 'none' },
];
const SWATCH = ['#81b64c', '#ffd24a', '#ff8a3d', '#ff5f6d', '#c084fc', '#5dc9ff', '#2ee6a6', '#ffffff'];

export function openFlairEditor(username, onSaved) {
  const cur = FLAIR[username] || { tag: '', tagColor: '#81b64c', nameColor: '', nameFx: 'none', tagFx: 'none' };
  const st = { ...cur }; let useNameColor = !!cur.nameColor; if (!st.nameColor) st.nameColor = '#81b64c';
  const prev = h('div', { class: 'flair-prev', 'aria-live': 'polite' });
  const draw = () => {
    FLAIR[username] = { tag: st.tag, tagColor: st.tagColor, nameColor: useNameColor ? st.nameColor : '', nameFx: st.nameFx, tagFx: st.tagFx };
    prev.replaceChildren(h('span', null, flairName(username)), flairTag(username));
  };
  let selTag, selName, colTag, colName;
  const text = h('input', { value: st.tag, maxLength: 16, placeholder: 'e.g. Founder, Champion, Legend', 'aria-label': 'Title', oninput: (e) => { st.tag = e.target.value; draw(); } });
  const color = (get, set, label, ref) => { const inp = h('input', { type: 'color', style: { width: '56px', height: '34px', padding: '2px', flex: 'none' }, value: get(), 'aria-label': label, oninput: (e) => { set(e.target.value); draw(); } }); if (ref) ref(inp); return h('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap' } }, inp, SWATCH.map((c) => h('button', { type: 'button', class: 'swatch', 'aria-label': c, style: { background: c, width: '22px', height: '22px', borderRadius: '50%', border: '2px solid var(--line)', padding: 0 }, onclick: () => { set(c); inp.value = c; draw(); } }))); };
  const sel = (opts, val, set, label, ref) => { const el = h('select', { 'aria-label': label, onchange: (e) => { set(e.target.value); draw(); } }, opts.map(([v, l]) => h('option', { value: v, selected: v === val }, l))); if (ref) ref(el); return el; };
  const useCol = h('input', { type: 'checkbox', checked: useNameColor, onchange: (e) => { useNameColor = e.target.checked; draw(); } });
  draw();
  const restore = () => { if (cur.tag || cur.nameColor || cur.nameFx !== 'none') FLAIR[username] = cur; else delete FLAIR[username]; };
  const apply = (p) => { st.tag = p.tag; st.tagColor = p.tagColor; st.nameFx = p.nameFx; st.tagFx = p.tagFx; useNameColor = !!p.nameColor; if (p.nameColor) st.nameColor = p.nameColor; text.value = p.tag; colTag.value = p.tagColor; colName.value = st.nameColor; selTag.value = p.tagFx; selName.value = p.nameFx; useCol.checked = useNameColor; draw(); };
  const roles = h('div', { class: 'field' }, h('span', null, 'Ready-made roles'), h('div', { class: 'role-chips' }, PRESETS.map((p) => { const chip = h('button', { type: 'button', class: 'role-chip', onclick: () => apply(p) }, p.tag); chip.style.setProperty('--tc', p.tagColor); return chip; })));
  const body = h('div', { class: 'col', style: { gap: '12px' } }, prev, roles,
    h('label', { class: 'field' }, h('span', null, 'Title (next to the name, up to 16 characters)'), text),
    h('div', { class: 'field' }, h('span', null, 'Title colour'), color(() => st.tagColor, (c) => { st.tagColor = c; }, 'Title colour', (e) => { colTag = e; })),
    h('label', { class: 'field' }, h('span', null, 'Title animation'), sel(TAG_FX, st.tagFx, (v) => { st.tagFx = v; }, 'Title animation', (e) => { selTag = e; })),
    h('div', { class: 'field' }, h('label', { class: 'row', style: { gap: '8px' } }, useCol, h('span', null, 'Colour the name')), color(() => st.nameColor, (c) => { st.nameColor = c; useNameColor = true; useCol.checked = true; }, 'Name colour', (e) => { colName = e; })),
    h('label', { class: 'field' }, h('span', null, 'Name animation'), sel(NAME_FX, st.nameFx, (v) => { st.nameFx = v; }, 'Name animation', (e) => { selName = e; })));
  let saved = false;
  const m = modal('Title and name style: ' + username, body, { onClose: () => { if (!saved) restore(); }, actions: [
    h('button', { class: 'btn ghost danger', onclick: async () => { try { await put(`/api/admin/flair/${encodeURIComponent(username)}`, { tag: '', nameColor: '', nameFx: 'none', tagFx: 'none' }); saved = true; delete FLAIR[username]; toast('Style removed', 'success'); m.close(); await loadFlair(); onSaved?.(); } catch (e) { toast(e.message, 'error'); } } }, 'Remove'),
    h('button', { class: 'btn primary', onclick: async () => { try { await put(`/api/admin/flair/${encodeURIComponent(username)}`, { tag: st.tag, tagColor: st.tagColor, nameColor: useNameColor ? st.nameColor : '', nameFx: st.nameFx, tagFx: st.tagFx }); saved = true; toast('Style saved', 'success'); m.close(); await loadFlair(); onSaved?.(); } catch (e) { toast(e.message, 'error'); } } }, 'Save')] });
}
