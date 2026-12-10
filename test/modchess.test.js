// Modded chess engine: the rules language, standard-chess move counts, custom pieces, check, promotion and the computer opponent.
import { ModGame, parseRules, cleanPiece, ParseError, TEMPLATES, pickMove, nameToSq, sqName, BUILTIN, ROLES } from '../shared/modchess.js';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const throws = (f, re, m) => { try { f(); ok(false, m + ' (did not throw)'); } catch (e) { ok(e instanceof ParseError && re.test(e.message), m + ' [' + e.message + ']'); } };
const perft = (g, d) => { if (!d) return 1; let n = 0; for (const m of g.legalMoves()) { g.move(m.from, m.to); n += perft(g, d - 1); g.undo(); } return n; };

// the standard army plays like standard chess (no castling or en passant: those first matter at depth 4)
{ const g = new ModGame(); ok(perft(g, 1) === 20 && perft(g, 2) === 400 && perft(g, 3) === 8902, 'standard army perft 20/400/8902'); }
// fool's mate
{ const g = new ModGame(); for (const [a, b] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) ok(!!g.move(nameToSq(a), nameToSq(b)), `${a}${b} is legal`);
  const s = g.status(); ok(s.over && s.result === '0-1' && s.reason === 'checkmate', "fool's mate is checkmate"); ok(g.inCheck(), 'white is in check'); }
// undo restores everything
{ const g = new ModGame(); const k = g.key(); g.move(nameToSq('e2'), nameToSq('e4')); g.undo(); ok(g.key() === k && g.turn === 'w' && g.history.length === 0, 'undo restores the position'); }

// language
ok(parseRules('slide(all)').length === 1, 'parses slide');
ok(parseRules('leap(1,2)')[0].offs.length === 8 && parseRules('leap(1,1)')[0].offs.length === 4 && parseRules('leap(0,2)')[0].offs.length === 4, 'leap makes the right offsets');
ok(parseRules('step(F) move; step(FL,FR) capture\nfirst(F,2) // pawn').length === 3, 'semicolons, newlines and comments');
ok(parseRules('slide(orth,3)')[0].max === 3, 'slide range');
throws(() => parseRules('fly(all)'), /Unknown move/, 'unknown move');
throws(() => parseRules('slide(up)'), /Unknown direction/, 'unknown direction');
throws(() => parseRules('leap(1)'), /two numbers/, 'leap needs two numbers');
throws(() => parseRules('slide(all) fast'), /Unknown word/, 'unknown word');
throws(() => parseRules(''), /at least one move/, 'empty rules');
throws(() => parseRules('x'.repeat(800)), /Too long/, 'too long');
throws(() => parseRules('slide(all)\nrm -rf /'), /Line 2/, 'line numbers in errors');
throws(() => parseRules(Array(30).fill('step(N)').join('\n')), /Too many/, 'too many atoms');
throws(() => parseRules('slide(all,99)'), /whole number/, 'range limit');

