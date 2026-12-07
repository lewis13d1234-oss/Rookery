// Rookery rules engine — full legal chess on a 0x88 board.
// Shared by the server (authoritative validation), the browser (UI) and the search engine.
// Verified against published perft counts (see test/perft.test.js).

export const WHITE = 0, BLACK = 1;
export const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const FILES = 'abcdefgh';
const TYPE_CHARS = ' pnbrqk';
const PIECE_LETTERS = ' PNBRQK';

export const sqName = (s) => FILES[s & 7] + ((s >> 4) + 1);
export const sqFromName = (n) => {
  if (typeof n !== 'string' || !/^[a-h][1-8]$/.test(n)) return -1;
  return (n.charCodeAt(0) - 97) + (n.charCodeAt(1) - 49) * 16;
};

// move int: from(7) | to(7)<<7 | promo(3)<<14 | flags<<17
const F_CAP = 1, F_EP = 2, F_KS = 4, F_QS = 8, F_DBL = 16, F_DROP = 32; // a drop (Crazyhouse) has from === to and the dropped piece type in the promo field
export const mFrom = (m) => m & 127;
export const mTo = (m) => (m >> 7) & 127;
export const mPromo = (m) => (m >> 14) & 7;
export const mFlags = (m) => m >> 17;
export const mkMove = (from, to, promo = 0, flags = 0) => from | (to << 7) | (promo << 14) | (flags << 17);
export const isCapture = (m) => (m >> 17) & (F_CAP | F_EP);
export { F_CAP, F_EP, F_KS, F_QS, F_DBL, F_DROP };

const KNIGHT_OFFS = [-33, -31, -18, -14, 14, 18, 31, 33];
const KING_OFFS = [-17, -16, -15, -1, 1, 15, 16, 17];
const BISHOP_OFFS = [-17, -15, 15, 17];
const ROOK_OFFS = [-16, -1, 1, 16];


// ---- Zobrist (deterministic) ----
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) | 0;
  };
}
const rnd = mulberry32(0xC0FFEE);
const zLo = new Int32Array(16 * 128), zHi = new Int32Array(16 * 128);
for (let i = 0; i < zLo.length; i++) { zLo[i] = rnd(); zHi[i] = rnd(); }
const zSideLo = rnd(), zSideHi = rnd();
const zCastLo = new Int32Array(16), zCastHi = new Int32Array(16);
for (let i = 0; i < 16; i++) { zCastLo[i] = rnd(); zCastHi[i] = rnd(); }
const zEpLo = new Int32Array(8), zEpHi = new Int32Array(8);
for (let i = 0; i < 8; i++) { zEpLo[i] = rnd(); zEpHi[i] = rnd(); }
const zPLo = new Int32Array(16 * 24), zPHi = new Int32Array(16 * 24); // Crazyhouse pockets: (coloured piece, count)
for (let i = 0; i < zPLo.length; i++) { zPLo[i] = rnd(); zPHi[i] = rnd(); }

const MAXPLY = 2048;
const HILL = new Set([0x33, 0x34, 0x43, 0x44]); // d4 e4 d5 e5 on the 0x88 board

export class Chess {
  constructor(fen = START_FEN, variant = null) {
    this.b = new Int8Array(128);
    this.kings = [4, 116];
    this.cm = new Int8Array(128).fill(15); this.rk = [[7, 0], [119, 112]]; this.c960 = false;
    this.variant = variant; this.checks = [0, 0]; this.chkStack = [];
    this.pk = [new Int8Array(8), new Int8Array(8)]; this.pm = new Uint8Array(128); this.sPmCap = new Uint8Array(MAXPLY); // Crazyhouse pockets, promoted-piece marks
    this.sM = new Int32Array(MAXPLY); this.sCap = new Int8Array(MAXPLY);
    this.sCast = new Int8Array(MAXPLY); this.sEp = new Int16Array(MAXPLY);
    this.sHalf = new Int16Array(MAXPLY); this.sLo = new Int32Array(MAXPLY); this.sHi = new Int32Array(MAXPLY);
    this.kLo = new Int32Array(MAXPLY + 1); this.kHi = new Int32Array(MAXPLY + 1);
    this.sans = [];
    this.load(fen);
  }

