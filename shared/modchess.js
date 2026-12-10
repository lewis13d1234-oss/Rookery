// Modded chess: a small rules engine where every piece is defined by a few lines of a safe move language.
// Nothing here evaluates user text as code: rules are parsed into plain data and checked against hard limits.
//
// Move language (one atom per line, or separated by ";"):
//   slide(dirs[, max])     move any number of squares along each direction (rook = slide(orth))
//   step(dirs)             move one square (king = step(all))
//   leap(a, b)             jump a squares one way and b the other, in all 8 mirrored ways (knight = leap(1,2))
//   jump(dx, dy)           one single jump, relative to the piece's side (dy is forward)
//   cannon(dirs)           move like a rook-style slide, capture only by hopping over exactly one piece
//   first(dir, n)          move up to n squares, only on the piece's first move (a pawn's double step)
//   teleport()             go to any empty square
// Directions: N S E W NE NW SE SW, or relative to the piece's side F B L R FL FR BL BR,
// or groups orth, diag, all, fwd (F, FL, FR) and back (B, BL, BR).
// Add words after an atom: "move" (cannot capture), "capture" (can only capture), "through" (slides past other pieces).
// Examples:  slide(all); leap(1,2)          step(F) move; step(FL,FR) capture; first(F,2)

export const LIMITS = { atoms: 24, text: 700, name: 24, glyph: 4, maxRange: 7 };
export const FILES = 'abcdefgh';

// Directions are [dx, dr]: dx towards the h-file, dr towards rank 8. White moves with +dr.
const ABS = { N: [0, 1], S: [0, -1], E: [1, 0], W: [-1, 0], NE: [1, 1], NW: [-1, 1], SE: [1, -1], SW: [-1, -1] };
const REL = { F: [0, 1], B: [0, -1], R: [1, 0], L: [-1, 0], FR: [1, 1], FL: [-1, 1], BR: [1, -1], BL: [-1, -1] };
const GROUPS = {
  orth: ['N', 'S', 'E', 'W'], diag: ['NE', 'NW', 'SE', 'SW'], all: ['N', 'S', 'E', 'W', 'NE', 'NW', 'SE', 'SW'],
  fwd: ['F', 'FL', 'FR'], back: ['B', 'BL', 'BR'], side: ['L', 'R'],
};
const dirVec = (name, color) => {
  if (ABS[name]) return ABS[name];
  const v = REL[name]; return color === 'w' ? v : [-v[0], -v[1]];
};

export class ParseError extends Error { constructor(msg, line) { super(line ? `Line ${line}: ${msg}` : msg); this.line = line || 0; } }

