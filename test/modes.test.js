import { Chess, START_FEN } from '../shared/chess.js';
import { chess960Back, chess960Fen, modeFen, MODES } from '../shared/modes.js';
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : (fail++, console.log('FAIL', n)); };
ok(chess960Back(518) === 'rnbqkbnr', 'n518 is the normal start');
const seen = new Set(); for (let n = 0; n < 960; n++) { const b = chess960Back(n); seen.add(b);
  ok(/^[rnbqk]{8}$/.test(b) && [...'rnbqk'].every((c) => b.split(c).length - 1 === (c === 'r' || c === 'n' || c === 'b' ? 2 : 1)), 'pieces ' + n);
  const bs = [...b].map((c, i) => (c === 'b' ? i : -1)).filter((i) => i >= 0); ok(bs[0] % 2 !== bs[1] % 2, 'bishops opposite ' + n);
  const r1 = b.indexOf('r'), r2 = b.lastIndexOf('r'), k = b.indexOf('k'); ok(r1 < k && k < r2, 'king between rooks ' + n); }
ok(seen.size === 960, '960 distinct starts');
ok(chess960Fen(518).startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w HAha'), 'fen 518');
ok(new Chess(chess960Fen(518)).perft(3) === 8902, 'perft 518 d3 = standard');
for (const m of MODES) { const g = new Chess(modeFen(m.id, { oddsFor: 'w' })); ok(g.legalMoves().length > 10, m.id + ' playable'); }
ok(modeFen('queen', { oddsFor: 'b' }).startsWith('rnb1kbnr/'), 'queen odds black');
ok(modeFen('knight', { oddsFor: 'w' }).includes('/RNBQKB1R') === false && modeFen('knight', { oddsFor: 'w' }).includes('R1BQKBNR'), 'knight odds white');
ok(modeFen('rook', { oddsFor: 'w' }).includes(' Kkq '), 'rook odds castling');
ok(new Chess(modeFen('rook', { oddsFor: 'w' })).fen().split(' ')[2] === 'Kkq', 'rook odds castling loaded');
// castling behaves: king + rook swap, notation, undo, fen round trip, random games stay consistent
const g = new Chess('4k3/8/8/8/8/8/8/1R2K2R w HBh - 0 1'); // a rook on b1 (queenside, 960) and h1
ok(g.c960, 'detected 960'); ok(g.moves().includes('O-O') && g.moves().includes('O-O-O'), 'both castles legal');
const f0 = g.fen(); const m = g.move('O-O-O'); ok(m && g.fen().startsWith('4k3/8/8/8/8/8/8/2KR3R'), 'O-O-O result ' + g.fen());
ok(g.historyUci()[0] === 'e1b1', 'uci king takes rook: ' + g.historyUci()[0]); g.undo(); ok(g.fen() === f0, 'undo restores');
ok(new Chess('4k3/8/8/8/8/8/8/1R2K2R w HBh - 0 1').move('e1b1')?.san === 'O-O-O', 'king-takes-rook accepted');
ok(new Chess('4k3/8/8/8/8/8/8/1R2K2R w HBh - 0 1').move('e1c1')?.san === 'O-O-O', 'destination form accepted');
const blocked = new Chess('4k3/8/8/8/8/8/8/R3KB1R w HAh - 0 1'); ok(!blocked.moves().includes('O-O'), 'bishop blocks castling');
const att = new Chess('4kr2/8/8/8/8/8/8/4K2R w Hh - 0 1'); ok(!att.moves().includes('O-O'), 'cannot castle through attacked f1');
// king that does not move: f1 king, rook g1 -> O-O ends king g1 rook f1
const sw = new Chess('4k3/8/8/8/8/8/8/5KR1 w G - 0 1'); const sm = sw.move('O-O'); ok(sm && sw.fen().startsWith('4k3/8/8/8/8/8/8/5RK1'), 'swap castling ' + sw.fen());
// random self-play: make/unmake and hash stay consistent in Chess960
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (let t = 0; t < 40; t++) { const c = new Chess(chess960Fen(Math.floor(rnd() * 960))); const hist = [];
  for (let i = 0; i < 120 && !c.status().over; i++) { const l = c.legalMoves(); const mv = l[Math.floor(rnd() * l.length)]; const fenB = c.fen(); c.make(mv); const fenA = c.fen(); c.unmake(); if (c.fen() !== fenB) { ok(false, 'unmake ' + fenB); break; } c.make(mv); hist.push(fenA); }
  const re = new Chess(c.startFen); let good = true; for (const u of c.historyUci()) if (!re.move(u)) { good = false; break; } ok(good && re.fen() === c.fen(), 'replay by uci t' + t);
  const re2 = new Chess(c.fen()); ok(re2.fen() === c.fen() && re2.perft(2) === c.perft(2), 'fen roundtrip t' + t); }
console.log(`modes: ${pass} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0);
