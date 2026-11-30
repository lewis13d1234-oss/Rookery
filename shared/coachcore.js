// Pure helpers for the coach (no browser dependencies, so they can be unit tested in Node).
const MATE = 30000;
/** Classify a move by how much worse it is than the best one (centipawns). */
export function classify(loss, isTop) { if (isTop || loss <= 5) return 'best'; if (loss <= 40) return 'good'; if (loss <= 100) return 'inaccuracy'; if (loss <= 250) return 'mistake'; return 'blunder'; }
export function judgeMove(scores, uci) {
  if (!scores?.length) return null; const best = scores[0], mine = scores.find((s) => s.move === uci); if (!mine) return null;
  const cap = (x) => Math.max(-1500, Math.min(1500, x)); const loss = Math.max(0, cap(best.score) - cap(mine.score));
  return { kind: classify(loss, mine.move === best.move), loss, best: best.move, score: mine.score };
}
/** Mate distance in full moves from a root score (positive = the side to move mates), or null. */
export function mateIn(score) { if (Math.abs(score) < MATE - 200) return null; return Math.max(1, Math.ceil((MATE - Math.abs(score)) / 2)) * Math.sign(score); }
/** What should the coach say about the position? `best` is the best root score for the side to move (the human), `prev` the last one. */
export function situation(best, prev) {
  const m = mateIn(best); if (m) return m > 0 ? { kind: 'mateFor', n: m } : { kind: 'mateAgainst', n: -m };
  if (best <= -300 && (prev == null || prev > -300)) return { kind: 'trouble' };
  if (best >= 300 && (prev == null || prev < 300)) return { kind: 'winning' };
  return null;
}
/** Share of moves that were best, good (full credit) or inaccurate (half credit), as a whole percentage. */
export function accuracy(tally) { const t = tally.best + tally.good + tally.inaccuracy + tally.mistake + tally.blunder; return t ? Math.round(((tally.best + tally.good + 0.5 * tally.inaccuracy) / t) * 100) : null; }
export const MARK = { best: '★', good: '', inaccuracy: '?!', mistake: '?', blunder: '??' };
