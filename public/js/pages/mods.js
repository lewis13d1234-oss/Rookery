// Mod workshop: design your own pieces with a small safe move language, then play a modded game with them.
import { h, clear, toast, modal } from '../util.js';
import { state } from '../api.js';
import { pieceSvg } from '../pieces.js';
import { play, meow } from '../sound.js';
import { celebrate } from '../confetti.js';
import { ModGame, BUILTIN, ROLES, ROLE_NAMES, TEMPLATES, LIMITS, parseRules, cleanPiece, ParseError, pickMove, sqName, FILES } from '/shared/modchess.js';

const KEY_PIECES = 'rk_mod_pieces', KEY_ARMY = 'rk_mod_army';
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const svgUri = (c, t) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(pieceSvg(c, t, state.prefs?.pieces || 'rook'));
const BUILTIN_NAMES = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };

/** The little picture of a piece: the normal set for built-ins, a coloured token with its glyph for custom pieces. */
function pieceEl(defs, id, color) {
  const d = defs[id];
  if (!d || d.builtin) return h('img', { class: 'mm-img', src: svgUri(color, id), alt: '', draggable: 'false' });
  const w = color === 'w';
  const el = h('span', { class: 'mp shape-' + d.shape }, h('span', { class: 'mp-in' }, d.glyph));
  el.style.setProperty('--ring', d.ring); el.style.setProperty('--fill', w ? d.light : d.dark); el.style.setProperty('--ink', w ? d.dark : d.light); return el;
}

/** Draw an 8x8 board into host. marks: { sel, targets: Map(sq -> isCapture), last: [from, to], check } */
function drawBoard(host, defs, board, { orientation = 'w', onSquare, marks = {}, coords = true, label = 'Board' } = {}) {
  host.replaceChildren(); host.classList.add('mm-board'); host.setAttribute('role', 'grid'); host.setAttribute('aria-label', label);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const f = orientation === 'w' ? x : 7 - x, r = orientation === 'w' ? 7 - y : y, i = r * 8 + f, p = board[i];
    const cls = ['mm-sq', (f + r) % 2 ? 'lt' : 'dk']; if (marks.sel === i) cls.push('sel'); if (marks.last && marks.last.includes(i)) cls.push('last'); if (marks.check === i) cls.push('chk');
    const t = marks.targets && marks.targets.get(i); if (t !== undefined) cls.push(t ? 'cap' : 'tgt');
    const b = h('button', { type: 'button', class: cls.join(' '), 'aria-label': sqName(i) + (p ? ' ' + (defs[p.t]?.name || p.t) + (p.c === 'w' ? ' white' : ' black') : ''), onclick: onSquare ? () => onSquare(i) : null, tabindex: onSquare ? '0' : '-1' });
    if (p) b.append(pieceEl(defs, p.t, p.c));
    if (coords && (x === 0 || y === 7)) b.append(h('span', { class: 'mm-co' }, x === 0 && y === 7 ? sqName(i) : x === 0 ? String(r + 1) : FILES[f]));
    host.append(b);
  }
}

const emptyPiece = () => ({ id: '', name: 'My piece', glyph: '★', rules: 'slide(diag)\nleap(1,2)', royal: false, promote: 'none', value: 0, ring: '#d8932a', light: '#f4efe3', dark: '#2a2620', shape: 'round', note: '' });
const GLYPHS = ['★', '\u{1F409}', '\u{1F984}', '\u{1F3F9}', '\u{1F47B}', '\u{1F6E1}', '⚡', '\u{1F40E}', '\u{1F4A3}', '\u{1F9F1}', '\u{1F985}', '\u{1F577}', '\u{1F9D9}', '\u{1F52E}', '\u{1F680}', '\u{1F9A0}'];
const PRESETS = [
  { name: 'Classic chess', army: {} },
  { name: 'Amazon queen', need: ['Amazon'], army: { q: 'Amazon' } },
  { name: 'Cannon corps', need: ['Cannon'], army: { r: 'Cannon' } },
  { name: 'Archbishop and Chancellor', need: ['Archbishop', 'Chancellor'], army: { b: 'Archbishop', r: 'Chancellor' } },
  { name: 'Ghost rooks', need: ['Ghost'], army: { r: 'Ghost' } },
  { name: 'Teleport chaos', need: ['Teleporter', 'Soldier'], army: { q: 'Teleporter', p: 'Soldier' } },
  { name: 'Dragon court', need: ['Dragon King', 'Amazon'], army: { k: 'Dragon King', q: 'Amazon' } },
];

