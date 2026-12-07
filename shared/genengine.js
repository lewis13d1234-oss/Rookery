// A compact search for Crazyhouse and Racing Kings. The main engine's evaluation does not know about
// pockets or the race to the eighth rank, so these variants get their own small alpha-beta search.
const VAL = [0, 100, 300, 320, 500, 900, 0]; // pawn knight bishop rook queen king
const WIN = 30000;

function evaluate(pos) {
  const us = pos.turn, b = pos.b; let s = 0;
  for (let sq = 0; sq < 128; sq += (sq & 7) === 7 ? 9 : 1) {
    const p = b[sq]; if (!p) continue; const t = p & 7, c = (p >> 3) & 1, rank = sq >> 4;
    let v = VAL[t];
    if (pos.variant === 'zh') { if (t === 1) v += (c ? 6 - rank : rank - 1) * 6; if (t === 2 || t === 3) v += 12 - Math.abs(3.5 - (sq & 7)) * 3 - Math.abs(3.5 - rank) * 3; }
    else if (pos.variant === 'horde') { if (t === 1) v += (c ? 6 - rank : rank) * 8; }
    else if (pos.variant === 'race') { if (t === 6) v += (c ? 7 - rank : rank) * 160; else v += (t === 5 ? 20 : 0); }
    s += c === us ? v : -v;
  }
  if (pos.variant === 'zh') for (let t = 1; t <= 5; t++) s += (pos.pk[us][t] - pos.pk[us ^ 1][t]) * (VAL[t] * 0.85 + 15);
  return s;
}

function order(pos, moves) {
  const sc = moves.map((m) => { const cap = pos.b[(m >> 7) & 127]; return [m, cap ? VAL[cap & 7] * 10 - 1 : 0]; });
  sc.sort((x, y) => y[1] - x[1]); return sc.map((x) => x[0]);
}

export function genSearch(pos, depth, nodeLimit = 120000) {
  let nodes = 0, stop = false;
  const rec = (d, alpha, beta, ply) => {
    if (++nodes > nodeLimit) { stop = true; return 0; }
    const vr = pos.variantResult(); if (vr) { if (vr.result === '1/2-1/2') return 0; const winner = vr.result === '1-0' ? 0 : 1; return winner === pos.turn ? WIN - ply : -WIN + ply; }
    const moves = pos.legalMoves();
    if (!moves.length) return pos.inCheck() ? -WIN + ply : 0;
    if (d <= 0) return evaluate(pos);
    let best = -Infinity;
    for (const m of order(pos, moves)) {
      pos.make(m); const s = -rec(d - 1, -beta, -alpha, ply + 1); pos.unmake();
      if (stop) return 0;
      if (s > best) best = s; if (s > alpha) alpha = s; if (alpha >= beta) break;
    }
    return best;
  };
  const scored = [];
  for (const m of order(pos, pos.legalMoves())) { pos.make(m); const s = -rec(depth - 1, -Infinity, Infinity, 1); pos.unmake(); if (stop) return null; scored.push({ m, s }); }
  scored.sort((x, y) => y.s - x.s);
  return scored;
}

/** Picks a move for the side to move. `level` is 1-6; lower levels look less far and sometimes slip. */
export function genPick(pos, level = 3, rnd = Math.random) {
  const moves = pos.legalMoves(); if (!moves.length) return null;
  if (moves.length === 1) return { move: pos.uciOf(moves[0]) };
  const i = Math.max(0, Math.min(5, level - 1)), depth = [1, 2, 2, 3, 3, 4][i] + (pos.variant === 'race' && i >= 2 ? 1 : 0) + (pos.variant === 'horde' ? 1 : 0), slack = [250, 120, 50, 20, 6, 0][i];
  let scored = null;
  for (let d = 1; d <= depth; d++) { const r = genSearch(pos, d, d >= 4 ? 220000 : 120000); if (!r) break; scored = r; if (r[0].s >= WIN - 50) break; }
  if (!scored) return { move: pos.uciOf(moves[Math.floor(rnd() * moves.length)]) };
  const top = scored[0].s, pool = scored.filter((x) => x.s >= top - slack && (x.s < WIN - 50 || top >= WIN - 50));
  const pick = pool[Math.floor(rnd() * pool.length)] || scored[0];
  return { move: pos.uciOf(pick.m), score: pick.s };
}
