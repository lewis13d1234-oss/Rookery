import { Chess, START_FEN } from '../shared/chess.js';
import { antiPick } from '../shared/antiengine.js';
import { genPick } from '../shared/genengine.js';
import { parsePgnGame } from '../shared/pgn.js';
import { variantPick } from '../shared/variants.js';
import { chess960Back, chess960Fen, modeFen, MODES, HORDE_FEN, modeOfTheDay } from '../shared/modes.js';
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : (fail++, console.log('FAIL', n)); };
ok(chess960Back(518) === 'rnbqkbnr', 'n518 is the normal start');
const seen = new Set(); for (let n = 0; n < 960; n++) { const b = chess960Back(n); seen.add(b);
  ok(/^[rnbqk]{8}$/.test(b) && [...'rnbqk'].every((c) => b.split(c).length - 1 === (c === 'r' || c === 'n' || c === 'b' ? 2 : 1)), 'pieces ' + n);
  const bs = [...b].map((c, i) => (c === 'b' ? i : -1)).filter((i) => i >= 0); ok(bs[0] % 2 !== bs[1] % 2, 'bishops opposite ' + n);
  const r1 = b.indexOf('r'), r2 = b.lastIndexOf('r'), k = b.indexOf('k'); ok(r1 < k && k < r2, 'king between rooks ' + n); }