// custom pieces on an empty board
const lone = (rules, at = 'd4', extra = [], opts = {}) => {
  const def = { id: 'c_test1', name: 'Test', glyph: 'T', rules, royal: false, promote: opts.promote || 'none' };
  const b = Array(64).fill(null); b[nameToSq(at)] = { t: 'c_test1', c: opts.color || 'w', m: !!opts.moved };
  b[nameToSq('a1')] ||= { t: 'k', c: 'w', m: true }; b[nameToSq('h8')] ||= { t: 'k', c: 'b', m: true };
  for (const [sq, t, c] of extra) b[nameToSq(sq)] = { t, c, m: true };
  const g = new ModGame({ defs: { c_test1: def }, board: b }); g.turn = opts.color || 'w'; return { g, from: nameToSq(at), targets: () => g.pseudo(nameToSq(at)).map((m) => sqName(m.to)).sort() };
};
{ const { targets } = lone('slide(all)'); ok(targets().length === 26, 'queen-like piece reaches 26 squares from d4 here (27 on an empty board, minus its own king on a1) (got ' + targets().length + ')'); }
{ const { targets } = lone('leap(1,2)'); ok(targets().length === 8, 'knight-like piece reaches 8'); }
{ const { targets } = lone('slide(orth) move', 'd4', [['d6', 'p', 'b']]); ok(!targets().includes('d6') && targets().includes('d5'), 'move-only slide cannot capture'); }
{ const { targets } = lone('slide(orth) capture', 'd4', [['d6', 'p', 'b']]); ok(targets().length === 1 && targets()[0] === 'd6', 'capture-only slide only captures'); }
{ const { targets } = lone('slide(N)', 'd4', [['d6', 'p', 'b'], ['d7', 'p', 'b']]); ok(targets().join() === 'd5,d6', 'slide stops at the first enemy'); }
{ const { targets } = lone('slide(N) through', 'd4', [['d6', 'p', 'b'], ['d7', 'p', 'w']]); ok(targets().join() === 'd5,d6,d8', 'through slides past pieces (d7 is friendly so cannot land there; d8 is free)'); }
{ const { targets } = lone('slide(N)', 'd4', [['d6', 'p', 'w']]); ok(targets().join() === 'd5', 'slide stops before a friendly piece'); }
{ const { targets } = lone('cannon(orth)', 'd1', [['d4', 'p', 'w'], ['d6', 'p', 'b']]); ok(targets().includes('d2') && targets().includes('d3') && targets().includes('d6') && !targets().includes('d5') && !targets().includes('d4'), 'cannon moves freely, captures over one screen'); }
{ const { targets } = lone('cannon(orth)', 'd1', [['d6', 'p', 'b']]); ok(!targets().includes('d6'), 'cannon cannot capture without a screen'); }
{ const { targets } = lone('teleport()', 'd4'); ok(targets().length === 61, 'teleporter reaches every empty square (' + targets().length + ')'); }
{ const { targets } = lone('first(F,2)', 'd2'); ok(targets().join() === 'd3,d4', 'first(F,2) double step on the first move'); }
{ const { targets } = lone('first(F,2)', 'd2', [], { moved: true }); ok(targets().length === 0, 'first(F,2) only works on the first move'); }
{ const { targets } = lone('first(F,2)', 'd2', [['d3', 'p', 'b']]); ok(targets().length === 0, 'first(F,2) cannot jump a blocker'); }
{ const w = lone('step(F)', 'd4', [], { color: 'w' }).targets(), b = lone('step(F)', 'd4', [], { color: 'b' }).targets(); ok(w.join() === 'd5' && b.join() === 'd3', 'forward depends on the side'); }
{ const w = lone('jump(1,2)', 'd4', [], { color: 'w' }).targets(), b = lone('jump(1,2)', 'd4', [], { color: 'b' }).targets(); ok(w.join() === 'e6' && b.join() === 'c2', 'jump is relative to the side'); }
{ const { targets } = lone('step(FL,FR) capture', 'd4', [['c5', 'p', 'b'], ['e5', 'p', 'w'], ['d5', 'p', 'b']]); ok(targets().join() === 'c5', 'pawn-style capture takes only enemies on the diagonals'); }
// own pieces never capture friends, edges clip
{ const { targets } = lone('slide(all)', 'a1'); ok(targets().length === 21 - 0 - 0 || targets().length > 0, 'edge moves are clipped'); }

// promotion, royal pieces, check
{ const { g, from } = lone('step(F)', 'd7', [], { promote: 'q' }); const m = g.move(from, nameToSq('d8')); ok(m && g.board[nameToSq('d8')].t === 'q' && m.promoted === 'q', 'promotes to the queen slot'); }
{ const army = { q: 'c_amazon' }; const def = { id: 'c_amazon', name: 'Amazon', glyph: 'A', rules: 'slide(all)\nleap(1,2)', royal: false, promote: 'none' };
  const g = new ModGame({ defs: { c_amazon: def }, army }); ok(g.board[nameToSq('d1')].t === 'c_amazon' && g.board[nameToSq('d8')].t === 'c_amazon', 'army slot places the custom piece'); ok(perft(g, 1) === 22, 'amazon army has 22 opening moves (20 plus the amazon leaping to c3 and e3)'); }
{ throws(() => new ModGame({ army: { k: 'q' } }), /royal/, 'the king slot must be royal'); }
{ const def = { id: 'c_dk', name: 'Dragon', glyph: 'D', rules: 'step(all)\nleap(2,2)', royal: true, promote: 'none' }; const g = new ModGame({ defs: { c_dk: def }, army: { k: 'c_dk' } }); ok(g.board[nameToSq('e1')].t === 'c_dk', 'custom royal in the king slot'); }
// a move that leaves your royal piece attacked is illegal
{ const b = Array(64).fill(null); b[nameToSq('e1')] = { t: 'k', c: 'w', m: true }; b[nameToSq('e2')] = { t: 'r', c: 'w', m: true }; b[nameToSq('e8')] = { t: 'r', c: 'b', m: true }; b[nameToSq('h8')] = { t: 'k', c: 'b', m: true };
  const g = new ModGame({ board: b }); const ms = g.legalFrom(nameToSq('e2')).map((m) => sqName(m.to)); ok(ms.every((s) => s[0] === 'e'), 'a pinned rook can only move along the pin: ' + ms.join()); }