export default async function mods(root, ctx) {
  ctx.setTitle('Mod workshop');
  let pieces = load(KEY_PIECES, []).map((p) => { try { return cleanPiece(p); } catch { return null; } }).filter(Boolean);
  let army = load(KEY_ARMY, {}); let tab = 'workshop', draft = null, editingId = '', game = null, gameOpts = null, picked = null;
  const persist = () => { save(KEY_PIECES, pieces); save(KEY_ARMY, army); };
  const defsAll = () => { const o = {}; for (const [k, v] of Object.entries(BUILTIN)) o[k] = { ...v, name: BUILTIN_NAMES[k], shape: 'round' }; for (const p of pieces) o[p.id] = p; return o; };
  const view = h('div'), tabs = h('div', { class: 'seg mm-tabs', role: 'tablist' });
  const setTab = (t) => { tab = t; render(); };
  const header = () => h('div', null, h('h1', null, 'Mod workshop'),
    h('p', { class: 'muted' }, 'Invent pieces with a few lines of rules, give them a look, and play a modded game with them. Everything stays on this device until you export it.'));

  function render() {
    clear(tabs); for (const [id, label] of [['workshop', '\u{1F9EA} Piece workshop'], ['play', '♟ Modded game']]) tabs.append(h('button', { class: tab === id ? 'on' : '', role: 'tab', 'aria-selected': String(tab === id), onclick: () => setTab(id) }, label));
    clear(view); view.append(tab === 'workshop' ? workshop() : playTab());
  }

  // ------------------------------------------------------------------------------- workshop
  function workshop() {
    if (!draft) { draft = emptyPiece(); editingId = ''; }
    const wrap = h('div', { class: 'mm-work' });
    // piece list
    const list = h('div', { class: 'card mm-list' }, h('h2', null, 'Your pieces'));
    if (!pieces.length) list.append(h('p', { class: 'muted small' }, 'Nothing here yet. Start from a template, or write your own on the right.'));
    const defs = defsAll();
    for (const p of pieces) list.append(h('button', { type: 'button', class: 'mm-item' + (editingId === p.id ? ' on' : ''), onclick: () => { draft = { ...p }; editingId = p.id; render(); } },
      h('span', { class: 'mm-item-ico' }, pieceEl(defs, p.id, 'w')), h('span', null, h('strong', null, p.name), p.royal ? h('span', { class: 'chip small' }, 'royal') : null, h('div', { class: 'muted small' }, p.rules.split('\n')[0].slice(0, 40)))));
    const tplSel = h('select', { 'aria-label': 'Start from a template', onchange: (e) => { const t = TEMPLATES.find((x) => x.name === e.target.value); if (t) { draft = { ...emptyPiece(), ...t, id: '' }; editingId = ''; render(); } } },
      h('option', { value: '' }, 'Start from a template…'), ...TEMPLATES.map((t) => h('option', { value: t.name }, t.name + ' — ' + t.blurb)));
    list.append(h('div', { class: 'mm-actions' }, h('button', { class: 'btn small primary', onclick: () => { draft = emptyPiece(); editingId = ''; render(); } }, '+ New piece'), tplSel,
      h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: importDialog }, 'Import'), pieces.length ? h('button', { class: 'btn small', onclick: () => exportDialog(pieces, 'Export all pieces') }, 'Export all') : null)));
    wrap.append(list, editor());
    return wrap;
  }

  function editor() {
    const d = draft, card = h('div', { class: 'card mm-editor' });
    const msg = h('div', { class: 'mm-msg', 'aria-live': 'polite' }), previewHost = h('div'), previewInfo = h('p', { class: 'muted small' });
    let at = 27, blockers = false, asBlack = false;
    const validate = () => { try { const a = parseRules(d.rules); const kinds = [...new Set(a.map((x) => x.kind))]; msg.className = 'mm-msg ok'; msg.textContent = `${a.length} move rule${a.length === 1 ? '' : 's'} understood (${kinds.join(', ')}).`; return true; }
      catch (e) { msg.className = 'mm-msg bad'; msg.textContent = e instanceof ParseError ? e.message : 'Something is wrong with the rules.'; return false; } };
    const drawPreview = () => {
      const ok = validate(); const def = { ...d, id: 'c_prev', shape: d.shape, builtin: false }; const defs = { ...defsAll(), c_prev: def };
      const color = asBlack ? 'b' : 'w', b = Array(64).fill(null); b[at] = { t: 'c_prev', c: color, m: false };
      if (blockers) { const foe = color === 'w' ? 'b' : 'w'; for (const s of ['b6', 'f6', 'd7', 'g3', 'c2', 'a4']) { const i = (Number(s[1]) - 1) * 8 + FILES.indexOf(s[0]); if (i !== at) b[i] = { t: 'p', c: foe, m: true }; }
        for (const s of ['c4', 'e5', 'g5', 'd3']) { const i = (Number(s[1]) - 1) * 8 + FILES.indexOf(s[0]); if (i !== at) b[i] = { t: 'p', c: color, m: true }; } }
      let targets = new Map(); if (ok) { try { const g = new ModGame({ defs: { c_prev: { ...def } }, board: b }); g.turn = color; for (const m of g.pseudo(at)) targets.set(m.to, m.capture); } catch { /* invalid draft */ } }
      drawBoard(previewHost, defs, b, { orientation: 'w', marks: { sel: at, targets }, onSquare: (i) => { if (!b[i]) { at = i; drawPreview(); } }, label: 'Move preview' });
      previewInfo.textContent = ok ? `From ${sqName(at)} this piece can move to ${targets.size} square${targets.size === 1 ? '' : 's'}. Click an empty square to move it.` : 'Fix the rules to see the moves.';
    };
    const field = (label, input, help) => h('label', { class: 'mm-field' }, h('span', null, label), input, help ? h('small', { class: 'muted' }, help) : null);
    const bind = (el, key, fn) => { el.addEventListener('input', () => { d[key] = fn ? fn(el) : el.value; drawPreview(); renderToken(); }); return el; };
    const tokenHost = h('div', { class: 'mm-token' }); const renderToken = () => { tokenHost.replaceChildren(h('div', { class: 'mm-tok' }, pieceEl({ c_x: { ...d, builtin: false } }, 'c_x', 'w')), h('div', { class: 'mm-tok' }, pieceEl({ c_x: { ...d, builtin: false } }, 'c_x', 'b'))); };
    const name = bind(h('input', { class: 'input', maxlength: LIMITS.name, value: d.name, 'aria-label': 'Piece name' }), 'name');
    const glyph = bind(h('input', { class: 'input mm-glyph', maxlength: 8, value: d.glyph, 'aria-label': 'Glyph' }), 'glyph');
    const rules = bind(h('textarea', { class: 'input mm-code', rows: 6, spellcheck: false, autocapitalize: 'off', autocomplete: 'off', 'aria-label': 'Piece rules', value: d.rules, placeholder: 'slide(diag)\nleap(1,2)' }), 'rules');
    const royal = bind(h('input', { type: 'checkbox', checked: !!d.royal }), 'royal', (e) => e.checked);
    const promote = bind(h('select', { 'aria-label': 'Promotion' }, ...[['none', 'Never promotes'], ['q', 'Becomes the Queen slot piece'], ['r', 'Becomes the Rook slot piece'], ['b', 'Becomes the Bishop slot piece'], ['n', 'Becomes the Knight slot piece']].map(([v, l]) => h('option', { value: v, selected: d.promote === v }, l))), 'promote');
    const value = bind(h('input', { class: 'input', type: 'number', min: 0, max: 2000, step: 10, value: d.value || '', placeholder: 'auto', 'aria-label': 'Value for the computer' }), 'value', (e) => Number(e.value) || 0);
    const shape = bind(h('select', { 'aria-label': 'Token shape' }, ...['round', 'shield', 'square', 'diamond'].map((s) => h('option', { value: s, selected: d.shape === s }, s[0].toUpperCase() + s.slice(1)))), 'shape');
    const colour = (key, label) => field(label, bind(h('input', { type: 'color', value: d[key], 'aria-label': label }), key));
    const glyphRow = h('div', { class: 'mm-glyphs' }, GLYPHS.map((g) => h('button', { type: 'button', class: 'mm-gbtn', 'aria-label': 'Use ' + g, onclick: () => { d.glyph = g; glyph.value = g; renderToken(); drawPreview(); } }, g)));
    const help = h('details', { class: 'mm-help' }, h('summary', null, 'Move language cheat sheet'), h('div', { class: 'small' },
      h('p', null, 'One move rule per line (or separate them with ;). Everything after // is a comment.'),
      h('ul', null, ...[['slide(dirs)', 'any distance along each direction: slide(orth) is a rook, slide(diag,3) goes up to 3 squares'], ['step(dirs)', 'one square: step(all) is a king'], ['leap(a,b)', 'jump a and b squares, mirrored every way: leap(1,2) is a knight'], ['jump(dx,dy)', 'one single jump, facing forward: jump(1,2)'],
        ['cannon(dirs)', 'moves freely, captures by hopping exactly one piece'], ['first(dir,n)', 'moves up to n squares, only on its first move: first(F,2)'], ['teleport()', 'any empty square']].map(([a, b]) => h('li', null, h('code', null, a), ' — ' + b))),
      h('p', null, 'Directions: N S E W NE NW SE SW, or facing forward F B L R FL FR BL BR, or groups orth diag all fwd back side.'), h('p', null, 'Add after a rule: ', h('code', null, 'move'), ' (no captures), ', h('code', null, 'capture'), ' (captures only), ', h('code', null, 'through'), ' (slides past pieces).'),
      h('p', null, 'A pawn is: ', h('code', null, 'step(F) move; step(FL,FR) capture; first(F,2)'))));
    const onSave = () => {
      if (!validate()) { toast('Fix the rules first', 'error'); return; }
      let clean; try { clean = cleanPiece({ ...d, id: editingId || undefined }); } catch (e) { toast(e.message, 'error'); return; }
      const ix = pieces.findIndex((p) => p.id === clean.id); if (ix >= 0) pieces[ix] = clean; else pieces.push(clean); draft = { ...clean }; editingId = clean.id; persist(); toast('Piece saved'); render();
    };
    const onDelete = () => { if (!editingId) return; pieces = pieces.filter((p) => p.id !== editingId); for (const r of ROLES) if (army[r] === editingId) delete army[r]; persist(); draft = null; editingId = ''; toast('Piece deleted'); render(); };
    const onCopy = () => { draft = { ...d, name: (d.name + ' copy').slice(0, LIMITS.name), id: '' }; editingId = ''; render(); toast('Copied. Save it to keep the copy.'); };
    card.append(h('h2', null, editingId ? 'Edit piece' : 'New piece'), h('div', { class: 'mm-top' }, tokenHost, h('div', { class: 'mm-top-fields' }, field('Name', name), field('Glyph', glyph))), glyphRow,
      field('Rules', rules, 'Plain words only. Nothing you write here can run as code.'), msg, help,
      h('div', { class: 'mm-grid2' }, field('Promotion', promote, 'What it turns into on the far rank.'), field('Value for the computer', value, 'Leave empty to work it out from its moves.')),
      h('label', { class: 'mm-check' }, royal, h('span', null, 'Royal: if it is attacked and cannot escape, you lose (like a king)')),
      h('div', { class: 'mm-grid3' }, field('Token shape', shape), colour('ring', 'Ring'), colour('light', 'White side'), colour('dark', 'Black side')),
      h('div', { class: 'row mm-btns' }, h('button', { class: 'btn primary', onclick: onSave }, editingId ? 'Save changes' : 'Save piece'), editingId ? h('button', { class: 'btn', onclick: onCopy }, 'Duplicate') : null,
        editingId ? h('button', { class: 'btn', onclick: () => exportDialog([pieces.find((p) => p.id === editingId)], 'Export piece') }, 'Export') : null, editingId ? h('button', { class: 'btn danger', onclick: () => { if (confirm('Delete ' + d.name + '?')) onDelete(); } }, 'Delete') : null));
    const pv = h('div', { class: 'card mm-preview' }, h('h2', null, 'Move preview'), previewHost, previewInfo,
      h('div', { class: 'row' }, h('label', { class: 'mm-check' }, h('input', { type: 'checkbox', onchange: (e) => { blockers = e.target.checked; drawPreview(); } }), h('span', null, 'Add blockers and targets')), h('label', { class: 'mm-check' }, h('input', { type: 'checkbox', onchange: (e) => { asBlack = e.target.checked; drawPreview(); } }), h('span', null, 'Play as Black'))));
    renderToken(); drawPreview(); return h('div', { class: 'mm-edit-col' }, card, pv);
  }

  function exportDialog(list, title) {
    const text = JSON.stringify({ rookeryPieces: 1, pieces: list.map(({ id, ...rest }) => rest) }, null, 1);
    const ta = h('textarea', { class: 'input mm-code', rows: 12, readonly: true, 'aria-label': 'Piece data' }, text); ta.value = text;
    modal(title, h('div', null, h('p', { class: 'muted small' }, 'Copy this text and send it to a friend. They can paste it into Import.'), ta), { actions: [h('button', { class: 'btn primary', onclick: async () => { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { ta.select(); toast('Press Ctrl+C to copy'); } } }, 'Copy')] });
  }
  function importDialog() {
    const ta = h('textarea', { class: 'input mm-code', rows: 10, 'aria-label': 'Paste piece data', placeholder: 'Paste exported pieces here' });
    modal('Import pieces', h('div', null, h('p', { class: 'muted small' }, 'Paste text from Export. Imported pieces are checked and cleaned first.'), ta), { actions: [h('button', { class: 'btn primary', onclick: () => {
      try { const raw = JSON.parse(ta.value); const arr = Array.isArray(raw) ? raw : Array.isArray(raw.pieces) ? raw.pieces : [raw]; if (arr.length > 40) throw new ParseError('That is too many pieces at once (40 at most).');
        const clean = arr.map((p) => cleanPiece({ ...p, id: undefined })); const room = 60 - pieces.length; if (clean.length > room) throw new ParseError('You can keep up to 60 pieces.');
        pieces.push(...clean); persist(); document.querySelector('.modal-back')?.remove(); toast(clean.length + ' piece' + (clean.length === 1 ? '' : 's') + ' imported'); render();
      } catch (e) { toast(e instanceof ParseError ? e.message : 'That does not look like piece data.', 'error'); } } }, 'Import')] });
  }

  // ------------------------------------------------------------------------------- modded game
  function playTab() {
    const defs = defsAll(), wrap = h('div', { class: 'mm-play' });
    if (game) { wrap.append(gameView()); return wrap; }
    const opts = gameOpts || (gameOpts = { opp: 'computer', level: 2, side: 'w' });
    const chosen = {}; const sels = {};
    const options = (role) => [...Object.values(defs)].filter((d) => (role === 'k' ? d.royal : true));
    const army0 = { ...army };
    const card = h('div', { class: 'card' }, h('h2', null, 'Build your army'), h('p', { class: 'muted small' }, 'Both sides use the same army. Pick which piece fills each slot; the king slot needs a royal piece.'));
    const grid = h('div', { class: 'mm-army' });
    for (const r of ROLES) {
      const sel = h('select', { 'aria-label': ROLE_NAMES[r], onchange: () => { army[r] = sel.value; persist(); render(); } }, ...options(r).map((d) => h('option', { value: d.id, selected: (army0[r] || r) === d.id }, d.name)));
      sels[r] = sel; chosen[r] = army0[r] && defs[army0[r]] ? army0[r] : r;
      grid.append(h('div', { class: 'mm-slot' }, h('div', { class: 'mm-slot-ico' }, pieceEl(defs, chosen[r], 'w')), h('span', { class: 'muted small' }, ROLE_NAMES[r]), sel));
    }
    const presets = h('div', { class: 'mm-presets' }, PRESETS.map((p) => h('button', { class: 'btn small', onclick: () => {
      for (const nm of p.need || []) if (!pieces.some((x) => x.name === nm)) { const t = TEMPLATES.find((x) => x.name === nm); if (t) pieces.push(cleanPiece({ ...t, id: undefined })); }
      army = {}; for (const [r, nm] of Object.entries(p.army)) army[r] = pieces.find((x) => x.name === nm).id; persist(); render(); toast(p.name + ' loaded'); } }, p.name)));
    const seg = (key, items) => h('div', { class: 'seg' }, items.map(([v, l]) => h('button', { class: opts[key] === v ? 'on' : '', onclick: () => { opts[key] = v; render(); } }, l)));
    const preview = h('div', { class: 'mm-army-prev' }); const g0 = (() => { try { return new ModGame({ defs: Object.fromEntries(pieces.map((p) => [p.id, p])), army: chosen }); } catch (e) { return e; } })();
    if (g0 instanceof Error) preview.append(h('p', { class: 'mm-msg bad' }, g0.message)); else drawBoard(preview, defs, g0.board, { coords: false, label: 'Starting position' });
    card.append(grid, h('p', { class: 'muted small' }, 'Quick armies:'), presets, preview);
    const optsCard = h('div', { class: 'card' }, h('h2', null, 'Game'), h('div', { class: 'mm-opt' }, h('span', null, 'Opponent'), seg('opp', [['computer', 'Computer'], ['friend', 'Friend on this device']])),
      opts.opp === 'computer' ? h('div', { class: 'mm-opt' }, h('span', null, 'Strength'), seg('level', [[1, 'Easy'], [2, 'Medium'], [3, 'Hard']])) : null,
      opts.opp === 'computer' ? h('div', { class: 'mm-opt' }, h('span', null, 'You play'), seg('side', [['w', 'White'], ['b', 'Black'], ['r', 'Random']])) : null,
      h('p', { class: 'muted small' }, 'Modded games are played here on your device. There is no castling or en passant, and promotion is automatic.'),
      h('button', { class: 'btn primary large', disabled: g0 instanceof Error, onclick: () => startGame(chosen) }, 'Start modded game'));
    wrap.append(card, optsCard); return wrap;
  }

  let sel = null, busy = false, over = null, lastMove = null, humanSide = 'w', timer = null;
  function startGame(chosen) {
    try { game = new ModGame({ defs: Object.fromEntries(pieces.map((p) => [p.id, p])), army: chosen }); } catch (e) { toast(e.message, 'error'); return; }
    gameOpts.chosen = chosen; humanSide = gameOpts.side === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : gameOpts.side; if (gameOpts.opp === 'friend') humanSide = 'w';
    sel = null; busy = false; over = null; lastMove = null; flipped = null; render(); if (gameOpts.opp === 'computer' && humanSide === 'b') computerMove(); window.scrollTo(0, 0);
  }
  function describe(r) { const d = game.defs[r.piece]; const nm = d.builtin ? BUILTIN_NAMES[r.piece] : d.name; return `${nm} ${sqName(r.from)}${r.captured ? ' takes ' : ' to '}${sqName(r.to)}${r.promoted ? ' =' + (game.defs[r.promoted].name || '') : ''}${r.check ? '+' : ''}`; }
  function afterMove(rec) {
    lastMove = [rec.from, rec.to]; const st = game.status();
    if (state.prefs.pieces === 'cat' && state.prefs.meows !== false && !st.over && !rec.check) meow(game.roleOf(rec.piece) || 'q', { sharp: !!rec.captured });
    else play(st.over ? 'end' : rec.check ? 'check' : rec.captured ? 'capture' : 'move');
    if (st.over) { over = st; if (gameOpts.opp === 'computer' && st.result !== '1/2-1/2' && st.result === (humanSide === 'w' ? '1-0' : '0-1')) celebrate(); }
  }
  function computerMove() {
    busy = true; render(); clearTimeout(timer);
    timer = setTimeout(() => { if (!game) return; const m = pickMove(game, gameOpts.level); if (m) { const rec = game.move(m.from, m.to); afterMove(rec); } busy = false; render(); }, 350);
  }
  function onSquare(i) {
    if (over || busy || !game) return; if (gameOpts.opp === 'computer' && game.turn !== humanSide) return;
    const p = game.board[i];
    if (sel !== null) { const moved = game.move(sel, i); if (moved) { sel = null; afterMove(moved); render(); if (!over && gameOpts.opp === 'computer') computerMove(); return; } }
    sel = p && p.c === game.turn ? (sel === i ? null : i) : null; render();
  }
  function gameView() {
    const defs = game.defs; const side = gameOpts.opp === 'computer' ? humanSide : game.turn; const host = h('div', { class: 'mm-gboard' });
    const targets = new Map(); if (sel !== null) for (const m of game.legalFrom(sel)) targets.set(m.to, !!game.board[m.to]);
    let check = null; if (!over && game.inCheck()) for (let i = 0; i < 64; i++) { const p = game.board[i]; if (p && p.c === game.turn && game.defs[p.t].royal) check = i; }
    if (over && over.reason === 'checkmate') for (let i = 0; i < 64; i++) { const p = game.board[i]; if (p && p.c === game.turn && game.defs[p.t].royal) check = i; }
    drawBoard(host, defs, game.board, { orientation: flipped === null ? side : flipped, onSquare, marks: { sel: sel ?? undefined, targets, last: lastMove, check }, label: 'Game board' });
    const youWon = over && over.result !== '1/2-1/2' && (gameOpts.opp === 'friend' || over.result === (humanSide === 'w' ? '1-0' : '0-1'));
    const text = over ? (over.result === '1/2-1/2' ? `Draw by ${over.reason}.` : `${over.result === '1-0' ? 'White' : 'Black'} wins by ${over.reason}${youWon && gameOpts.opp === 'computer' ? ' — well played!' : '.'}`) : busy ? 'The computer is thinking…' : `${game.turn === 'w' ? 'White' : 'Black'} to move${game.inCheck() ? ' — check!' : ''}.`;
    const moves = game.history.map(describe);
    const side$ = h('div', { class: 'card mm-side' }, h('div', { class: 'mm-status' + (over ? ' end' : '') , 'aria-live': 'polite' }, text),
      h('ol', { class: 'mm-moves', 'aria-label': 'Moves' }, ...moves.map((m, i) => h('li', { value: i + 1 }, (i % 2 ? '… ' : '') + m))),
      h('div', { class: 'row mm-btns' },
        h('button', { class: 'btn', disabled: !game.history.length || busy, onclick: () => { clearTimeout(timer); const n = gameOpts.opp === 'computer' ? (game.turn === humanSide ? 2 : 1) : 1; for (let k = 0; k < n; k++) game.undo(); over = null; sel = null; const h2 = game.history[game.history.length - 1]; lastMove = h2 ? [h2.from, h2.to] : null; busy = false; render(); if (gameOpts.opp === 'computer' && game.turn !== humanSide) computerMove(); } }, 'Undo'),
        h('button', { class: 'btn', onclick: () => { flipped = (flipped === null ? side : flipped) === 'w' ? 'b' : 'w'; render(); } }, 'Flip'),
        h('button', { class: 'btn', onclick: () => { clearTimeout(timer); startGame(gameOpts.chosen); } }, 'Rematch'),
        h('button', { class: 'btn', onclick: () => { clearTimeout(timer); game = null; flipped = null; render(); } }, 'Change army')));
    return h('div', { class: 'mm-gwrap' }, h('div', { class: 'mm-gcol' }, host), side$);
  }
  let flipped = null;

  root.append(header(), tabs, view); render();
  ctx.onCleanup?.(() => clearTimeout(timer));
}
