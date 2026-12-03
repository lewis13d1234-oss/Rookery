// 2v2 team chess: four players, one board. Each side is a team of two whose members take turns making the moves
// (White 1, Black 1, White 2, Black 2, White 1, ...). The team shares one clock. Games are never rated.
// Tables live in memory while they are open or being played and are saved to team_games when they finish.
import crypto from 'node:crypto';
import { Chess, START_FEN } from '../shared/chess.js';
import { q } from './db.js';
import { send, sendUser, isOnline } from './hub.js';
import { chatAllowed, cleanChat, vText } from './security.js';
import { validTc, activeGameOf } from './games.js';

const rid = (n = 5) => crypto.randomBytes(n).toString('base64url');
const tables = new Map(); const lobby = new Set();
const WAIT_MS = 20 * 60_000, KEEP_MS = 30 * 60_000, FIRST_MOVE_MS = 90_000;
let off = false; export const setOff = (v) => { off = !!v; };
export const stats = () => ({ open: [...tables.values()].filter((t) => t.status === 'waiting').length, live: [...tables.values()].filter((t) => t.status === 'active').length });

const seatList = (t) => [...t.seats.w, ...t.seats.b].filter(Boolean);
const seatOf = (t, uid) => { for (const c of ['w', 'b']) for (let i = 0; i < 2; i++) if (t.seats[c][i]?.id === uid) return { side: c, idx: i }; return null; };
export const tableOf = (uid) => [...tables.values()].find((t) => t.status !== 'finished' && seatOf(t, uid)) || null;
const moverOf = (t) => (t.status === 'active' ? t.seats[t.chess.turn ? 'b' : 'w'][Math.floor(t.chess.ply / 2) % 2] : null);
const liveClocks = (t, now = Date.now()) => { const c = [...t.clocks]; if (t.status === 'active' && t.chess.ply >= 2) c[t.chess.turn] = Math.max(0, c[t.chess.turn] - (now - t.lastTick)); return c; };

export function view(t, uid = null) {
  const now = Date.now(), me = uid ? seatOf(t, uid) : null, mv = moverOf(t);
  const pl = (s) => (s ? { id: s.id, name: s.name } : null);
  return { id: t.id, status: t.status, tc: t.tc, seats: { w: t.seats.w.map(pl), b: t.seats.b.map(pl) }, fen: t.chess.fen(), moves: t.chess.history(), uci: t.chess.historyUci(),
    clocks: liveClocks(t, now), turn: t.chess.turn ? 'b' : 'w', serverNow: now, result: t.result, reason: t.reason, drawOffer: t.drawOffer, check: t.chess.inCheck(),
    mover: mv ? pl(mv) : null, myColor: me?.side || null, mySeat: me ? me.idx : null, chat: t.chat.slice(-60), watchers: t.watchers.size, firstMoveDeadline: t.status === 'active' && t.chess.ply < 2 ? t.lastTick + FIRST_MOVE_MS : null };
}
const lobbyView = (uid) => ({ t: 'team_tables', tables: [...tables.values()].filter((t) => t.status !== 'finished').slice(-40).map((t) => ({ id: t.id, status: t.status, tc: t.tc, seats: { w: t.seats.w.map((s) => s?.name || null), b: t.seats.b.map((s) => s?.name || null) }, ply: t.chess.ply, mine: !!(uid && seatOf(t, uid)) })), mine: uid ? tableOf(uid)?.id || null : null });
const pushLobby = () => { for (const ws of lobby) send(ws, lobbyView(ws.user?.id)); };
const watchersOnly = (t) => { const seated = new Set(seatList(t).map((s) => s.id)); return [...t.watchers].filter((ws) => !(ws.user && seated.has(ws.user.id))); }; // a seated player who is also watching must not get every message twice
const toAll = (t, msg) => { for (const s of seatList(t)) sendUser(s.id, msg); for (const ws of watchersOnly(t)) send(ws, msg); };
const pushView = (t) => { for (const s of seatList(t)) sendUser(s.id, { t: 'team', game: view(t, s.id) }); for (const ws of watchersOnly(t)) send(ws, { t: 'team', game: view(t, ws.user?.id) }); };
const forget = (t) => { clearTimeout(t.timer); clearTimeout(t.expire); setTimeout(() => tables.delete(t.id), KEEP_MS).unref?.(); };