/** Parse the rules text of a piece into atoms. Throws ParseError with a friendly message. */
export function parseRules(text) {
  const src = String(text ?? '');
  if (src.length > LIMITS.text) throw new ParseError(`Too long: keep the rules under ${LIMITS.text} characters.`);
  const atoms = []; const lines = src.split('\n');
  lines.forEach((raw, li) => {
    const line = raw.replace(/\/\/.*$|#.*$/, '').trim(); if (!line) return;
    for (const part of line.split(';')) {
      const t = part.trim(); if (!t) continue;
      const m = /^([a-z]+)\s*\(([^)]*)\)\s*([a-z\s]*)$/i.exec(t);
      if (!m) throw new ParseError(`I can't read "${t}". Try something like slide(diag) or leap(1,2).`, li + 1);
      const kind = m[1].toLowerCase(), args = m[2].split(',').map((x) => x.trim()).filter(Boolean), words = m[3].toLowerCase().split(/\s+/).filter(Boolean);
      let mode = 'both', through = false;
      for (const w of words) { if (w === 'move') mode = 'move'; else if (w === 'capture') mode = 'capture'; else if (w === 'through') through = true; else throw new ParseError(`Unknown word "${w}". After an atom you can add move, capture or through.`, li + 1); }
      const dirs = (names) => {
        const out = [];
        for (const nm of names) { const u = nm.toUpperCase(), g = GROUPS[nm.toLowerCase()];
          if (g) out.push(...g); else if (ABS[u] || REL[u]) out.push(u); else throw new ParseError(`Unknown direction "${nm}". Use N, S, E, W, NE, F, FL, orth, diag, all and so on.`, li + 1); }
        return [...new Set(out)];
      };
      const num = (v, lo, hi, what) => { const n = Number(v); if (!Number.isInteger(n) || n < lo || n > hi) throw new ParseError(`${what} must be a whole number from ${lo} to ${hi}.`, li + 1); return n; };
      let atom;
      if (kind === 'slide') { if (!args.length) throw new ParseError('slide needs directions, for example slide(orth).', li + 1);
        const last = args[args.length - 1], hasMax = /^\d+$/.test(last); atom = { kind, dirs: dirs(hasMax ? args.slice(0, -1) : args), max: hasMax ? num(last, 1, LIMITS.maxRange, 'The range') : LIMITS.maxRange, mode, through }; }
      else if (kind === 'step') { if (!args.length) throw new ParseError('step needs directions, for example step(all).', li + 1); atom = { kind: 'slide', dirs: dirs(args), max: 1, mode, through }; }
      else if (kind === 'leap') { if (args.length !== 2) throw new ParseError('leap needs two numbers, for example leap(1,2).', li + 1);
        const a = num(args[0], 0, 7, 'Leap distance'), b = num(args[1], 0, 7, 'Leap distance'); if (!a && !b) throw new ParseError('A leap must move somewhere.', li + 1);
        const offs = new Set(); for (const [x, y] of [[a, b], [b, a]]) for (const sx of [1, -1]) for (const sy of [1, -1]) offs.add(`${x * sx},${y * sy}`);
        atom = { kind: 'leap', offs: [...offs].map((s) => s.split(',').map(Number)), mode }; }
      else if (kind === 'jump') { if (args.length !== 2) throw new ParseError('jump needs dx and dy, for example jump(0,2).', li + 1);
        const dx = num(args[0], -7, 7, 'dx'), dy = num(args[1], -7, 7, 'dy'); if (!dx && !dy) throw new ParseError('A jump must move somewhere.', li + 1); atom = { kind: 'jump', dx, dy, mode }; }
      else if (kind === 'cannon') { if (!args.length) throw new ParseError('cannon needs directions, for example cannon(orth).', li + 1); atom = { kind, dirs: dirs(args), max: LIMITS.maxRange }; }
      else if (kind === 'first') { if (args.length !== 2) throw new ParseError('first needs a direction and a distance, for example first(F,2).', li + 1);
        atom = { kind, dirs: dirs([args[0]]), max: num(args[1], 2, LIMITS.maxRange, 'The distance'), mode: 'move' }; }
      else if (kind === 'teleport') { if (args.length) throw new ParseError('teleport() takes no arguments.', li + 1); atom = { kind, mode: mode === 'both' ? 'move' : mode }; }
      else throw new ParseError(`Unknown move "${kind}". The moves are slide, step, leap, jump, cannon, first and teleport.`, li + 1);
      atoms.push(atom); if (atoms.length > LIMITS.atoms) throw new ParseError(`Too many moves: the limit is ${LIMITS.atoms}.`, li + 1);
    }
  });
  if (!atoms.length) throw new ParseError('Add at least one move, for example slide(all).');
  return atoms;
}

