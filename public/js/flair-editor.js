// The owner's editor for a player's title and name style, with a live preview.
import { h, modal, toast, FLAIR, flairName, flairTag } from './util.js';
import { put, loadFlair } from './api.js';
const NAME_FX = [['none', 'None'], ['glow', 'Glow'], ['pulse', 'Pulse'], ['shimmer', 'Shimmer'], ['rainbow', 'Rainbow'], ['wave', 'Wave'], ['flame', 'Flame']];
const TAG_FX = [['none', 'None'], ['shine', 'Shine'], ['pulse', 'Pulse']];
const SWATCH = ['#81b64c', '#ffd24a', '#ff8a3d', '#ff5f6d', '#c084fc', '#5dc9ff', '#2ee6a6', '#ffffff'];

export function openFlairEditor(username, onSaved) {
  const cur = FLAIR[username] || { tag: '', tagColor: '#81b64c', nameColor: '', nameFx: 'none', tagFx: 'none' };
  const st = { ...cur }; let useNameColor = !!cur.nameColor; if (!st.nameColor) st.nameColor = '#81b64c';
  const prev = h('div', { class: 'flair-prev', 'aria-live': 'polite' });
  const draw = () => {
    FLAIR[username] = { tag: st.tag, tagColor: st.tagColor, nameColor: useNameColor ? st.nameColor : '', nameFx: st.nameFx, tagFx: st.tagFx };
    prev.replaceChildren(h('span', null, flairName(username)), flairTag(username));
  };
  const text = h('input', { value: st.tag, maxLength: 16, placeholder: 'e.g. Founder, Champion, Legend', 'aria-label': 'Title', oninput: (e) => { st.tag = e.target.value; draw(); } });
  const color = (get, set, label) => { const inp = h('input', { type: 'color', style: { width: '56px', height: '34px', padding: '2px', flex: 'none' }, value: get(), 'aria-label': label, oninput: (e) => { set(e.target.value); draw(); } }); return h('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap' } }, inp, SWATCH.map((c) => h('button', { type: 'button', class: 'swatch', 'aria-label': c, style: { background: c, width: '22px', height: '22px', borderRadius: '50%', border: '2px solid var(--line)', padding: 0 }, onclick: () => { set(c); inp.value = c; draw(); } }))); };
  const sel = (opts, val, set, label) => h('select', { 'aria-label': label, onchange: (e) => { set(e.target.value); draw(); } }, opts.map(([v, l]) => h('option', { value: v, selected: v === val }, l)));
  const useCol = h('input', { type: 'checkbox', checked: useNameColor, onchange: (e) => { useNameColor = e.target.checked; draw(); } });
  draw();
  const restore = () => { if (cur.tag || cur.nameColor || cur.nameFx !== 'none') FLAIR[username] = cur; else delete FLAIR[username]; };
  const body = h('div', { class: 'col', style: { gap: '12px' } }, prev,
    h('label', { class: 'field' }, h('span', null, 'Title (next to the name, up to 16 characters)'), text),
    h('div', { class: 'field' }, h('span', null, 'Title colour'), color(() => st.tagColor, (c) => { st.tagColor = c; }, 'Title colour')),
    h('label', { class: 'field' }, h('span', null, 'Title animation'), sel(TAG_FX, st.tagFx, (v) => { st.tagFx = v; }, 'Title animation')),
    h('div', { class: 'field' }, h('label', { class: 'row', style: { gap: '8px' } }, useCol, h('span', null, 'Colour the name')), color(() => st.nameColor, (c) => { st.nameColor = c; useNameColor = true; useCol.checked = true; }, 'Name colour')),
    h('label', { class: 'field' }, h('span', null, 'Name animation'), sel(NAME_FX, st.nameFx, (v) => { st.nameFx = v; }, 'Name animation')));
  let saved = false;
  const m = modal('Title and name style: ' + username, body, { onClose: () => { if (!saved) restore(); }, actions: [
    h('button', { class: 'btn ghost danger', onclick: async () => { try { await put(`/api/admin/flair/${encodeURIComponent(username)}`, { tag: '', nameColor: '', nameFx: 'none', tagFx: 'none' }); saved = true; delete FLAIR[username]; toast('Style removed', 'success'); m.close(); await loadFlair(); onSaved?.(); } catch (e) { toast(e.message, 'error'); } } }, 'Remove'),
    h('button', { class: 'btn primary', onclick: async () => { try { await put(`/api/admin/flair/${encodeURIComponent(username)}`, { tag: st.tag, tagColor: st.tagColor, nameColor: useNameColor ? st.nameColor : '', nameFx: st.nameFx, tagFx: st.tagFx }); saved = true; toast('Style saved', 'success'); m.close(); await loadFlair(); onSaved?.(); } catch (e) { toast(e.message, 'error'); } } }, 'Save')] });
}
