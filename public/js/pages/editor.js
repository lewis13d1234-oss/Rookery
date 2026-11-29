// Position editor: set up any position, then analyse it or copy the FEN. Works in both editions.
import { h, toast } from '../util.js';
import { state } from '../api.js';
import { pieceSvg } from '../pieces.js';
import { Chess, START_FEN } from '/shared/chess.js';

const TYPES = ['k', 'q', 'r', 'b', 'n', 'p'], NAMES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
const parse = (fen) => { const g = Array.from({ length: 8 }, () => Array(8).fill(null)); fen.split(' ')[0].split('/').forEach((row, y) => { let x = 0; for (const c of row) { if (/\d/.test(c)) x += +c; else { g[y][x++] = { color: c === c.toUpperCase() ? 'w' : 'b', type: c.toLowerCase() }; } } }); return g; };
const place = (g) => g.map((row) => { let s = '', n = 0; for (const p of row) { if (!p) n++; else { if (n) { s += n; n = 0; } s += p.color === 'w' ? p.type.toUpperCase() : p.type; } } return s + (n || ''); }).join('/');

export default async function editor(root, ctx) {
  let grid = parse(START_FEN), tool = { color: 'w', type: 'p' }, picked = null, flipped = false, side = 'w';
  const castle = { K: true, Q: true, k: true, q: true };
  const boardEl = h('div', { class: 'ed-board', role: 'grid', 'aria-label': 'Position editor board' }), fenOut = h('input', { class: 'mono', 'aria-label': 'FEN', spellcheck: false }), msg = h('div', { class: 'muted small', role: 'status' });
  const at = (y, x) => grid[y][x];
  function rights() {
    const has = (x, y, c, t) => at(y, x)?.color === c && at(y, x)?.type === t; let s = '';
    if (castle.K && has(4, 7, 'w', 'k') && has(7, 7, 'w', 'r')) s += 'K'; if (castle.Q && has(4, 7, 'w', 'k') && has(0, 7, 'w', 'r')) s += 'Q';
    if (castle.k && has(4, 0, 'b', 'k') && has(7, 0, 'b', 'r')) s += 'k'; if (castle.q && has(4, 0, 'b', 'k') && has(0, 0, 'b', 'r')) s += 'q'; return s || '-';
  }
  const fen = () => `${place(grid)} ${side} ${rights()} - 0 1`;
  function check() {
    const f = fen(); fenOut.value = f; const kings = { w: 0, b: 0 }; grid.flat().forEach((p) => { if (p?.type === 'k') kings[p.color]++; });
    let problem = kings.w !== 1 || kings.b !== 1 ? 'Each side needs exactly one king.' : grid[0].concat(grid[7]).some((p) => p?.type === 'p') ? 'Pawns cannot stand on the first or last rank.' : '';
    if (!problem) { try { const g = new Chess(f); if (g.isGameOver?.() && g.inCheckmate?.()) problem = ''; } catch (e) { problem = 'That position is not legal: ' + e.message; } }
    msg.textContent = problem || 'Position looks valid.'; msg.className = 'small ' + (problem ? 'loss' : 'win'); return !problem;
  }
  function draw() {
    boardEl.textContent = '';
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const y = flipped ? 7 - r : r, x = flipped ? 7 - c : c, p = at(y, x), name = 'abcdefgh'[x] + (8 - y);
      const b = h('button', { class: 'ed-sq ' + ((x + y) % 2 === 0 ? 'light' : 'dark') + (picked && picked[0] === y && picked[1] === x ? ' picked' : ''), role: 'gridcell', 'aria-label': name + (p ? ' ' + (p.color === 'w' ? 'white ' : 'black ') + NAMES[p.type] : ' empty'), onclick: () => click(y, x) });
      if (p) b.innerHTML = pieceSvg(p.color, p.type, state.prefs.pieces || 'rook'); boardEl.append(b);
    }
    check();
  }
  function click(y, x) {
    if (tool === 'move') { if (!picked) { if (at(y, x)) picked = [y, x]; } else { const [py, px] = picked; if (py !== y || px !== x) { grid[y][x] = grid[py][px]; grid[py][px] = null; } picked = null; } }
    else if (tool === 'erase') grid[y][x] = null;
    else grid[y][x] = at(y, x)?.color === tool.color && at(y, x)?.type === tool.type ? null : { ...tool };
    draw(); markTools();
  }
  const toolBtns = [];
  const mk = (label, t, aria) => { const b = h('button', { class: 'ed-tool', 'aria-label': aria, title: aria, onclick: () => { tool = t; picked = null; markTools(); draw(); } }); if (typeof label === 'string' && label.startsWith('<svg')) b.innerHTML = label; else b.textContent = label; toolBtns.push([b, t]); return b; };
  const sameTool = (a, b) => a === b || (a && b && typeof a === 'object' && typeof b === 'object' && a.color === b.color && a.type === b.type);
  const markTools = () => toolBtns.forEach(([b, t]) => b.classList.toggle('on', sameTool(t, tool)));
  const palette = ['w', 'b'].map((c) => h('div', { class: 'ed-pal' }, TYPES.map((t) => mk(pieceSvg(c, t, state.prefs.pieces || 'rook'), { color: c, type: t }, `${c === 'w' ? 'White' : 'Black'} ${NAMES[t]}`))));
  const tools = h('div', { class: 'ed-pal' }, mk('✥ Move', 'move', 'Move pieces'), mk('⌫ Erase', 'erase', 'Erase pieces'));
  const sideSel = h('select', { 'aria-label': 'Side to move', onchange: () => { side = sideSel.value; check(); } }, h('option', { value: 'w' }, 'White to move'), h('option', { value: 'b' }, 'Black to move'));
  const cBox = (k, label) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { castle[k] = e.target.checked; check(); } }), h('span', null, label));
  const load = () => { try { new Chess(fenOut.value.trim()); const f = fenOut.value.trim(); grid = parse(f); side = f.split(' ')[1] === 'b' ? 'b' : 'w'; sideSel.value = side; const r = f.split(' ')[2] || '-'; for (const k of 'KQkq') castle[k] = r.includes(k); draw(); toast('Position loaded', 'success'); } catch (e) { toast('Not a valid FEN: ' + e.message, 'error'); } };
  const analyse = () => { if (!check()) return toast(msg.textContent, 'error'); try { sessionStorage.setItem('rk_analyse_pgn', fen()); sessionStorage.setItem('rk_board_fen', fen()); } catch { /* private mode */ } ctx.navigate(window.__rk_build ? '/board' : '/analysis'); };
  root.append(h('div', { class: 'page' }, h('h1', null, 'Position editor'), h('p', { class: 'muted' }, 'Pick a piece, then click squares to place it (click again to remove). Use Move to rearrange.'),
    h('div', { class: 'ed-layout' }, boardEl, h('div', { class: 'col ed-side' }, h('section', { class: 'card col' }, h('strong', null, 'Pieces'), ...palette, tools),
      h('section', { class: 'card col' }, sideSel, h('div', { class: 'row' }, cBox('K', 'White O-O'), cBox('Q', 'White O-O-O'), cBox('k', 'Black O-O'), cBox('q', 'Black O-O-O')), msg,
        h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => { grid = parse(START_FEN); side = 'w'; sideSel.value = 'w'; draw(); } }, 'Start position'), h('button', { class: 'btn small', onclick: () => { grid = Array.from({ length: 8 }, () => Array(8).fill(null)); draw(); } }, 'Clear board'), h('button', { class: 'btn small', onclick: () => { flipped = !flipped; draw(); } }, '⇅ Flip')),
        h('div', { class: 'row', style: { flexWrap: 'nowrap' } }, fenOut, h('button', { class: 'btn small', onclick: load }, 'Load FEN')),
        h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: async () => { try { await navigator.clipboard.writeText(fen()); toast('FEN copied', 'success'); } catch { toast('Could not copy', 'error'); } } }, '📋 Copy FEN'), h('button', { class: 'btn primary', onclick: analyse }, '🔍 Analyse this position')))))));
  markTools(); draw(); return () => {};
}