// ---- piece definitions -------------------------------------------------------------------------------------
export const BUILTIN = {
  p: { id: 'p', name: 'Pawn', glyph: '', rules: 'step(F) move\nstep(FL,FR) capture\nfirst(F,2)', royal: false, promote: 'q', builtin: true },
  n: { id: 'n', name: 'Knight', glyph: '', rules: 'leap(1,2)', royal: false, promote: 'none', builtin: true },
  b: { id: 'b', name: 'Bishop', glyph: '', rules: 'slide(diag)', royal: false, promote: 'none', builtin: true },
  r: { id: 'r', name: 'Rook', glyph: '', rules: 'slide(orth)', royal: false, promote: 'none', builtin: true },
  q: { id: 'q', name: 'Queen', glyph: '', rules: 'slide(all)', royal: false, promote: 'none', builtin: true },
  k: { id: 'k', name: 'King', glyph: '', rules: 'step(all)', royal: true, promote: 'none', builtin: true },
};
export const ROLES = ['p', 'n', 'b', 'r', 'q', 'k'];
export const ROLE_NAMES = { p: 'Pawns', n: 'Knights', b: 'Bishops', r: 'Rooks', q: 'Queen', k: 'King' };

/** Ready-made custom pieces to start from. */
export const TEMPLATES = [
  { name: 'Amazon', glyph: '\u{1F984}', rules: 'slide(all)\nleap(1,2)', royal: false, promote: 'none', blurb: 'A queen and a knight in one piece.' },
  { name: 'Archbishop', glyph: '\u{1F3F9}', rules: 'slide(diag)\nleap(1,2)', royal: false, promote: 'none', blurb: 'A bishop that can also jump like a knight.' },
  { name: 'Chancellor', glyph: '\u{1F6E1}', rules: 'slide(orth)\nleap(1,2)', royal: false, promote: 'none', blurb: 'A rook that can also jump like a knight.' },
  { name: 'Nightrider', glyph: '\u{1F40E}', rules: 'jump(1,2); jump(2,1); jump(-1,2); jump(-2,1); jump(1,-2); jump(2,-1); jump(-1,-2); jump(-2,-1)', royal: false, promote: 'none', blurb: 'Knight jumps, one at a time.' },
  { name: 'Cannon', glyph: '\u{1F4A3}', rules: 'cannon(orth)', royal: false, promote: 'none', blurb: 'Slides like a rook, captures by hopping over exactly one piece.' },
  { name: 'Ghost', glyph: '\u{1F47B}', rules: 'slide(orth) through\nstep(diag)', royal: false, promote: 'none', blurb: 'Drifts through other pieces along files and ranks.' },
  { name: 'Teleporter', glyph: '⚡', rules: 'teleport()\nstep(all)', royal: false, promote: 'none', blurb: 'Can appear on any empty square.' },
  { name: 'Soldier', glyph: '\u{1F482}', rules: 'step(F)\nstep(L,R)\nfirst(F,3)', royal: false, promote: 'q', blurb: 'A pawn that also steps sideways and can capture straight ahead.' },
  { name: 'Dragon King', glyph: '\u{1F432}', rules: 'step(all)\nleap(2,2)', royal: true, promote: 'none', blurb: 'A royal piece that can also leap two squares diagonally.' },
  { name: 'Wall', glyph: '\u{1F9F1}', rules: 'step(L,R) move', royal: false, promote: 'none', blurb: 'Slow, but never gives way.' },
];

const cleanText = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
/** Validate a piece definition from storage or an import. Returns a clean copy or throws ParseError. */
export function cleanPiece(p) {
  if (!p || typeof p !== 'object') throw new ParseError('That is not a piece.');
  const name = cleanText(p.name, LIMITS.name); if (!name) throw new ParseError('Give the piece a name.');
  const rules = String(p.rules ?? '').slice(0, LIMITS.text); parseRules(rules);
  const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d);
  const shape = ['round', 'shield', 'square', 'diamond'].includes(p.shape) ? p.shape : 'round';
  return { id: /^c_[a-z0-9]{3,12}$/.test(p.id) ? p.id : 'c_' + Math.random().toString(36).slice(2, 8), name, glyph: cleanText(p.glyph, LIMITS.glyph) || name[0].toUpperCase(), rules, royal: !!p.royal,
    promote: /^(none|[pnbrq]|c_[a-z0-9]{3,12})$/.test(p.promote) ? p.promote : 'none', value: Number.isFinite(+p.value) && +p.value > 0 ? Math.min(2000, Math.round(+p.value)) : 0,
    ring: hex(p.ring, '#d8932a'), light: hex(p.light, '#f4efe3'), dark: hex(p.dark, '#2a2620'), shape, note: cleanText(p.note, 160) };
}

