// King of the Hill and Three-check. The rules live in Chess (variant property); this file only helps a
// computer opponent respect them: take an immediate win, and never allow one.
export const VARIANTS = { koth: 'King of the Hill', '3check': 'Three-check', anti: 'Antichess', zh: 'Crazyhouse', race: 'Racing Kings', horde: 'Horde' };
const HILL = new Set([0x33, 0x34, 0x43, 0x44]);

function winsNow(pos, us, checksBefore, variant) { // call right after `us` made a move
  if (variant === 'koth') return HILL.has(pos.kings[us]);
  return pos.inCheck() && checksBefore[us] + 1 >= 3;
}

/** The move the computer should play: a winning move if there is one, otherwise `uci` unless it lets the opponent win at once. */
export function variantPick(chess, uci, scores = null) {
  const variant = chess.variant; if (!variant) return uci;
  const us = chess.turn, them = us ^ 1, checks = chess.checks.slice();
  const legal = chess.legalMoves(); if (!legal.length) return uci;
  for (const m of legal) { chess.make(m); const w = winsNow(chess, us, checks, variant); chess.unmake(); if (w) return chess.uciOf(m); }
  const safe = [];
  for (const m of legal) {
    chess.make(m); const mine = variant === '3check' && chess.inCheck() ? checks[us] + 1 : checks[us];
    let bad = false; const reply = chess.legalMoves();
    for (const r of reply) { chess.make(r); const w = winsNow(chess, them, [checks[0], checks[1]].map((v, i) => (i === us ? mine : v)), variant); chess.unmake(); if (w) { bad = true; break; } }
    chess.unmake(); if (!bad) safe.push(chess.uciOf(m));
  }
  if (!safe.length || safe.includes(uci)) return uci;
  if (scores) { const best = scores.find((s) => safe.includes(s.move)); if (best) return best.move; }
  return safe[0];
}
