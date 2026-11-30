// Pure helpers for the coach (no browser dependencies, so they can be unit tested in Node).
/** Classify a move by how much worse it is than the best one (centipawns). */
export function classify(loss, isTop) { if (isTop || loss <= 5) return 'best'; if (loss <= 40) return 'good'; if (loss <= 100) return 'inaccuracy'; if (loss <= 250) return 'mistake'; return 'blunder'; }
export function judgeMove(scores, uci) {
  if (!scores?.length) return null; const best = scores[0], mine = scores.find((s) => s.move === uci); if (!mine) return null;
  const cap = (x) => Math.max(-1500, Math.min(1500, x)); const loss = Math.max(0, cap(best.score) - cap(mine.score));
  return { kind: classify(loss, mine.move === best.move), loss, best: best.move };
}
