import { h } from '../util.js';
import { get } from '../api.js';
import { MODES, modeFen } from '/shared/modes.js';

const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const HOW = {
  standard: ['Ordinary chess.'],
  chess960: ['Back-rank pieces start shuffled, bishops on opposite colours, king between the rooks.', 'Castling still ends with the king and rook on their usual squares.'],
  koth: ['Checkmate still wins.', 'Moving your king to d4, e4, d5 or e5 wins at once.'],
  '3check': ['Checkmate still wins.', 'Give check three times and you win. The score shows beside the board.'],
  anti: ['If you can capture, you must.', 'Lose all your pieces, or have no legal move, and you win.', 'The king is an ordinary piece: no check, no castling, and pawns may promote to a king.'],
  zh: ['Every piece you capture goes into your pocket.', 'On your turn, drop a pocketed piece on any empty square instead of moving (no pawns on the first or eighth rank).', 'A promoted pawn turns back into a pawn if it is captured.'],
  race: ['Nobody may give check, and you may not move into check.', 'Get your king to the eighth rank first.', 'If White arrives first, Black gets one reply; if Black reaches it too, it is a draw.'],
  horde: ['White has 36 pawns and no king; Black has a normal army.', 'Black wins by capturing every white piece. White wins by checkmate.', 'White pawns on the first rank may move two squares.'],
  knight: ['One side starts without a knight.'], rook: ['One side starts without the a-rook.'], queen: ['One side starts without the queen.'],
};

function mini(fen) {
  const rows = fen.split(' ')[0].split('/'); const cells = [];
  rows.forEach((row, r) => { let f = 0; for (const ch of row) { if (/\d/.test(ch)) { for (let i = 0; i < +ch; i++) cells.push(h('i', { class: (r + f++) % 2 ? 'dk' : 'lt' })); } else { const w = ch === ch.toUpperCase(); cells.push(h('i', { class: (r + f++) % 2 ? 'dk' : 'lt' }, h('b', { class: w ? 'pw' : 'pb' }, GLYPH[ch.toLowerCase()]))); } } });
  return h('div', { class: 'vmini', 'aria-hidden': 'true' }, cells);
}

export default async function variants(root, ctx) {
  ctx.setTitle('Game modes'); const cfg = await get('/api/config').catch(() => ({})); const online = cfg.static ? '#/online' : '#/play', two = cfg.static ? '#/local' : '#/play/local';
  root.append(h('a', { href: '#/learn' }, '← Learn'), h('h1', null, 'Game modes'), h('p', { class: 'muted' }, 'Every mode is free and works online, against the computer and on one device. Variant games are casual (unrated).'));
  root.append(h('div', { class: 'grid-3' }, MODES.map((m) => h('div', { class: 'card mode-card' },
    mini(modeFen(m.id)), h('h3', null, `${m.icon} ${m.name}`), h('p', { class: 'muted small' }, m.blurb),
    h('ul', { class: 'small how' }, (HOW[m.id] || []).map((t) => h('li', null, t))),
    h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } }, h('a', { class: 'btn small primary', href: '#/play/computer?mode=' + m.id }, 'Vs computer'), h('a', { class: 'btn small', href: online + (online === '#/play' ? '?mode=' + m.id : '') }, 'Online'), h('a', { class: 'btn small', href: two + '?mode=' + m.id }, 'Two players'))))));
}