  // ---------- FEN ----------
  load(fen) {
    const parts = String(fen).trim().split(/\s+/);
    if (parts.length < 4) throw new Error('Invalid FEN: need at least 4 fields');
    let placement = parts[0], pocketStr = '';
    const pbr = /\[([^\]]*)\]/.exec(placement); if (pbr) { pocketStr = pbr[1]; placement = placement.replace(pbr[0], ''); }
    const rows = placement.split('/');
    if (rows.length === 9) pocketStr = rows.pop(); // the other common notation: pockets as a ninth "rank"
    if (rows.length !== 8) throw new Error('Invalid FEN: need 8 ranks');
    const b = new Int8Array(128), pm = new Uint8Array(128), pk = [new Int8Array(8), new Int8Array(8)];
    for (const ch of pocketStr) { const t = TYPE_CHARS.indexOf(ch.toLowerCase()); if (t < 1 || t > 5) { if (ch === '-') continue; throw new Error('Invalid FEN: pocket'); } pk[ch === ch.toLowerCase() ? 1 : 0][t]++; }
    const kings = [-1, -1];
    const counts = [0, 0];
    for (let r = 0; r < 8; r++) {
      let f = 0;
      for (const ch of rows[r]) {
        if (ch >= '1' && ch <= '8') { f += +ch; continue; }
        if (ch === '~') { if (f > 0) pm[(7 - r) * 16 + f - 1] = 1; continue; } // promoted piece (Crazyhouse)
        const lower = ch.toLowerCase();
        const t = TYPE_CHARS.indexOf(lower);
        if (t < 1 || f > 7) throw new Error('Invalid FEN: bad piece placement');
        const color = ch === lower ? 1 : 0;
        const sq = (7 - r) * 16 + f;
        if (t === P && (((sq >> 4) === 0 && !(this.variant === 'horde' && color === 0)) || (sq >> 4) === 7)) throw new Error('Invalid FEN: pawn on back rank');
        if (t === K) { if (kings[color] !== -1 && this.variant !== 'anti') throw new Error('Invalid FEN: two kings'); kings[color] = sq; }
        b[sq] = t | (color << 3); counts[color]++;
        f++;
      }
      if (f !== 8) throw new Error('Invalid FEN: rank does not have 8 files');
    }
    if ((kings[1] < 0 || (kings[0] < 0 && this.variant !== 'horde')) && this.variant !== 'anti') throw new Error('Invalid FEN: both kings required');
    if (parts[1] !== 'w' && parts[1] !== 'b') throw new Error('Invalid FEN: side to move');
    this.b = b; this.kings = kings; this.pm = pm; this.pk = pk;
    this.turn = parts[1] === 'w' ? 0 : 1;
    let c = 0, shredder = false;
    const cs = parts[2];
    const rk = [[-1, -1], [-1, -1]];
    if (cs !== '-') for (const ch of cs) {
      const color = ch === ch.toLowerCase() ? 1 : 0, base = color ? 112 : 0, ksq = kings[color];
      const L = ch.toLowerCase();
      if (!/^[kqa-h]$/.test(L)) throw new Error('Invalid FEN: castling');
      if (ksq < 0 || (ksq >> 4) !== (base >> 4)) continue; // king is off its back rank: no castling
      let side, rsq = -1;
      if (L === 'k' || L === 'q') { // X-FEN: outermost rook on that side of the king
        side = L === 'k' ? 0 : 1;
        const lo = side === 0 ? (ksq & 7) + 1 : 0, hi = side === 0 ? 7 : (ksq & 7) - 1;
        for (let f = side === 0 ? hi : lo; side === 0 ? f >= lo : f <= hi; f += side === 0 ? -1 : 1) if (b[base + f] === (R | (color << 3))) { rsq = base + f; break; }
      } else { // Shredder-FEN: the rook's file letter
        shredder = true;
        const f = L.charCodeAt(0) - 97; side = f > (ksq & 7) ? 0 : 1;
        if (f !== (ksq & 7) && b[base + f] === (R | (color << 3))) rsq = base + f;
      }
      if (rsq < 0) continue;
      if (rk[color][side] >= 0) continue;
      rk[color][side] = rsq; c |= side === 0 ? (color ? 4 : 1) : (color ? 8 : 2);
    }
    this.rk = rk;
    this.c960 = shredder || [0, 1].some((col) => (rk[col][0] >= 0 && (rk[col][0] & 7) !== 7) || (rk[col][1] >= 0 && (rk[col][1] & 7) !== 0) || ((c & (col ? 12 : 3)) && (kings[col] & 7) !== 4));
    const cm = new Int8Array(128).fill(15);
    for (const col of [0, 1]) {
      const both = col ? 12 : 3; if (c & both) cm[kings[col]] &= ~both & 15;
      if (rk[col][0] >= 0) cm[rk[col][0]] &= ~(col ? 4 : 1) & 15;
      if (rk[col][1] >= 0) cm[rk[col][1]] &= ~(col ? 8 : 2) & 15;
    }
    this.cm = cm;
    this.castling = c;
    this.ep = -1;
    if (parts[3] !== '-') {
      const e = sqFromName(parts[3]);
      if (e < 0) throw new Error('Invalid FEN: en passant');
      this.ep = e;
    }
    this.half = parts[4] !== undefined ? Math.max(0, parseInt(parts[4], 10) || 0) : 0;
    this.full = parts[5] !== undefined ? Math.max(1, parseInt(parts[5], 10) || 1) : 1;
    this.startFull = this.full; this.startTurn = this.turn;
    this.ply = 0; this.sans = []; this.checks = [0, 0]; this.chkStack = [];
    // the side that is NOT to move must not be in check
    if (this.variant !== 'anti' && this.isAttacked(kings[this.turn ^ 1], this.turn)) throw new Error('Invalid FEN: opponent king in check');
    this.startFen = null;
    this.computeHash();
    this.startFen = this.fen();
    return true;
  }

  computeHash() {
    let lo = 0, hi = 0;
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) continue;
      const p = this.b[s];
      if (p) { lo ^= zLo[p * 128 + s]; hi ^= zHi[p * 128 + s]; }
    }
    if (this.turn) { lo ^= zSideLo; hi ^= zSideHi; }
    lo ^= zCastLo[this.castling]; hi ^= zCastHi[this.castling];
    this.hLo = lo; this.hHi = hi;
    this.setKey(0);
  }

  epCapturable() {
    if (this.ep < 0) return false;
    const us = this.turn, dir = us === 0 ? -16 : 16; // squares from which our pawns capture onto ep
    const pawn = P | (us << 3);
    for (const d of [dir - 1, dir + 1]) {
      const s = this.ep + d;
      if (!(s & 0x88) && this.b[s] === pawn) return true;
    }
    return false;
  }

  setKey(i) {
    let lo = this.hLo, hi = this.hHi;
    if (this.ep >= 0 && this.epCapturable()) { lo ^= zEpLo[this.ep & 7]; hi ^= zEpHi[this.ep & 7]; }
    this.kLo[i] = lo; this.kHi[i] = hi;
  }

  fen() {
    let s = '';
    for (let r = 7; r >= 0; r--) {
      let empty = 0;
      for (let f = 0; f < 8; f++) {
        const p = this.b[r * 16 + f];
        if (!p) { empty++; continue; }
        if (empty) { s += empty; empty = 0; }
        const ch = TYPE_CHARS[p & 7];
        s += (p >> 3) ? ch : ch.toUpperCase();
      }
      if (empty) s += empty;
      if (r) s += '/';
    }
    if (this.variant === 'zh') { // promoted pieces are marked with ~ and the pockets follow in [ ]
      s = ''; for (let r = 7; r >= 0; r--) { let empty = 0; for (let f = 0; f < 8; f++) { const sq = r * 16 + f, p = this.b[sq]; if (!p) { empty++; continue; } if (empty) { s += empty; empty = 0; } const ch = TYPE_CHARS[p & 7]; s += (p >> 3) ? ch : ch.toUpperCase(); if (this.pm[sq]) s += '~'; } if (empty) s += empty; if (r) s += '/'; }
      s += '['; for (const col of [0, 1]) for (let t = 5; t >= 1; t--) s += (col ? TYPE_CHARS[t] : TYPE_CHARS[t].toUpperCase()).repeat(this.pk[col][t]); s += ']';
    }
    let c = '';
    if (this.c960) {
      if (this.castling & 1) c += FILES[this.rk[0][0] & 7].toUpperCase(); if (this.castling & 2) c += FILES[this.rk[0][1] & 7].toUpperCase();
      if (this.castling & 4) c += FILES[this.rk[1][0] & 7]; if (this.castling & 8) c += FILES[this.rk[1][1] & 7];
    } else {
      if (this.castling & 1) c += 'K'; if (this.castling & 2) c += 'Q';
      if (this.castling & 4) c += 'k'; if (this.castling & 8) c += 'q';
    }
    const ep = this.ep >= 0 && this.epCapturable() ? sqName(this.ep) : '-';
    return `${s} ${this.turn ? 'b' : 'w'} ${c || '-'} ${ep} ${this.half} ${this.full}`;
  }

  // ---------- attacks ----------
  isAttacked(sq, by) {
    if (sq < 0) return false; // Horde: White has no king
    const b = this.b, c = by << 3;
    let s;
    if (by === 0) {
      s = sq - 15; if (!(s & 0x88) && b[s] === 1) return true;
      s = sq - 17; if (!(s & 0x88) && b[s] === 1) return true;
    } else {
      s = sq + 15; if (!(s & 0x88) && b[s] === 9) return true;
      s = sq + 17; if (!(s & 0x88) && b[s] === 9) return true;
    }
    for (let i = 0; i < 8; i++) { s = sq + KNIGHT_OFFS[i]; if (!(s & 0x88) && b[s] === (c | N)) return true; }
    for (let i = 0; i < 8; i++) { s = sq + KING_OFFS[i]; if (!(s & 0x88) && b[s] === (c | K)) return true; }
    for (let i = 0; i < 4; i++) {
      const o = BISHOP_OFFS[i]; s = sq + o;
      while (!(s & 0x88)) { const p = b[s]; if (p) { if (p === (c | B) || p === (c | Q)) return true; break; } s += o; }
    }
    for (let i = 0; i < 4; i++) {
      const o = ROOK_OFFS[i]; s = sq + o;
      while (!(s & 0x88)) { const p = b[s]; if (p) { if (p === (c | R) || p === (c | Q)) return true; break; } s += o; }
    }
    return false;
  }

  inCheck() { return this.variant === 'anti' ? false : this.isAttacked(this.kings[this.turn], this.turn ^ 1); }

  // ---------- generation ----------
  gen(out = [], capsOnly = false) {
    const b = this.b, us = this.turn;
    out.length = 0;
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const from = r * 16 + f, pc = b[from];
        if (!pc || (pc >> 3) !== us) continue;
        const t = pc & 7;
        if (t === P) {
          const dir = us === 0 ? 16 : -16, startR = us === 0 ? 1 : 6, promoR = us === 0 ? 6 : 1;
          const one = from + dir;
          if (!(one & 0x88) && !b[one]) {
            if (r === promoR) { for (let p = Q; p >= N; p--) out.push(mkMove(from, one, p, 0)); }
            else if (!capsOnly) {
              out.push(mkMove(from, one, 0, 0));
              const two = one + dir;
              if (r === startR && !b[two]) out.push(mkMove(from, two, 0, F_DBL));
              else if (r === 0 && us === 0 && this.variant === 'horde' && !b[two]) out.push(mkMove(from, two, 0, 0)); // Horde: first-rank pawns may also advance two (no en passant)
            }
          }
          for (let k = -1; k <= 1; k += 2) {
            const to = from + dir + k;
            if (to & 0x88) continue;
            const tp = b[to];
            if (tp && (tp >> 3) !== us) {
              if (r === promoR) { for (let p = Q; p >= N; p--) out.push(mkMove(from, to, p, F_CAP)); }
              else out.push(mkMove(from, to, 0, F_CAP));
            } else if (!tp && to === this.ep) out.push(mkMove(from, to, 0, F_EP | F_CAP));
          }
        } else if (t === N || t === K) {
          const offs = t === N ? KNIGHT_OFFS : KING_OFFS;
          for (let i = 0; i < 8; i++) {
            const to = from + offs[i];
            if (to & 0x88) continue;
            const tp = b[to];
            if (!tp) { if (!capsOnly) out.push(mkMove(from, to, 0, 0)); }
            else if ((tp >> 3) !== us) out.push(mkMove(from, to, 0, F_CAP));
          }
        } else {
          const offs = t === B ? BISHOP_OFFS : t === R ? ROOK_OFFS : KING_OFFS;
          const n = t === Q ? 8 : 4;
          for (let i = 0; i < n; i++) {
            const o = offs[i]; let to = from + o;
            while (!(to & 0x88)) {
              const tp = b[to];
              if (!tp) { if (!capsOnly) out.push(mkMove(from, to, 0, 0)); }
              else { if ((tp >> 3) !== us) out.push(mkMove(from, to, 0, F_CAP)); break; }
              to += o;
            }
          }
        }
      }
    }
    if (!capsOnly) {
      const base = us === 0 ? 0 : 112, them = us ^ 1, ks = this.kings[us];
      const bits = us === 0 ? 3 : 12;
      if ((this.castling & bits) && (ks & ~7) === base && !this.isAttacked(ks, them)) {
        for (let side = 0; side < 2; side++) {
          if (!(this.castling & (side === 0 ? (us ? 4 : 1) : (us ? 8 : 2)))) continue;
          const rf = this.rk[us][side]; if (rf < 0 || b[rf] !== (R | (us << 3))) continue;
          const kt = base + (side === 0 ? 6 : 2), rt = base + (side === 0 ? 5 : 3);
          const lo = Math.min(ks, kt, rf, rt), hi = Math.max(ks, kt, rf, rt);
          let ok = true;
          for (let q2 = lo; q2 <= hi; q2++) if (q2 !== ks && q2 !== rf && b[q2]) { ok = false; break; }
          if (!ok) continue;
          for (let q2 = Math.min(ks, kt); q2 <= Math.max(ks, kt); q2++) if (this.isAttacked(q2, them)) { ok = false; break; }
          if (ok) out.push(mkMove(ks, kt, 0, side === 0 ? F_KS : F_QS));
        }
      }
    }
    return out;
  }

  // ---------- make / unmake ----------
  make(m) {
    if ((m >> 17) & F_DROP) return this.dropMake(m);
    const b = this.b, us = this.turn, i = this.ply;
    const from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, fl = m >> 17;
    const pc = b[from];
    const cs = fl & (F_KS | F_QS);
    let cap = cs ? 0 : b[to];
    this.sM[i] = m; this.sCast[i] = this.castling; this.sEp[i] = this.ep; this.sHalf[i] = this.half;
    this.sLo[i] = this.hLo; this.sHi[i] = this.hHi;
    let lo = this.hLo, hi = this.hHi;
    lo ^= zCastLo[this.castling]; hi ^= zCastHi[this.castling];
    const np = promo ? (promo | (us << 3)) : pc;
    lo ^= zLo[pc * 128 + from] ^ zLo[np * 128 + to];
    hi ^= zHi[pc * 128 + from] ^ zHi[np * 128 + to];
    if (cs) {
      const rp = R | (us << 3), rf = this.rk[us][fl & F_KS ? 0 : 1], rt = fl & F_KS ? to - 1 : to + 1;
      b[from] = 0; b[rf] = 0; b[to] = pc; b[rt] = rp; this.kings[us] = to;
      lo ^= zLo[rp * 128 + rf] ^ zLo[rp * 128 + rt]; hi ^= zHi[rp * 128 + rf] ^ zHi[rp * 128 + rt];
    } else if (fl & F_EP) {
      const cs = us === 0 ? to - 16 : to + 16;
      cap = b[cs]; b[cs] = 0;
      lo ^= zLo[cap * 128 + cs]; hi ^= zHi[cap * 128 + cs];
    } else if (cap) {
      lo ^= zLo[cap * 128 + to]; hi ^= zHi[cap * 128 + to];
    }
    this.sCap[i] = cap;
    if (!cs) {
      b[to] = np; b[from] = 0;
      if ((pc & 7) === K) this.kings[us] = to;
    }
    this.castling &= this.cm[from] & this.cm[to];
    lo ^= zCastLo[this.castling]; hi ^= zCastHi[this.castling];
    this.ep = (fl & F_DBL) ? (us === 0 ? from + 16 : from - 16) : -1;
    this.half = ((pc & 7) === P || cap) ? 0 : this.half + 1;
    this.turn = us ^ 1;
    lo ^= zSideLo; hi ^= zSideHi;
    if (us === 1) this.full++;
    this.hLo = lo; this.hHi = hi;
    this.ply = i + 1;
    if (this.variant === 'zh') this.zhMake(from, to, promo, fl, us, cap, i);
    this.setKey(i + 1);
  }

  /** Crazyhouse bookkeeping after an ordinary move: captured pieces go to the capturer's pocket (promoted ones as pawns). */
  zhMake(from, to, promo, fl, us, cap, i) {
    const pm = this.pm;
    if (cap) { this.sPmCap[i] = (fl & F_EP) ? 0 : pm[to]; this.pkAdd(us, (fl & F_EP) || pm[to] ? P : cap & 7, 1); } else this.sPmCap[i] = 0;
    const mv = pm[from]; pm[from] = 0; pm[to] = promo ? 1 : mv;
  }

  pkAdd(c, t, d) {
    const a = this.pk[c], o = a[t], n = o + d, base = ((c << 3) | t) * 24;
    if (o > 0) { this.hLo ^= zPLo[base + Math.min(o, 23)]; this.hHi ^= zPHi[base + Math.min(o, 23)]; }
    if (n > 0) { this.hLo ^= zPLo[base + Math.min(n, 23)]; this.hHi ^= zPHi[base + Math.min(n, 23)]; }
    a[t] = n;
  }

  dropMake(m) {
    const us = this.turn, i = this.ply, to = (m >> 7) & 127, t = (m >> 14) & 7, pc = t | (us << 3);
    this.sM[i] = m; this.sCast[i] = this.castling; this.sEp[i] = this.ep; this.sHalf[i] = this.half; this.sLo[i] = this.hLo; this.sHi[i] = this.hHi; this.sCap[i] = 0; this.sPmCap[i] = 0;
    this.b[to] = pc; this.pm[to] = 0;
    this.hLo ^= zLo[pc * 128 + to] ^ zSideLo; this.hHi ^= zHi[pc * 128 + to] ^ zSideHi;
    this.pkAdd(us, t, -1);
    this.ep = -1; this.half = 0; this.turn = us ^ 1; if (us === 1) this.full++;
    this.ply = i + 1; this.setKey(i + 1);
  }

  unmake() {
    const i = --this.ply, b = this.b;
    const m = this.sM[i], us = this.turn ^ 1;
    this.turn = us;
    if (m === 0) { // null move
      this.ep = this.sEp[i]; this.half = this.sHalf[i]; this.hLo = this.sLo[i]; this.hHi = this.sHi[i];
      if (us === 1) this.full--;
      return;
    }
    const from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, fl = m >> 17;
    if (fl & F_DROP) { b[to] = 0; this.pk[us][promo]++; this.castling = this.sCast[i]; this.ep = this.sEp[i]; this.half = this.sHalf[i]; this.hLo = this.sLo[i]; this.hHi = this.sHi[i]; if (us === 1) this.full--; return; }
    const cap = this.sCap[i];
    if (this.variant === 'zh') { // undo the pocket / promoted-mark bookkeeping first (it reads the board as the move left it)
      const pm = this.pm, was = promo ? 0 : pm[to];
      if (cap) this.pk[us][(fl & F_EP) || this.sPmCap[i] ? P : cap & 7]--;
      pm[from] = was; pm[to] = this.sPmCap[i];
    }
    let pc = b[to];
    if (fl & (F_KS | F_QS)) {
      const rt = fl & F_KS ? to - 1 : to + 1, rf = this.rk[us][fl & F_KS ? 0 : 1];
      b[to] = 0; b[rt] = 0; b[from] = K | (us << 3); b[rf] = R | (us << 3); this.kings[us] = from;
    } else {
      if (promo) pc = P | (us << 3);
      b[from] = pc;
      if (fl & F_EP) { b[to] = 0; b[us === 0 ? to - 16 : to + 16] = cap; }
      else b[to] = cap;
      if ((pc & 7) === K) this.kings[us] = from;
    }
    this.castling = this.sCast[i]; this.ep = this.sEp[i]; this.half = this.sHalf[i];
    this.hLo = this.sLo[i]; this.hHi = this.sHi[i];
    if (us === 1) this.full--;
  }

  makeNull() {
    const i = this.ply;
    this.sM[i] = 0; this.sEp[i] = this.ep; this.sHalf[i] = this.half; this.sLo[i] = this.hLo; this.sHi[i] = this.hHi;
    this.ep = -1; this.half++;
    this.turn ^= 1; this.hLo ^= zSideLo; this.hHi ^= zSideHi;
    if (this.turn === 0) this.full++;
    this.ply = i + 1;
    this.setKey(i + 1);
  }

  /** make + legality check; returns false (and leaves position untouched) if the move leaves own king in check */
  makeLegal(m) {
    const us = this.turn;
    this.make(m);
    if (this.isAttacked(this.kings[us], us ^ 1) || (this.variant === 'race' && this.isAttacked(this.kings[us ^ 1], us))) { this.unmake(); return false; } // Racing Kings: nobody may give check either
    return true;
  }

  /** Antichess: no check, no castling, captures are compulsory, pawns may promote to a king. */
  antiMoves() {
    let all = this.gen([]).filter((m) => !((m >> 17) & (F_KS | F_QS)));
    for (const m of all.slice()) if (((m >> 14) & 7) === Q) all.push((m & ~(7 << 14)) | (K << 14));
    const caps = all.filter((m) => (m >> 17) & (F_CAP | F_EP));
    return caps.length ? caps : all;
  }

  /** Pseudo-legal moves; in Crazyhouse this includes drops from the side to move's pocket. */
  pseudo() {
    const out = this.gen([]);
    if (this.variant === 'zh') {
      const pk = this.pk[this.turn];
      for (let t = 1; t <= 5; t++) if (pk[t] > 0) for (let sq = 0; sq < 128; sq++) { if ((sq & 0x88) || this.b[sq]) continue; if (t === P && ((sq >> 4) === 0 || (sq >> 4) === 7)) continue; out.push(mkMove(sq, sq, t, F_DROP)); }
    }
    return out;
  }

  /** Crazyhouse: the pieces each side can drop, e.g. {w:{p:1,n:0,b:0,r:0,q:0}, b:{...}} */
  pockets() { const o = { w: {}, b: {} }; for (let t = 1; t <= 5; t++) { o.w[TYPE_CHARS[t]] = this.pk[0][t]; o.b[TYPE_CHARS[t]] = this.pk[1][t]; } return o; }

  /** Squares where the side to move could drop a piece of this type ('p','n','b','r','q'). */
  dropTargets(type) {
    const t = TYPE_CHARS.indexOf(String(type).toLowerCase()); if (t < 1 || t > 5) return [];
    return this.legalMoves().filter((m) => (m >> 17) & F_DROP && ((m >> 14) & 7) === t).map((m) => sqName((m >> 7) & 127));
  }

  legalMoves() {
    if (this.variant === 'anti') return this.antiMoves();
    const pseudo = this.pseudo(), res = [];
    for (let i = 0; i < pseudo.length; i++) {
      if (this.makeLegal(pseudo[i])) { this.unmake(); res.push(pseudo[i]); }
    }
    return res;
  }

  hasLegalMove() {
    if (this.variant === 'anti') return this.antiMoves().length > 0;
    const pseudo = this.pseudo();
    for (let i = 0; i < pseudo.length; i++) {
      if (this.makeLegal(pseudo[i])) { this.unmake(); return true; }
    }
    return false;
  }

  perft(depth) {
    if (depth === 0) return 1;
    const ms = this.gen([]);
    let n = 0;
    for (let i = 0; i < ms.length; i++) {
      if (!this.makeLegal(ms[i])) continue;
      n += depth === 1 ? 1 : this.perft(depth - 1);
      this.unmake();
    }
    return n;
  }

  // ---------- SAN ----------
  sanOf(m, legal = null) {
    const from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, fl = m >> 17;
    const pc = this.b[from], t = pc & 7;
    let s;
    if (fl & F_DROP) s = PIECE_LETTERS[promo] + '@' + sqName(to);
    else if (fl & F_KS) s = 'O-O';
    else if (fl & F_QS) s = 'O-O-O';
    else if (t === P) {
      s = (fl & F_CAP) ? FILES[from & 7] + 'x' : '';
      s += sqName(to);
      if (promo) s += '=' + PIECE_LETTERS[promo];
    } else {
      s = PIECE_LETTERS[t];
      const others = (legal || this.legalMoves()).filter((o) => o !== m && ((this.b[o & 127] & 7) === t) && (((o >> 7) & 127) === to) && ((o & 127) !== from));
      if (others.length) {
        const sameFile = others.some((o) => (o & 7) === (from & 7));
        const sameRank = others.some((o) => ((o & 127) >> 4) === (from >> 4));
        if (!sameFile) s += FILES[from & 7];
        else if (!sameRank) s += (from >> 4) + 1;
        else s += FILES[from & 7] + ((from >> 4) + 1);
      }
      if (fl & F_CAP) s += 'x';
      s += sqName(to);
    }
    this.make(m);
    if (this.inCheck()) s += this.hasLegalMove() ? '+' : '#';
    this.unmake();
    return s;
  }

  parseSan(str) {
    if (typeof str !== 'string') return 0;
    let s = str.trim().replace(/[+#!?]+$/g, '').replace(/0/g, 'O').replace(/e\.p\.$/, '').trim();
    if (!s) return 0;
    const legal = this.legalMoves();
    if (/^O-O(-O)?$/.test(s)) {
      const flag = s === 'O-O' ? F_KS : F_QS;
      return legal.find((m) => (m >> 17) & flag) || 0;
    }
    const dm = /^([PNBRQ])@([a-h][1-8])$/.exec(s);
    if (dm) return legal.find((m) => (m >> 17) & F_DROP && ((m >> 14) & 7) === PIECE_LETTERS.indexOf(dm[1]) && ((m >> 7) & 127) === sqFromName(dm[2])) || 0;
    const mt = /^([NBRQK])?([a-h])?([1-8])?(x|-)?([a-h][1-8])(?:=?([NBRQK]))?$/.exec(s);
    if (!mt) return 0;
    const type = mt[1] ? PIECE_LETTERS.indexOf(mt[1]) : P;
    const to = sqFromName(mt[5]);
    const promo = mt[6] ? PIECE_LETTERS.indexOf(mt[6]) : 0;
    const cands = legal.filter((m) => {
      if (((m >> 7) & 127) !== to) return false;
      const from = m & 127;
      if ((this.b[from] & 7) !== type) return false;
      if (((m >> 14) & 7) !== promo) return false;
      if (mt[2] && FILES[from & 7] !== mt[2]) return false;
      if (mt[3] && String((from >> 4) + 1) !== mt[3]) return false;
      return true;
    });
    return cands.length === 1 ? cands[0] : 0;
  }

  parseUci(u) {
    if (typeof u !== 'string' || u.length < 4) return 0;
    const dm = /^([PNBRQpnbrq])@([a-h][1-8])$/.exec(u);
    if (dm) return this.parseSan(dm[1].toUpperCase() + '@' + dm[2]);
    const from = sqFromName(u.slice(0, 2)), to = sqFromName(u.slice(2, 4));
    if (from < 0 || to < 0) return 0;
    const promo = u[4] ? 'nbrqk'.indexOf(u[4].toLowerCase()) + 2 : 0;
    if (u[4] && promo < 2) return 0;
    return this.findMove(from, to, promo);
  }

  /** Finds the legal move from->to. Castling also matches king-takes-own-rook (the Chess960 way to write it). */
  findMove(from, to, promo = 0) {
    const legal = this.legalMoves();
    const plain = legal.find((m) => (m & 127) === from && ((m >> 7) & 127) === to && ((m >> 14) & 7) === promo && !(m >> 17 & (F_KS | F_QS | F_DROP)));
    if (plain) return plain;
    const us = this.turn;
    return legal.find((m) => {
      const fl = m >> 17; if (!(fl & (F_KS | F_QS)) || (m & 127) !== from) return false;
      return ((m >> 7) & 127) === to || this.rk[us][fl & F_KS ? 0 : 1] === to;
    }) || 0;
  }

  uciOf(m) {
    const p = (m >> 14) & 7, fl = m >> 17;
    if (fl & F_DROP) return PIECE_LETTERS[p] + '@' + sqName((m >> 7) & 127);
    if (this.c960 && (fl & (F_KS | F_QS))) return sqName(m & 127) + sqName(this.rk[(m & 127) < 16 ? 0 : 1][fl & F_KS ? 0 : 1]);
    return sqName(m & 127) + sqName((m >> 7) & 127) + (p ? TYPE_CHARS[p] : '');
  }

  describe(m, san) {
    const from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, fl = m >> 17;
    if (fl & F_DROP) return { color: this.turn ? 'b' : 'w', from: sqName(to), to: sqName(to), piece: TYPE_CHARS[promo], san, flags: 'd', drop: true, lan: this.uciOf(m) };
    const pc = this.b[from];
    const captured = (fl & F_EP) ? P : (fl & (F_KS | F_QS)) ? 0 : (this.b[to] & 7) || 0;
    const flags = (fl & F_CAP ? 'c' : '') + (fl & F_EP ? 'e' : '') + (fl & F_KS ? 'k' : '') + (fl & F_QS ? 'q' : '') +
      (fl & F_DBL ? 'b' : '') + (promo ? 'p' : '');
    const o = { color: (pc >> 3) ? 'b' : 'w', from: sqName(from), to: sqName(to), piece: TYPE_CHARS[pc & 7], san, flags };
    if (captured) o.captured = TYPE_CHARS[captured];
    if (promo) o.promotion = TYPE_CHARS[promo];
    o.lan = this.uciOf(m);
    return o;
  }

  // ---------- friendly API ----------
  turnColor() { return this.turn ? 'b' : 'w'; }

  moves({ verbose = false, square = null } = {}) {
    const legal = this.legalMoves();
    let list = legal;
    if (square) { const sq = sqFromName(square); list = legal.filter((m) => (m & 127) === sq && !((m >> 17) & F_DROP)); }
    return list.map((m) => { const san = this.sanOf(m, legal); return verbose ? this.describe(m, san) : san; });
  }

  /** Squares a piece on `square` can move to (Chess960 castling also lists the rook's square: king takes own rook). */
  targets(square) {
    const sq = sqFromName(square), out = new Set();
    for (const m of this.legalMoves()) {
      if ((m & 127) !== sq || ((m >> 17) & F_DROP)) continue;
      const fl = m >> 17, to = (m >> 7) & 127;
      if (to !== sq) out.add(sqName(to));
      if (this.c960 && (fl & (F_KS | F_QS))) out.add(sqName(this.rk[this.turn][fl & F_KS ? 0 : 1]));
    }
    return [...out];
  }

  /** Accepts SAN string, UCI string, or {from,to,promotion}. Returns move descriptor or null. */
  move(arg) {
    let m = 0;
    if (typeof arg === 'string') {
      m = this.parseSan(arg);
      if (!m && /^[a-h][1-8][a-h][1-8][nbrqkNBRQK]?$/.test(arg)) m = this.parseUci(arg.toLowerCase());
      if (!m && /^[PNBRQpnbrq]@[a-h][1-8]$/.test(arg)) m = this.parseUci(arg);
    } else if (arg && arg.from && arg.to) {
      const promo = arg.promotion ? 'nbrqk'.indexOf(String(arg.promotion).toLowerCase()) + 2 : 0;
      const from = sqFromName(arg.from), to = sqFromName(arg.to);
      m = this.findMove(from, to, promo);
    }
    if (!m) return null;
    const legal = this.legalMoves();
    const san = this.sanOf(m, legal);
    const desc = this.describe(m, san);
    this.make(m);
    this.sans[this.ply - 1] = san;
    if (this.variant === '3check') { this.chkStack[this.ply - 1] = [this.checks[0], this.checks[1]]; if (this.inCheck()) this.checks[this.turn ^ 1]++; }
    return desc;
  }

  undo() {
    if (this.ply === 0) return null;
    const san = this.sans[this.ply - 1];
    if (this.variant === '3check' && this.chkStack[this.ply - 1]) this.checks = this.chkStack[this.ply - 1];
    this.unmake();
    this.sans.length = this.ply;
    return san;
  }

  history() { return this.sans.slice(0, this.ply); }
  historyUci() { const r = []; const g = new Chess(this.startFen, this.variant); for (let i = 0; i < this.ply; i++) { r.push(g.uciOf(this.sM[i])); g.make(this.sM[i]); } return r; }

  get(square) {
    const p = this.b[sqFromName(square)];
    return p ? { type: TYPE_CHARS[p & 7], color: (p >> 3) ? 'b' : 'w' } : null;
  }

  board() {
    const rows = [];
    for (let r = 7; r >= 0; r--) {
      const row = [];
      for (let f = 0; f < 8; f++) {
        const p = this.b[r * 16 + f];
        row.push(p ? { type: TYPE_CHARS[p & 7], color: (p >> 3) ? 'b' : 'w', square: FILES[f] + (r + 1) } : null);
      }
      rows.push(row);
    }
    return rows;
  }

  // ---------- game state ----------
  isCheck() { return this.inCheck(); }
  isCheckmate() { return this.inCheck() && !this.hasLegalMove(); }
  isStalemate() { return !this.inCheck() && !this.hasLegalMove(); }

  isInsufficientMaterial() {
    const minors = [];
    let bishopsW = 0, bishopsB = 0, others = 0;
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) continue;
      const p = this.b[s]; if (!p) continue;
      const t = p & 7;
      if (t === K) continue;
      if (t === P || t === R || t === Q) return false;
      minors.push(t);
      if (t === B) { ((s + (s >> 4)) & 1) ? bishopsB++ : bishopsW++; } else others++;
    }
    if (minors.length <= 1) return true;
    if (others === 0 && (bishopsW === 0 || bishopsB === 0)) return true; // all bishops on one colour
    return false;
  }

  repetitionCount() {
    let n = 1;
    const i = this.ply, lo = this.kLo[i], hi = this.kHi[i];
    const limit = Math.max(0, i - this.half);
    for (let j = i - 2; j >= limit; j -= 2) if (this.kLo[j] === lo && this.kHi[j] === hi) n++;
    return n;
  }

  isThreefold() { return this.repetitionCount() >= 3; }
  isFivefold() { return this.repetitionCount() >= 5; }
  isFiftyMoves() { return this.half >= 100; }

  /** Automatic game end per FIDE (checkmate, stalemate, dead position, fivefold, 75-move) */
  /** King of the Hill / Three-check results, or null. Only meaningful when `variant` is set. */
  variantResult() {
    if (this.variant === 'koth') {
      for (const c of [this.turn ^ 1, this.turn]) if (HILL.has(this.kings[c])) return { over: true, result: c ? '0-1' : '1-0', reason: 'hill' };
    } else if (this.variant === 'race') { // first king to the eighth rank wins; if White gets there first, Black gets one reply to draw
      const w = (this.kings[0] >> 4) === 7, b = (this.kings[1] >> 4) === 7;
      if (w && b) return { over: true, result: '1/2-1/2', reason: 'goal' };
      if (b) return { over: true, result: '0-1', reason: 'goal' };
      if (w && this.turn === 0) return { over: true, result: '1-0', reason: 'goal' };
    } else if (this.variant === 'horde') { // Black wins by capturing every White piece
      let any = false; for (let sq = 0; sq < 128 && !any; sq += (sq & 7) === 7 ? 9 : 1) { const p = this.b[sq]; if (p && !(p >> 3)) any = true; }
      if (!any) return { over: true, result: '0-1', reason: 'horde' };
    } else if (this.variant === 'anti') {
      if (!this.antiMoves().length) return { over: true, result: this.turn ? '0-1' : '1-0', reason: 'antiwin' };
    } else if (this.variant === '3check') {
      if (this.checks[0] >= 3) return { over: true, result: '1-0', reason: 'threecheck' };
      if (this.checks[1] >= 3) return { over: true, result: '0-1', reason: 'threecheck' };
    }
    return null;
  }

  status() {
    const vr = this.variantResult(); if (vr) return vr;
    if (!this.hasLegalMove()) {
      if (this.inCheck()) return { over: true, result: this.turn ? '1-0' : '0-1', reason: 'checkmate' };
      return { over: true, result: '1/2-1/2', reason: 'stalemate' };
    }
    if (!this.variant && this.isInsufficientMaterial()) return { over: true, result: '1/2-1/2', reason: 'insufficient' };
    if (this.isFivefold()) return { over: true, result: '1/2-1/2', reason: 'fivefold' };
    if (this.half >= 150) return { over: true, result: '1/2-1/2', reason: 'seventyfive' };
    return { over: false, result: '*', reason: null };
  }

  /** Draws a player may claim: threefold repetition, fifty-move rule */
  claimableDraw() {
    if (this.isThreefold()) return 'threefold';
    if (this.isFiftyMoves()) return 'fifty';
    return null;
  }

  isGameOver() { return this.status().over; }
  isDraw() { const s = this.status(); return s.over && s.result === '1/2-1/2'; }

  /** FEN after replaying a list of SAN moves from a start FEN; throws on illegal move */
  static replay(sans, fen = START_FEN, variant = null) {
    const g = new Chess(fen, variant);
    for (const s of sans) if (!g.move(s)) throw new Error('Illegal move: ' + s);
    return g;
  }
}

export const PIECE_VALUES = [0, 100, 320, 330, 500, 900, 0];