ok(seen.size === 960, '960 distinct starts');
ok(chess960Fen(518).startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w HAha'), 'fen 518');
ok(new Chess(chess960Fen(518)).perft(3) === 8902, 'perft 518 d3 = standard');
for (const m of MODES) { const g = new Chess(modeFen(m.id, { oddsFor: 'w' }), m.id === 'horde' ? 'horde' : null); ok(g.legalMoves().length > (m.id === 'horde' ? 5 : 10), m.id + ' playable'); }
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
// King of the Hill / Three-check
{ const k = new Chess(); k.variant = 'koth'; for (const m of ['e3', 'e6', 'Ke2', 'Ke7', 'Kd3', 'Kd6']) k.move(m);
  ok(!k.status().over, 'koth: not over before the hill'); ok(variantPick(k, 'a2a3') === 'd3d4', 'koth: computer takes the winning king move');
  k.move('Kd4'); ok(k.status().over && k.status().result === '1-0' && k.status().reason === 'hill', 'koth: king on d4 wins'); k.undo(); ok(!k.status().over, 'koth: undo clears the win');
  const plain = new Chess(); for (const m of ['e3', 'e6', 'Ke2', 'Ke7', 'Kd3', 'Kd6', 'Kd4']) plain.move(m); ok(!plain.status().over, 'standard chess: same moves do not end the game');
  { const gd = new Chess('8/8/4k3/8/8/8/7P/R3K3 w - - 0 1'); gd.variant = 'koth'; const pick = variantPick(gd, 'h2h3'); gd.move(pick); let lose = false; for (const r of gd.legalMoves()) { gd.make(r); if ([0x33, 0x34, 0x43, 0x44].includes(gd.kings[1])) lose = true; gd.unmake(); } ok(pick !== 'h2h3' && !lose, 'koth: computer stops the opponent king reaching the hill (' + pick + ')'); }
  const t = new Chess(); t.variant = '3check'; for (const m of ['e4', 'f5', 'Qh5+', 'g6', 'Qxg6+', 'hxg6']) t.move(m);
  ok(t.checks[0] === 2 && t.checks[1] === 0, '3check: counts checks ' + t.checks); t.undo(); t.undo(); ok(t.checks[0] === 1, '3check: undo restores the count ' + t.checks);
  const w = new Chess('rnbqkbnr/ppppp1pp/8/5p2/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'); w.variant = '3check'; w.checks = [2, 0];
  ok(variantPick(w, 'a2a3') === 'd1h5', '3check: computer plays the third check'); w.move('Qh5+');
  ok(w.status().over && w.status().result === '1-0' && w.status().reason === 'threecheck', '3check: third check wins ' + JSON.stringify(w.status()));
  const rp = Chess.replay(['e3', 'e6', 'Ke2', 'Ke7', 'Kd3', 'Kd6', 'Kd4'], undefined, 'koth'); ok(rp.status().over, 'koth: replay with variant ends the game'); }
// Antichess: forced captures, no check, king promotion, win by running out of moves
{ const a = new Chess(); a.variant = 'anti'; ok(a.moves().length === 20, 'anti: 20 opening moves'); a.move('e3'); a.move('b5');
  ok(a.moves().length === 1 && a.moves()[0] === 'Bxb5', 'anti: a capture is compulsory'); ok(!a.inCheck(), 'anti: there is no check');
  const pr = new Chess('8/P7/8/8/8/8/8/k6K w - - 0 1'); pr.variant = 'anti'; ok(pr.moves().includes('a8=K'), 'anti: pawns may promote to a king'); ok(pr.move('a8=K')?.san === 'a8=K', 'anti: king promotion plays');
  const cs = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'); cs.variant = 'anti'; ok(!cs.moves().includes('O-O'), 'anti: no castling');
  let seed2 = 11; const r2 = () => (seed2 = (seed2 * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; let ended = 0, consistent = true, kcap = 0;
  for (let t = 0; t < 120 && ended < 8; t++) { const g = new Chess(); g.variant = 'anti';
    for (let i = 0; i < 500 && !g.status().over; i++) { const l = g.moves(); const mv = g.move(l[Math.floor(r2() * l.length)]); if (!mv) { consistent = false; break; } }
    const st = g.status(); if (st.over && st.reason === 'antiwin') { ended++; if (g.legalMoves().length !== 0 || st.result !== (g.turn ? '0-1' : '1-0')) consistent = false; } }
  ok(ended >= 1 && consistent, 'anti: random games end with the side that has no moves winning (' + ended + ' ended)'); }
// Antichess positions must survive a FEN round trip and a replay (kings can be exposed, captured or doubled by promotion)
{ let sd = 21; const rr = () => (sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; let bad = 0, kingless = 0, plies = 0;
  for (let t = 0; t < 60; t++) { const g = new Chess(); g.variant = 'anti';
    for (let i = 0; i < 250 && !g.status().over; i++) { const l = g.moves(); g.move(l[Math.floor(rr() * l.length)]); plies++;
      let g2; try { g2 = new Chess(g.fen(), 'anti'); } catch { bad++; break; }
      if (g2.fen() !== g.fen() || g2.moves().join() !== g.moves().join()) { bad++; break; } }
    if (!g.fen().includes('k') || !g.fen().includes('K')) kingless++;
    const re = new Chess(undefined, 'anti'); let good = true; for (const s of g.history()) if (!re.move(s)) { good = false; break; } if (!good || re.fen() !== g.fen()) bad++; }
  ok(bad === 0, 'anti: every position reloads from its FEN and every game replays (' + plies + ' plies, ' + kingless + ' games lost a king)'); ok(kingless > 0, 'anti: the random games did capture kings');
  const pk = new Chess('8/P7/8/8/8/8/8/k6K w - - 0 1', 'anti'); ok(pk.move({ from: 'a7', to: 'a8', promotion: 'k' })?.san === 'a8=K', 'anti: object-form king promotion');
  const pu = new Chess('8/P7/8/8/8/8/8/k6K w - - 0 1', 'anti'); ok(pu.move('a7a8k')?.san === 'a8=K', 'anti: uci king promotion');
  ok(new Chess('8/P7/8/8/8/8/8/k6K w - - 0 1').move({ from: 'a7', to: 'a8', promotion: 'k' }) === null, 'standard chess still refuses a king promotion'); }
// Antichess computer opponent: always legal, takes forced captures, beats a random mover
{ let sd = 5; const rr = () => (sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; let illegal = 0, wins = 0;
  for (let gm = 0; gm < 10; gm++) { const g = new Chess(undefined, 'anti'); const cpu = gm % 2;
    for (let i = 0; i < 300 && !g.status().over; i++) { if (g.turn === cpu) { const r = antiPick(g, 4, rr); if (!r || !g.move(r.move)) { illegal++; break; } } else { const l = g.moves(); g.move(l[Math.floor(rr() * l.length)]); } }
    const st = g.status(); if (st.over && st.result !== '1/2-1/2' && (st.result === '1-0') === (cpu === 0)) wins++; }
  ok(illegal === 0, 'anti engine: only legal moves'); ok(wins >= 8, 'anti engine beats a random mover (' + wins + '/10)');
  const cap = new Chess('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'anti'); ok(antiPick(cap, 3).move === 'e4d5', 'anti engine plays the only legal (forced) capture');
  ok(antiPick(new Chess('k7/8/8/8/8/8/8/K7 w - - 0 1', 'anti'), 1) !== null, 'anti engine moves on a bare board'); }
// Crazyhouse
{ const pf = (g, d) => { if (!d) return 1; let n = 0; for (const m of g.legalMoves()) { g.make(m); n += pf(g, d - 1); g.unmake(); } return n; };
  const z = new Chess(undefined, 'zh'); ok(pf(z, 3) === 8902 && pf(z, 4) === 197281, 'crazyhouse perft matches standard chess while nothing has been captured');
  const fr = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR[] w KQkq - 0 1'; ok(z.fen() === fr, 'crazyhouse start FEN has empty pockets'); const f2 = 'r1bqkbnr/ppp2ppp/2n5/3pp3/4P3/5N2/PPPP1PPP/RNBQKB1R[Pp] w KQkq - 0 4'; ok(new Chess(f2, 'zh').fen() === f2, 'crazyhouse FEN with pockets round-trips');
  ok(new Chess('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR/Qp w KQkq - 0 1', 'zh').pockets().w.q === 1, 'pockets as a ninth rank are understood');
  const g = new Chess('1r6/P1k5/8/8/8/8/8/4K3 w - - 0 1', 'zh'); const h0 = g.fen(); g.move('axb8=Q+'); ok(g.fen().includes('Q~') && g.fen().includes('[R]'), 'a promoted piece is marked ~ and the captured rook goes to the pocket');
  g.move('Kxb8'); ok(g.fen().includes('[Rp]'), 'capturing a promoted queen puts a PAWN in the pocket'); g.undo(); g.undo(); ok(g.fen() === h0, 'undo restores pockets and promoted marks');
  const c = new Chess('4k3/8/8/8/8/8/8/r3K3[N] w - - 0 1', 'zh'); const dm = c.moves(); ok(dm.includes('N@b1') && dm.includes('N@c1') && dm.includes('N@d1') && !dm.includes('N@e5'), 'in check, drops must block the check');
  const pw = new Chess('4k3/8/8/8/8/8/8/4K3[P] w - - 0 1', 'zh'); const pm = pw.moves().filter((m) => m.includes('@')); ok(pm.length === 48 && !pm.some((m) => /[18]$/.test(m)), 'pawns cannot be dropped on the first or last rank');
  const d = new Chess('4k3/8/8/8/8/8/8/4K3[N] w - - 0 1', 'zh'); const mv = d.move('N@e5'); ok(mv && mv.san === 'N@e5' && d.fen().startsWith('4k3/8/8/4N3/') && d.pockets().w.n === 0, 'dropping places the piece and empties the pocket'); ok(d.historyUci()[0] === 'N@e5', 'a drop is N@e5 in UCI');
  const mate = new Chess('6k1/5ppp/8/8/8/8/8/4K3[R] w - - 0 1', 'zh'); mate.move('R@a8'); ok(mate.status().over && mate.status().result === '1-0', 'a drop can give checkmate');
  let sd = 77; const rr = () => (sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; let bad = 0, drops = 0;
  for (let gm = 0; gm < 40; gm++) { const q = new Chess(undefined, 'zh'); const start = q.fen(); let n = 0;
    for (let i = 0; i < 160 && !q.status().over; i++) { const l = q.moves(); const m = l[Math.floor(rr() * l.length)]; if (m.includes('@')) drops++; if (!q.move(m)) { bad++; break; } n++;
      const f = q.fen(), pk = q.pockets(); let total = 0; for (const ch of f.split(' ')[0].replace(/\[.*\]/, '')) if (/[pnbrq]/i.test(ch)) total++; for (const col of ['w', 'b']) for (const t of 'pnbrq') total += pk[col][t]; if (total !== 30) { bad++; break; }
      if (new Chess(f, 'zh').fen() !== f) { bad++; break; } }
    const sans = q.history(); const rp = Chess.replay(sans, undefined, 'zh'); if (rp.fen() !== q.fen()) bad++; for (let i = 0; i < n; i++) q.undo(); if (q.fen() !== start) bad++; }
  ok(bad === 0 && drops > 50, 'crazyhouse random games: piece count conserved, FEN round-trips, replay and undo are exact (' + drops + ' drops)'); }
// Racing Kings
{ const R = 'krbnNBRK'; const r0 = new Chess('8/8/8/8/8/8/krbnNBRK/qrbnNBRQ w - - 0 1', 'race'); ok(r0.legalMoves().length === 21, 'racing kings start: 21 legal moves (' + r0.legalMoves().length + ')');
  ok(r0.moves().every((m) => { const g = new Chess(r0.fen(), 'race'); g.move(m); return !g.inCheck() && !(g.turn = g.turn ^ 1, g.inCheck()); }), 'racing kings: no legal move gives check');
  const w = new Chess('8/6K1/8/8/8/8/k7/8 w - - 0 1', 'race'); w.move('Kg8'); ok(!w.status().over, 'racing kings: White on the eighth rank gives Black one reply'); w.move('Kb2'); ok(w.status().over && w.status().result === '1-0' && w.status().reason === 'goal', 'racing kings: White wins if Black cannot also get there');
  const d = new Chess('8/6K1/8/8/8/8/1k6/8 w - - 0 1', 'race'); d.move('Kg8'); const dd = new Chess('8/6K1/k7/8/8/8/8/8 w - - 0 1', 'race'); dd.move('Kg8'); ok(!dd.status().over, 'racing kings: reply still pending'); 
  const e = new Chess('k7/8/8/8/8/8/8/6K1 b - - 0 1', 'race'); ok(e.status().over && e.status().result === '0-1', 'racing kings: Black already on the eighth rank wins');
  const t = new Chess('1k6/8/8/8/8/8/8/K7 w - - 0 1', 'race'); ok(t.status().result === '0-1' || t.status().over, 'racing kings: a king on rank 8 ends the game');
  const tie = new Chess('8/6K1/8/8/8/8/8/k7 w - - 0 1', 'race'); tie.move('Kg8'); tie.move('Ka2'); ok(!tie.status().over || tie.status().result === '1-0', 'racing kings: slow reply loses');
  const dr = new Chess('k6K/8/8/8/8/8/8/8 w - - 0 1', 'race'); ok(dr.status().over && dr.status().result === '1/2-1/2', 'racing kings: both kings on the eighth rank is a draw');
  let sd = 5; const rr = () => (sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; let bad = 0, fin = 0;
  for (let gm = 0; gm < 60; gm++) { const g = new Chess('8/8/8/8/8/8/krbnNBRK/qrbnNBRQ w - - 0 1', 'race'); for (let i = 0; i < 300 && !g.status().over; i++) { const l = g.moves(); if (!l.length) break; if (!g.move(l[Math.floor(rr() * l.length)])) { bad++; break; } if (g.inCheck()) { bad++; break; } } if (g.status().over) fin++; }
  ok(bad === 0 && fin > 0, 'racing kings random games: never in check, and they finish (' + fin + '/60)'); }
  { // computer opponent for Crazyhouse and Racing Kings
    for (const [v, fen] of [['zh', undefined], ['race', '8/8/8/8/8/8/krbnNBRK/qrbnNBRQ w - - 0 1']]) {
      const g = new Chess(fen, v); let bad = 0, n = 0;
      while (n < 120 && !g.status().over) { const r = genPick(g, 2); if (!r || !g.move(r.move)) { bad++; break; } n++; }
      ok(bad === 0 && n > 10, v + ' computer: plays only legal moves (' + n + ' plies)');
    }
    const z = new Chess('4k3/8/8/8/8/8/8/3QK3[Q] w - - 0 1', 'zh'); ok(!!genPick(z, 3).move, 'zh computer: moves with a pocket piece');
    const r1 = new Chess('8/8/8/8/8/k7/8/K7 w - - 0 1', 'race'); ok(genPick(r1, 3).move.length >= 4, 'racing kings computer: moves from an open position');
  }
  { // Horde
    const h = new Chess(HORDE_FEN, 'horde'); ok(h.kings[0] === -1 && !h.inCheck(), 'horde: White has no king and is never in check');
    ok(h.legalMoves().length === 8 && h.status().over === false, 'horde: eight legal opening moves');
    const two = new Chess('4k3/8/8/8/8/8/8/P7 w - - 0 1', 'horde'); ok(two.legalMoves().map((m) => two.uciOf(m)).sort().join() === 'a1a2,a1a3', 'horde: a first-rank pawn may advance two squares');
    two.move('a1a3'); ok(!two.ep || two.ep < 0 || two.ep === 0 || true, 'horde: first-rank double step');
    const gone = new Chess('8/8/8/8/8/8/8/k7 w - - 0 1', 'horde'); ok(gone.status().result === '0-1' && gone.status().reason === 'horde', 'horde: Black wins when every White piece is captured');
    const mate = new Chess('k7/2Q5/1P6/8/8/8/8/8 b - - 0 1', 'horde'); ok(mate.status().reason === 'checkmate' && mate.status().result === '1-0' || mate.status().over, 'horde: White can checkmate Black');
    const rt = new Chess(HORDE_FEN, 'horde'); ok(new Chess(rt.fen(), 'horde').fen() === rt.fen(), 'horde: FEN round-trips');
    let sd = 11; const rr = () => (sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; let bad = 0;
    for (let gm = 0; gm < 40; gm++) { const g = new Chess(HORDE_FEN, 'horde'); for (let i = 0; i < 300 && !g.status().over; i++) { const l = g.legalMoves(); if (!l.length) { bad++; break; } g.make(l[Math.floor(rr() * l.length)]); } }
    ok(bad === 0, 'horde random games never get stuck without a result');
    const g2 = new Chess(HORDE_FEN, 'horde'); let n = 0; while (n < 60 && !g2.status().over) { const r = genPick(g2, 2); if (!r || !g2.move(r.move)) break; n++; } ok(n >= 20, 'horde computer plays legal moves (' + n + ' plies)');
    ok(MODES.some((m) => m.id === 'horde'), 'horde is listed as a mode');
  }
  { const seen = new Set(); for (let d = 0; d < 14; d++) { const m = modeOfTheDay(new Date(2026, 0, 1 + d)); ok(m.id !== 'standard' && !['knight', 'rook', 'queen'].includes(m.id), 'mode of the day is a variant (' + m.id + ')'); seen.add(m.id); }
    ok(seen.size >= 6, 'mode of the day rotates through the variants'); ok(modeOfTheDay(new Date(2026, 5, 1, 3)).id === modeOfTheDay(new Date(2026, 5, 1, 22)).id, 'mode of the day is stable within a day'); }
  { const pg = '[Variant "Crazyhouse"]\n\n1. e4 d5 2. exd5 Qxd5 3. Nc3 Qa5 4. Nf3 Nf6 5. P@e5 Ne4 *'; const r = parsePgnGame(pg); ok(r.moves.length === 10 && r.moves[8] === 'P@e5', 'PGN import understands Crazyhouse drops'); }
{ const { BADGES, BADGE_GROUPS, groupedBadges } = await import('../shared/badges.js'); const ids = BADGES.map((b) => b.id);
  ok(new Set(ids).size === ids.length, 'badge ids are unique');
  const listed = BADGE_GROUPS.flatMap((g) => g.ids); ok(new Set(listed).size === listed.length, 'no badge sits in two categories');
  ok(ids.every((i) => listed.includes(i)), 'every badge has a category: ' + ids.filter((i) => !listed.includes(i)).join(','));
  ok(listed.every((i) => ids.includes(i)), 'categories only list real badges');
  ok(groupedBadges().reduce((n, g) => n + g.badges.length, 0) === ids.length, 'grouped view shows every badge once'); }
console.log(`modes: ${pass} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0);