// ---- game state ------------------------------------------------------------------------------------------------
// Square index = rank*8 + file, with rank 0 = rank 1. A piece is { t: pieceId, c: 'w'|'b', m: hasMoved }.
const sqName = (i) => FILES[i & 7] + ((i >> 3) + 1);
export const nameToSq = (n) => FILES.indexOf(n[0]) + (Number(n[1]) - 1) * 8;
export { sqName };

export class ModGame {
  /** defs: map of pieceId -> definition (built-ins are added automatically). army: role -> pieceId. */
  constructor({ defs = {}, army = {}, board = null, turn = 'w' } = {}) {
    this.defs = {}; this.atoms = {};
    for (const d of [...Object.values(BUILTIN), ...Object.values(defs)]) this.addDef(d);
    this.army = { ...Object.fromEntries(ROLES.map((r) => [r, r])), ...army };
    for (const r of ROLES) if (!this.defs[this.army[r]]) throw new ParseError(`Unknown piece for ${ROLE_NAMES[r]}.`);
    if (!this.defs[this.army.k].royal) throw new ParseError('The piece in the King slot must be royal, or the game could never end.');
    this.board = board ? board.map((x) => (x ? { ...x } : null)) : this.initialBoard(); this.turn = turn; this.history = []; this.noProgress = 0; this.seen = new Map(); this.note();
  }
  addDef(d) { this.defs[d.id] = d; this.atoms[d.id] = parseRules(d.rules); }
  initialBoard() {
    const b = Array(64).fill(null), back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    for (let f = 0; f < 8; f++) {
      b[f] = { t: this.army[back[f]], c: 'w', m: false }; b[56 + f] = { t: this.army[back[f]], c: 'b', m: false };
      b[8 + f] = { t: this.army.p, c: 'w', m: false }; b[48 + f] = { t: this.army.p, c: 'b', m: false };
    }
    return b;
  }
  key() { return this.turn + this.board.map((x) => (x ? x.t + x.c + (x.m ? 1 : 0) : '-')).join(','); }
  note() { const k = this.key(); this.seen.set(k, (this.seen.get(k) || 0) + 1); }
  roleOf(id) { return ROLES.find((r) => this.army[r] === id); }

