// Game modes. Every mode is just a starting position, so the same rules engine, server and saved-game
// format work for all of them: Chess960 and the odds games need nothing special anywhere else.
import { START_FEN } from './chess.js';

export const MODES = [
  { id: 'standard', icon: '♟', name: 'Standard', blurb: 'Classic chess.' },
  { id: 'chess960', icon: '🎲', name: 'Chess960', blurb: 'Fischer Random: the back rank is shuffled (960 possible starts), so opening theory is useless and you have to think from move one.' },
  { id: 'koth', icon: '⛰', name: 'King of the Hill', blurb: 'Normal chess, but you also win by marching your king to one of the four centre squares (d4, e4, d5, e5). Mind your king!' },
  { id: '3check', icon: '③', name: 'Three-check', blurb: 'Normal chess, but you also win by giving check three times. Every check counts, so attack early.' },
  { id: 'anti', icon: '☠', name: 'Antichess', blurb: 'Losing chess: captures are compulsory and you win by losing all your pieces or by having no legal move. The king is an ordinary piece and there is no check.' },
  { id: 'zh', icon: '♞', name: 'Crazyhouse', blurb: 'Pieces you capture join your pocket, and on your turn you can drop one onto any empty square instead of moving. Attack never stops.' },
  { id: 'race', icon: '🏁', name: 'Racing Kings', blurb: 'Nobody may give check. Race your king to the eighth rank first; if White gets there first, Black gets one move to catch up.' },
  { id: 'horde', icon: '🌊', name: 'Horde', blurb: 'White has no king, just 36 pawns. Black has a normal army and must capture every pawn; White wins by checkmating Black. Pawns on the first rank may move two squares.' },
  { id: 'knight', icon: '🐴', name: 'Knight odds', blurb: 'One side starts without a knight. A friendly handicap for uneven games.' },
  { id: 'rook', icon: '🏰', name: 'Rook odds', blurb: 'One side starts without the a-rook (and loses that castling right).' },
  { id: 'queen', icon: '👑', name: 'Queen odds', blurb: 'One side starts without the queen. A big handicap: great practice for the stronger player.' },
];
export const RACE_FEN = '8/8/8/8/8/8/krbnNBRK/qrbnNBRQ w - - 0 1';
export const HORDE_FEN = 'rnbqkbnr/pppppppp/8/1PP2PP1/PPPPPPPP/PPPPPPPP/PPPPPPPP/PPPPPPPP w kq - 0 1';
export const RULE_VARIANTS = new Set(['koth', '3check', 'anti', 'zh', 'race', 'horde']);
export const ODDS = new Set(['knight', 'rook', 'queen']);
/** A different non-standard mode each day (the same for everyone), so people discover them all. */
export function modeOfTheDay(date = new Date()) {
  const pool = MODES.filter((m) => m.id !== 'standard' && !ODDS.has(m.id));
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  return pool[day % pool.length];
}
export const modeInfo = (id) => MODES.find((m) => m.id === id) || MODES[0];

// Scharnagl numbering: 0..959, with 518 the normal start.
export function chess960Back(n) {
  if (!Number.isInteger(n) || n < 0 || n > 959) throw new RangeError('Chess960 number must be 0-959');
  const row = Array(8).fill(null);
  row[[1, 3, 5, 7][n % 4]] = 'b'; n = Math.floor(n / 4);
  row[[0, 2, 4, 6][n % 4]] = 'b'; n = Math.floor(n / 4);
  const free = () => row.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  row[free()[n % 6]] = 'q'; n = Math.floor(n / 6);
  const KN = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]][n];
  const f = free(); for (const k of KN) row[f[k]] = 'n';
  const rest = free(); row[rest[0]] = 'r'; row[rest[1]] = 'k'; row[rest[2]] = 'r';
  return row.join('');
}
export function chess960Fen(n = Math.floor(Math.random() * 960)) {
  const back = chess960Back(n); const files = 'ABCDEFGH';
  const rooks = []; back.split('').forEach((c, i) => c === 'r' && rooks.push(files[i]));
  const cast = rooks[1] + rooks[0]; // kingside rook first, like HAha
  return `${back} / pppppppp / 8 / 8 / 8 / 8 / PPPPPPPP / ${back.toUpperCase()}`.replace(/ \/ /g, '/') + ` w ${cast}${cast.toLowerCase()} - 0 1`;
}

/** Start FEN for a mode. `oddsFor` is the colour that PLAYS WITHOUT the piece ('w' or 'b'). */
export function modeFen(mode, { oddsFor = 'b', n } = {}) {
  if (mode === 'chess960') return chess960Fen(n);
  if (mode === 'race') return RACE_FEN;
  if (mode === 'horde') return HORDE_FEN;
  if (!ODDS.has(mode)) return START_FEN;
  const idx = { knight: 1, rook: 0, queen: 3 }[mode];
  const rowFor = (c) => 'rnbqkbnr'.split('').map((ch, i) => (c === oddsFor && i === idx ? '1' : ch)).join('');
  const squash = (r) => r.replace(/1+/g, (m) => String(m.length));
  const black = squash(rowFor('b')), white = squash(rowFor('w').toUpperCase());
  let cast = 'KQkq';
  if (mode === 'rook') cast = oddsFor === 'w' ? 'Kkq' : 'KQk';
  return `${black}/pppppppp/8/8/8/8/PPPPPPPP/${white} w ${cast} - 0 1`;
}