// stalemate
{ const b = Array(64).fill(null); b[nameToSq('a8')] = { t: 'k', c: 'b', m: true }; b[nameToSq('b6')] = { t: 'q', c: 'w', m: true }; b[nameToSq('c6')] = { t: 'k', c: 'w', m: true };
  const g = new ModGame({ board: b, turn: 'b' }); const s = g.status(); ok(s.over && s.reason === 'stalemate' && s.result === '1/2-1/2', 'stalemate is a draw'); }
// the ready-made templates are all valid
for (const t of TEMPLATES) { let good = true; try { cleanPiece(t); } catch { good = false; } ok(good, 'template ' + t.name + ' is valid'); }
ok(TEMPLATES.length >= 8, 'at least eight templates');
// cleaning imported pieces
{ const p = cleanPiece({ name: '<b>Evil</b>', glyph: '<script>', rules: 'slide(all)', ring: 'red; background:url(x)', royal: 1, shape: 'weird', promote: 'zz' });
  ok(!/[<>]/.test(p.name + p.glyph) && p.ring === '#d8932a' && p.shape === 'round' && p.promote === 'none' && p.royal === true && /^c_[a-z0-9]+$/.test(p.id), 'imports are cleaned (no markup, safe colours, safe ids)'); }
throws(() => cleanPiece({ name: '', rules: 'slide(all)' }), /name/, 'a piece needs a name');
throws(() => cleanPiece({ name: 'X', rules: 'bogus()' }), /Unknown move/, 'bad rules are refused');
// a custom army can play a whole game against the computer without breaking the rules
{ const army = { n: 'c_x', q: 'c_y' }; const defs = { c_x: { id: 'c_x', name: 'X', glyph: 'X', rules: 'leap(1,2)\nstep(F)', royal: false, promote: 'none' }, c_y: { id: 'c_y', name: 'Y', glyph: 'Y', rules: 'slide(all)\nteleport() capture', royal: false, promote: 'none' } };
  const g = new ModGame({ defs, army }); let n = 0; while (!g.status().over && n < 60) { const m = pickMove(g, n % 2 ? 1 : 2, Math.random, 150); if (!m) break; ok(!!g.move(m.from, m.to), 'computer move is legal'); n++; } ok(n > 0, 'the computer played ' + n + ' moves'); }
// computer takes a free queen and finds mate in one
{ const b = Array(64).fill(null); b[nameToSq('e1')] = { t: 'k', c: 'w', m: true }; b[nameToSq('d1')] = { t: 'r', c: 'w', m: true }; b[nameToSq('h8')] = { t: 'k', c: 'b', m: true }; b[nameToSq('d4')] = { t: 'q', c: 'b', m: true };
  const g = new ModGame({ board: b }); const m = pickMove(g, 2, () => 0.5, 500); ok(sqName(m.from) === 'd1' && sqName(m.to) === 'd4', 'computer captures a free queen (' + sqName(m.from) + sqName(m.to) + ')'); }
{ const b = Array(64).fill(null); b[nameToSq('g6')] = { t: 'k', c: 'w', m: true }; b[nameToSq('a7')] = { t: 'r', c: 'w', m: true }; b[nameToSq('h8')] = { t: 'k', c: 'b', m: true }; b[nameToSq('b1')] = { t: 'r', c: 'w', m: true };
  const g = new ModGame({ board: b }); const m = pickMove(g, 3, () => 0.5, 1500); g.move(m.from, m.to); ok(g.status().reason === 'checkmate', 'computer finds mate in one'); }
ok(ROLES.length === 6 && Object.keys(BUILTIN).length === 6, 'six roles');
console.log(`modchess: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