  /** Every square a piece could move to ({to, capture, promo}), ignoring check. */
  pseudo(i, board = this.board) {
    const p = board[i]; if (!p) return []; const atoms = this.atoms[p.t], out = [], x0 = i & 7, r0 = i >> 3, seen = new Set();
    const push = (to, cap) => { const k = to + (cap ? 'c' : 'm'); if (!seen.has(k)) { seen.add(k); out.push({ from: i, to, capture: cap }); } };
    const land = (x, r, mode, atomThrough) => { // can this piece land on (x,r)? -> 'stop' tells the slide it is blocked
      if (x < 0 || x > 7 || r < 0 || r > 7) return 'out'; const j = r * 8 + x, o = board[j];
      if (!o) { if (mode !== 'capture') push(j, false); return 'empty'; }
      if (o.c !== p.c && mode !== 'move') push(j, true); return 'blocked';
    };
    for (const a of atoms) {
      if (a.kind === 'slide') for (const d of a.dirs) { const [dx, dr] = dirVec(d, p.c);
        for (let s = 1; s <= a.max; s++) { const res = land(x0 + dx * s, r0 + dr * s, a.mode); if (res === 'out') break; if (res === 'blocked' && !a.through) break; } }
      else if (a.kind === 'leap') for (const [dx, dr] of a.offs) land(x0 + dx, r0 + dr, a.mode);
      else if (a.kind === 'jump') { const sgn = p.c === 'w' ? 1 : -1; land(x0 + a.dx * sgn, r0 + a.dy * sgn, a.mode); }
      else if (a.kind === 'first') { if (!p.m) for (const d of a.dirs) { const [dx, dr] = dirVec(d, p.c); for (let s = 1; s <= a.max; s++) { const x = x0 + dx * s, r = r0 + dr * s; if (x < 0 || x > 7 || r < 0 || r > 7 || board[r * 8 + x]) break; push(r * 8 + x, false); } } }
      else if (a.kind === 'teleport') { for (let j = 0; j < 64; j++) { const o = board[j]; if (!o && a.mode !== 'capture') push(j, false); else if (o && o.c !== p.c && a.mode !== 'move') push(j, true); } }
      else if (a.kind === 'cannon') for (const d of a.dirs) { const [dx, dr] = dirVec(d, p.c); let screen = false;
        for (let s = 1; s <= a.max; s++) { const x = x0 + dx * s, r = r0 + dr * s; if (x < 0 || x > 7 || r < 0 || r > 7) break; const o = board[r * 8 + x];
          if (!screen) { if (o) screen = true; else push(r * 8 + x, false); } else if (o) { if (o.c !== p.c) push(r * 8 + x, true); break; } } }
    }
    return out;
  }
  isRoyal(p) { return !!p && this.defs[p.t].royal; }
  /** Is any royal piece of `color` attacked on `board`? */
  inCheckOn(board, color) {
    let any = false; for (let i = 0; i < 64; i++) { const p = board[i]; if (p && p.c === color && this.isRoyal(p)) { any = true; if (this.attackedBy(board, i, color === 'w' ? 'b' : 'w')) return true; } }
    void any; return false;
  }
  attackedBy(board, sq, by) {
    for (let i = 0; i < 64; i++) { const p = board[i]; if (p && p.c === by) for (const m of this.pseudo(i, board)) if (m.capture && m.to === sq) return true; }
    return false;
  }
  apply(board, m) {
    const b = board.slice(), p = { ...b[m.from], m: true }; b[m.from] = null;
    const last = p.c === 'w' ? 7 : 0, def = this.defs[p.t];
    if ((m.to >> 3) === last && def.promote && def.promote !== 'none') { const id = ROLES.includes(def.promote) ? this.army[def.promote] : def.promote; if (id && this.defs[id]) p.t = id; }
    b[m.to] = p; return b;
  }
  legalFrom(i) { const p = this.board[i]; if (!p || p.c !== this.turn) return []; return this.pseudo(i).filter((m) => !this.inCheckOn(this.apply(this.board, m), p.c)); }
  legalMoves() { const out = []; for (let i = 0; i < 64; i++) if (this.board[i] && this.board[i].c === this.turn) out.push(...this.legalFrom(i)); return out; }
  inCheck(color = this.turn) { return this.inCheckOn(this.board, color); }
  /** Play a move {from,to}. Returns the move record or null when illegal. */
  move(from, to) {
    const m = this.legalFrom(from).find((x) => x.to === to); if (!m) return null;
    const rec = { from, to, piece: this.board[from].t, color: this.turn, captured: this.board[to] ? this.board[to].t : null, before: this.board, beforeNoProgress: this.noProgress };
    const wasPawnLike = this.defs[this.board[from].t].promote !== 'none' || this.roleOf(this.board[from].t) === 'p';
    this.board = this.apply(this.board, m); this.turn = this.turn === 'w' ? 'b' : 'w'; this.noProgress = rec.captured || wasPawnLike ? 0 : this.noProgress + 1;
    rec.promoted = this.board[to].t !== rec.piece ? this.board[to].t : null; rec.check = this.inCheck(); this.history.push(rec); this.note(); return rec;
  }
  undo() { const r = this.history.pop(); if (!r) return null; const k = this.key(); const n = (this.seen.get(k) || 1) - 1; if (n) this.seen.set(k, n); else this.seen.delete(k); this.board = r.before; this.turn = r.color; this.noProgress = r.beforeNoProgress; return r; }
  /** { over, result: '1-0'|'0-1'|'1/2-1/2', reason } */
  status() {
    if (!this.legalMoves().length) return this.inCheck() ? { over: true, result: this.turn === 'w' ? '0-1' : '1-0', reason: 'checkmate' } : { over: true, result: '1/2-1/2', reason: 'stalemate' };
    if ((this.seen.get(this.key()) || 0) >= 3) return { over: true, result: '1/2-1/2', reason: 'repetition' };
    if (this.noProgress >= 100) return { over: true, result: '1/2-1/2', reason: 'fifty-move rule' };
    return { over: false };
  }
}