function armClock(t) {
  clearTimeout(t.timer); if (t.status !== 'active') return;
  const c = t.chess.turn, left = t.chess.ply < 2 ? FIRST_MOVE_MS : liveClocks(t)[c];
  t.timer = setTimeout(() => timeout(t), Math.max(50, left + 30));
}
function timeout(t) {
  if (t.status !== 'active') return; const c = t.chess.turn;
  if (liveClocks(t)[c] > 100 && t.chess.ply >= 2) return armClock(t);
  if (t.chess.ply < 2) return finish(t, '*', 'aborted');
  t.clocks[c] = 0; finish(t, c ? '1-0' : '0-1', 'timeout');
}
export function finish(t, result, reason) {
  if (t.status === 'finished') return; t.status = 'finished'; t.result = result; t.reason = reason; t.drawOffer = null; clearTimeout(t.timer);
  const s = (c, i) => t.seats[c][i];
  try { q.run('INSERT OR REPLACE INTO team_games (id,w1_id,w1_name,w2_id,w2_name,b1_id,b1_name,b2_id,b2_name,tc_initial,tc_inc,moves,result,reason,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    t.id, s('w', 0)?.id, s('w', 0)?.name, s('w', 1)?.id, s('w', 1)?.name, s('b', 0)?.id, s('b', 0)?.name, s('b', 1)?.id, s('b', 1)?.name, t.tc.initial, t.tc.inc, JSON.stringify(t.chess.history()), result, reason, t.createdAt); } catch (e) { console.error('[team] save failed', e.message); }
  pushView(t); toAll(t, { t: 'team_over', id: t.id, result, reason }); pushLobby(); forget(t);
}
function start(t) {
  t.status = 'active'; t.lastTick = Date.now(); clearTimeout(t.expire); armClock(t); pushView(t); toAll(t, { t: 'team_start', id: t.id }); pushLobby();
}
function leave(t, uid) {
  const s = seatOf(t, uid); if (!s || t.status !== 'waiting') return false; t.seats[s.side][s.idx] = null;
  if (!seatList(t).length) { clearTimeout(t.expire); tables.delete(t.id); } else pushView(t); pushLobby(); return true;
}

export function onClose(ws) {
  lobby.delete(ws); for (const t of tables.values()) t.watchers.delete(ws);
  const uid = ws.user?.id; if (!uid) return;
  setTimeout(() => { const t = tableOf(uid); if (t && t.status === 'waiting' && !isOnline(uid)) leave(t, uid); }, 15_000).unref?.();
}

export function handle(ws, m) {
  const uid = ws.user?.id;
  const needUser = () => { if (!uid) throw new Error('Log in to play 2v2'); if (ws.user.status === 'banned' || ws.user.status === 'suspended') throw new Error('Your account is restricted'); };
  const get = () => { const t = tables.get(String(m.id)); if (!t) throw new Error('That 2v2 game no longer exists'); return t; };
  const mine = (t) => { needUser(); const s = seatOf(t, uid); if (!s) throw new Error('You are not playing in this game'); return s; };
  switch (m.t) {
    case 'team_lobby': lobby.add(ws); return send(ws, lobbyView(uid));
    case 'team_lobby_leave': lobby.delete(ws); return;
    case 'team_create': {
      needUser(); if (off) throw new Error('2v2 is switched off right now'); const tc = validTc(m.initial, m.inc); if (!tc) throw new Error('Invalid time control');
      if (tableOf(uid)) throw new Error('You are already at a 2v2 table'); if (activeGameOf(uid)) throw new Error('Finish your current game first');
      const side = m.side === 'b' ? 'b' : 'w';
      const t = { id: rid(4), tc, seats: { w: [null, null], b: [null, null] }, status: 'waiting', chess: new Chess(START_FEN), clocks: [tc.initial * 1000, tc.initial * 1000], lastTick: 0, result: null, reason: null, drawOffer: null, chat: [], watchers: new Set(), timer: null, createdAt: Date.now() };
      t.seats[side][0] = { id: uid, name: ws.user.username }; tables.set(t.id, t);
      t.expire = setTimeout(() => { if (t.status === 'waiting') { toAll(t, { t: 'team_closed', id: t.id }); tables.delete(t.id); pushLobby(); } }, WAIT_MS);
      send(ws, { t: 'team_created', id: t.id }); return pushLobby();
    }
    case 'team_join': {
      needUser(); if (off) throw new Error('2v2 is switched off right now'); const t = get(); if (t.status !== 'waiting') throw new Error('That game has already started');
      if (seatOf(t, uid)) return send(ws, { t: 'team', game: view(t, uid) });
      if (tableOf(uid)) throw new Error('You are already at another 2v2 table'); if (activeGameOf(uid)) throw new Error('Finish your current game first');
      const order = m.side === 'w' ? ['w'] : m.side === 'b' ? ['b'] : ['w', 'b']; let placed = false;
      for (const c of order) { const i = t.seats[c].findIndex((s) => !s); if (i >= 0) { t.seats[c][i] = { id: uid, name: ws.user.username }; placed = true; break; } }
      if (!placed) throw new Error(m.side ? 'That team is full' : 'This table is full');
      send(ws, { t: 'team_joined', id: t.id });
      if (seatList(t).length === 4) return start(t); pushView(t); return pushLobby();
    }
    case 'team_leave': { needUser(); const t = get(); if (t.status !== 'waiting') throw new Error('The game has started. You can resign instead.'); leave(t, uid); return send(ws, { t: 'team_left', id: t.id }); }
    case 'team_get': { const t = get(); return send(ws, { t: 'team', game: view(t, uid) }); }
    case 'team_watch': { const t = get(); t.watchers.add(ws); return send(ws, { t: 'team', game: view(t, uid) }); }
    case 'team_unwatch': { const t = tables.get(String(m.id)); if (t) t.watchers.delete(ws); return; }
    case 'team_move': {
      const t = get(); mine(t); if (t.status !== 'active') throw new Error('The game is not active');
      if (moverOf(t)?.id !== uid) throw new Error(t.seats[t.chess.turn ? 'b' : 'w'].some((s) => s?.id === uid) ? 'It is your teammate’s move' : 'Not your turn');
      if (typeof m.uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m.uci)) throw new Error('Bad move format');
      const now = Date.now(), c = t.chess.turn;
      if (t.chess.ply >= 2) { const left = t.clocks[c] - (now - t.lastTick); if (left <= 0) { t.clocks[c] = 0; return timeout(t); } t.clocks[c] = left + t.tc.inc * 1000; }
      const mv = t.chess.move(m.uci); if (!mv) throw new Error('Illegal move');
      t.lastTick = now; t.drawOffer = null;
      toAll(t, { t: 'team_move', id: t.id, san: mv.san, uci: m.uci, fen: t.chess.fen(), ply: t.chess.ply, clocks: liveClocks(t, now), turn: t.chess.turn ? 'b' : 'w', check: t.chess.inCheck(), serverNow: now, mover: moverOf(t) ? { id: moverOf(t).id, name: moverOf(t).name } : null, drawOffer: null });
      const st = t.chess.status(); if (st.over) return finish(t, st.result, st.reason);
      return armClock(t);
    }
    case 'team_resign': { const t = get(); const s = mine(t); if (t.status !== 'active') throw new Error('The game is not active'); return finish(t, s.side === 'w' ? '0-1' : '1-0', 'resignation'); }
    case 'team_draw': {
      const t = get(); const s = mine(t); if (t.status !== 'active') throw new Error('The game is not active');
      if (t.drawOffer && t.drawOffer !== s.side) return finish(t, '1/2-1/2', 'agreement'); if (t.drawOffer === s.side) return;
      t.drawOffer = s.side; toAll(t, { t: 'team_draw', id: t.id, by: s.side }); return;
    }
    case 'team_draw_decline': { const t = get(); const s = mine(t); if (t.drawOffer && t.drawOffer !== s.side) { t.drawOffer = null; toAll(t, { t: 'team_draw', id: t.id, by: null }); } return; }
    case 'team_chat': {
      const t = get(); mine(t); const text = cleanChat(vText(m.text, { min: 1, max: 200, field: 'Message' })); const ok = chatAllowed(uid, text); if (!ok.ok) throw new Error(ok.reason);
      const msg = { from: ws.user.username, text, ts: Date.now() }; t.chat.push(msg); if (t.chat.length > 200) t.chat.shift(); return toAll(t, { t: 'team_chat', id: t.id, ...msg });
    }
    default: throw new Error('Unknown message');
  }
}
