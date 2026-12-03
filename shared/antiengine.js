// A small search for Antichess (losing chess): captures are compulsory and the side with the fewest pieces
// (or no legal move) wins, so "good" means giving material away without running out of tempo.
// The standard engine's evaluation is built for normal chess, so Antichess has its own, simpler one.
const VAL = [0, 1, 3, 3, 5, 9, 4]; // pawn knight bishop rook queen king (the king is just a piece here)
const WIN = 30000;

function material(pos, color) {
  let m = 0, n = 0; const b = pos.b;
  for (let sq = 0; sq < 128; sq += (sq & 7) === 7 ? 9 : 1) { const p = b[sq]; if (p && ((p >> 3) & 1) === color) { m += VAL[p & 7]; n++; } }
  return { m, n };
}

// Positive is good for the side to move.
function evaluate(pos) {
  const us = pos.turn, a = material(pos, us), t = material(pos, us ^ 1);
  return (t.m - a.m) * 10 + (t.n - a.n) * 12;
}

export function antiSearch(pos, depth, nodeLimit = 150000) {
  let nodes = 0, stop = false;
  const rec = (d, alpha, beta, ply, ext) => {
    if (++nodes > nodeLimit) { stop = true; return 0; }
    const moves = pos.legalMoves();
    if (!moves.length) return WIN - ply; // no moves left: the side to move wins
    if (d <= 0) return evaluate(pos);
    let best = -Infinity;
    for (const m of moves) {
      pos.make(m); const s = -rec(d - 1, -beta, -alpha, ply + 1, ext); pos.unmake();
      if (stop) return 0;
      if (s > best) best = s; if (s > alpha) alpha = s; if (alpha >= beta) break;
    }
    return best;
  };
  const moves = pos.legalMoves(); const scored = [];
  for (const m of moves) { pos.make(m); const s = -rec(depth - 1, -Infinity, Infinity, 1, 0); pos.unmake(); if (stop) return null; scored.push({ m, s }); }
  scored.sort((x, y) => y.s - x.s);
  return scored;
}

/** Picks a move for the side to move. `level` is 1-6 (see LEVELS); lower levels look less far and sometimes slip. */
export function antiPick(pos, level = 3, rnd = Math.random) {
  const moves = pos.legalMoves(); if (!moves.length) return null;
  if (moves.length === 1) return { move: pos.uciOf(moves[0]) };
  const depth = [1, 2, 2, 3, 4, 5][Math.max(0, Math.min(5, level - 1))], slack = [60, 30, 12, 4, 0, 0][Math.max(0, Math.min(5, level - 1))];
  let scored = null;
  for (let d = 1; d <= depth; d++) { const r = antiSearch(pos, d); if (!r) break; scored = r; if (r[0].s >= WIN - 50) break; }
  if (!scored) { const m = moves[Math.floor(rnd() * moves.length)]; return { move: pos.uciOf(m) }; }
  const top = scored[0].s, pool = scored.filter((x) => x.s >= top - slack && (x.s < WIN - 50 || top >= WIN - 50));
  const pick = pool[Math.floor(rnd() * pool.length)] || scored[0];
  return { move: pos.uciOf(pick.m), score: pick.s };
}