// ---- computer opponent ---------------------------------------------------------------------------------------------
/** A rough value for a piece: the explicit value, else how many squares it reaches from a central square. */
export function pieceValue(game, id) {
  const d = game.defs[id]; if (d.value) return d.value; if (d.royal) return 20000;
  if (game._val?.[id]) return game._val[id]; game._val ||= {};
  const g = new ModGame({ defs: {}, army: {}, board: Array(64).fill(null) }); g.defs = game.defs; g.atoms = game.atoms;
  let best = 0; for (const sq of [27, 28, 35, 36]) { const b = Array(64).fill(null); b[sq] = { t: id, c: 'w', m: true }; best = Math.max(best, g.pseudo(sq, b).length); }
  // pawn-like pieces only reach a few squares but also promote, so give them a small floor
  return (game._val[id] = Math.max(100, Math.min(1500, best * 36)));
}
const evaluate = (g) => {
  let s = 0;
  for (let i = 0; i < 64; i++) { const p = g.board[i]; if (!p) continue; const v = pieceValue(g, p.t) + (g.roleOf(p.t) === 'p' ? ((p.c === 'w' ? i >> 3 : 7 - (i >> 3)) * 6) : 0)
      + (3.5 - Math.abs(3.5 - (i & 7))) * 4 + (3.5 - Math.abs(3.5 - (i >> 3))) * 4; s += p.c === 'w' ? v : -v; }
  return s;
};
/** Pick a move for the side to move. level 1 (easy, sometimes random) to 3 (looks a few moves ahead). */
export function pickMove(game, level = 2, rnd = Math.random, budgetMs = 1200) {
  const moves = game.legalMoves(); if (!moves.length) return null; if (moves.length === 1) return moves[0];
  if (level <= 1 && rnd() < 0.35) return moves[Math.floor(rnd() * moves.length)];
  const depth = level >= 3 ? 3 : level === 2 ? 2 : 1, deadline = Date.now() + budgetMs, me = game.turn;
  const order = (g, ms) => ms.sort((a, b) => ((g.board[b.to] ? pieceValue(g, g.board[b.to].t) : 0) - (g.board[a.to] ? pieceValue(g, g.board[a.to].t) : 0)));
  const search = (d, alpha, beta) => {
    const ms = game.legalMoves();
    if (!ms.length) return game.inCheck() ? -1e6 - d : 0;
    if (d === 0) return (game.turn === 'w' ? 1 : -1) * evaluate(game);
    let best = -Infinity; for (const m of order(game, ms)) {
      const rec = game.move(m.from, m.to); const v = -search(d - 1, -beta, -alpha); game.undo(); void rec;
      if (v > best) best = v; if (best > alpha) alpha = best; if (alpha >= beta || Date.now() > deadline) break;
    }
    return best;
  };
  let bestMoves = [], best = -Infinity;
  for (const m of order(game, moves)) {
    const rec = game.move(m.from, m.to); const v = -search(depth - 1, -Infinity, Infinity); game.undo();
    if (v > best + 1e-9) { best = v; bestMoves = [m]; } else if (Math.abs(v) < 1e5 && Math.abs(best) < 1e5 && Math.abs(v - best) < 6) bestMoves.push(m);
    if (Date.now() > deadline && bestMoves.length) break;
  }
  void me; return bestMoves[Math.floor(rnd() * bestMoves.length)] || moves[0];
}
