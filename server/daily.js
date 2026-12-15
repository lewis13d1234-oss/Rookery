// Daily games: unrated slow games (1 to 14 days per move). Moves are stored as a list of UCI strings; the server re-plays them with the shared rules to check every move.
import { q } from './db.js';
import { HttpError, bad } from './security.js';
import { Chess } from '../shared/chess.js';
import * as hub from './hub.js';

export const DAYS = [1, 2, 3, 5, 7, 14]; const DAY = 864e5, MAX_ACTIVE = 20, MAX_OPEN = 5, MAX_PLIES = 600;
const now = () => Date.now();
const movesOf = (g) => (g.moves ? g.moves.split(' ') : []);
const userName = (id) => q.get('SELECT username FROM users WHERE id=?', id)?.username;
const pubGame = (g, uid) => {
  const col = g.white_id === uid ? 'w' : g.black_id === uid ? 'b' : null, mv = movesOf(g), turn = mv.length % 2 ? 'b' : 'w';
  return { id: g.id, status: g.status, days: g.days, white: g.white_name, black: g.black_name, you: col, turn, yourTurn: g.status === 'active' && col === turn, plies: mv.length, deadline: g.status === 'active' ? g.turn_ts + g.days * DAY : null,
    result: g.result, reason: g.reason, drawOffer: g.draw_offer == null ? null : (g.draw_offer === g.white_id ? 'w' : 'b'), finishedAt: g.finished_at, createdAt: g.created_at };
};
let badgesChanged = () => {};
export const onBadges = (fn) => { badgesChanged = fn; };
function finish(g, result, reason) {
  q.run("UPDATE daily_games SET status='finished', result=?, reason=?, draw_offer=NULL, finished_at=? WHERE id=?", result, reason, now(), g.id);
  for (const id of [g.white_id, g.black_id]) if (id) hub.sendUser(id, { t: 'daily', id: g.id, over: true });
  // Seeing a real game through to the end (at least 10 plies, not a walk-over) earns Correspondent.
  if (reason !== 'timeout' && movesOf(g).length >= 10) { for (const id of [g.white_id, g.black_id]) if (id) q.run('INSERT OR IGNORE INTO user_badges (user_id, badge, granted_by, ts) VALUES (?,?,NULL,?)', id, 'correspondent', now()); badgesChanged(); }
}
/** Ends games whose player to move ran out of time. Called on a timer and before reads, so a stale game is never shown as live. */
export function sweep() {
  for (const g of q.all("SELECT * FROM daily_games WHERE status='active' AND turn_ts + days * ? < ?", DAY, now())) { const white = movesOf(g).length % 2 === 0; finish(g, white ? '0-1' : '1-0', 'timeout'); }
  q.run("DELETE FROM daily_games WHERE status='open' AND created_at < ?", now() - 14 * DAY);
}
export function create(user, body) {
  const days = Number(body.days); if (!DAYS.includes(days)) throw bad('Choose 1, 2, 3, 5, 7 or 14 days per move');
  const color = ['w', 'b', 'r'].includes(body.color) ? body.color : 'r'; let target = null;
  if (body.opponent) { const t = q.get('SELECT id, status FROM users WHERE username = ?', String(body.opponent).trim()); if (!t || t.status !== 'active') throw new HttpError(404, 'No such player'); if (t.id === user.id) throw bad('You cannot challenge yourself'); target = t.id; }
  if (q.get("SELECT COUNT(*) n FROM daily_games WHERE challenger_id=? AND status='open'", user.id).n >= MAX_OPEN) throw bad('You already have 5 open challenges. Cancel one first.');
  if (q.get("SELECT COUNT(*) n FROM daily_games WHERE status='active' AND (white_id=? OR black_id=?)", user.id, user.id).n >= MAX_ACTIVE) throw bad('You have 20 daily games going already. Finish one first.');
  const id = Number(q.run("INSERT INTO daily_games (status, days, challenger_id, target_id, color, created_at) VALUES ('open',?,?,?,?,?)", days, user.id, target, color, now()).lastInsertRowid);
  if (target) hub.sendUser(target, { t: 'daily', id, challenge: true }); return { id };
}
export function accept(user, id) {
  const g = q.get('SELECT * FROM daily_games WHERE id=?', Number(id)); if (!g || g.status !== 'open') throw new HttpError(404, 'That challenge is no longer open');
  if (g.challenger_id === user.id) throw bad('You cannot accept your own challenge'); if (g.target_id && g.target_id !== user.id) throw new HttpError(403, 'This challenge is for someone else');
  if (q.get("SELECT COUNT(*) n FROM daily_games WHERE status='active' AND (white_id=? OR black_id=?)", user.id, user.id).n >= MAX_ACTIVE) throw bad('You have 20 daily games going already. Finish one first.');
  const chWhite = g.color === 'w' || (g.color === 'r' && Math.random() < 0.5), w = chWhite ? g.challenger_id : user.id, b = chWhite ? user.id : g.challenger_id;
  const r = q.run("UPDATE daily_games SET status='active', white_id=?, black_id=?, white_name=?, black_name=?, turn_ts=? WHERE id=? AND status='open'", w, b, userName(w), userName(b), now(), g.id);
  if (!r.changes) throw new HttpError(409, 'Someone else just took that challenge'); hub.sendUser(g.challenger_id, { t: 'daily', id: g.id, started: true }); return { id: g.id };
}
export function cancel(user, id) { const g = q.get('SELECT * FROM daily_games WHERE id=?', Number(id)); if (!g || g.status !== 'open' || g.challenger_id !== user.id) throw new HttpError(404, 'Challenge not found'); q.run('DELETE FROM daily_games WHERE id=?', g.id); return { ok: true }; }
export function decline(user, id) { const g = q.get('SELECT * FROM daily_games WHERE id=?', Number(id)); if (!g || g.status !== 'open' || g.target_id !== user.id) throw new HttpError(404, 'Challenge not found'); q.run('DELETE FROM daily_games WHERE id=?', g.id); return { ok: true }; }
export function lobby(user) {
  sweep(); const nm = (id) => userName(id);
  const open = q.all("SELECT * FROM daily_games WHERE status='open' AND challenger_id != ? AND (target_id IS NULL OR target_id = ?) ORDER BY (target_id IS NULL), created_at DESC LIMIT 30", user.id, user.id).map((g) => ({ id: g.id, from: nm(g.challenger_id), days: g.days, color: g.color, direct: g.target_id === user.id, createdAt: g.created_at }));
  const mineOpen = q.all("SELECT * FROM daily_games WHERE status='open' AND challenger_id = ? ORDER BY created_at DESC", user.id).map((g) => ({ id: g.id, to: g.target_id ? nm(g.target_id) : null, days: g.days, color: g.color, createdAt: g.created_at }));
  const active = q.all("SELECT * FROM daily_games WHERE status='active' AND (white_id=? OR black_id=?) ORDER BY turn_ts ASC", user.id, user.id).map((g) => pubGame(g, user.id));
  const finished = q.all("SELECT * FROM daily_games WHERE status='finished' AND (white_id=? OR black_id=?) ORDER BY finished_at DESC LIMIT 15", user.id, user.id).map((g) => pubGame(g, user.id));
  return { open, mineOpen, active, finished, days: DAYS };
}
export function turns(user) { sweep(); return { n: q.all("SELECT moves, white_id FROM daily_games WHERE status='active' AND (white_id=? OR black_id=?)", user.id, user.id).filter((g) => ((g.moves ? g.moves.split(' ').length : 0) % 2 === 0) === (g.white_id === user.id)).length }; }
export function view(user, id) {
  sweep(); const g = q.get('SELECT * FROM daily_games WHERE id=? AND status != ?', Number(id), 'open'); if (!g) throw new HttpError(404, 'Game not found');
  return { game: { ...pubGame(g, user?.id ?? -1), moves: movesOf(g) } };
}
function mine(user, id) {
  sweep(); const g = q.get("SELECT * FROM daily_games WHERE id=?", Number(id)); if (!g || g.status === 'open') throw new HttpError(404, 'Game not found');
  if (g.white_id !== user.id && g.black_id !== user.id) throw new HttpError(403, 'You are not playing in this game'); return g;
}
export function move(user, id, uci) {
  const g = mine(user, id); if (g.status !== 'active') throw bad('This game is over');
  const mv = movesOf(g), white = mv.length % 2 === 0; if ((white ? g.white_id : g.black_id) !== user.id) throw bad('It is not your turn');
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(String(uci))) throw bad('Bad move'); if (mv.length >= MAX_PLIES) throw bad('This game is too long');
  const chess = new Chess(); for (const m of mv) chess.move(m); if (!chess.move(uci)) throw bad('Illegal move');
  const all = [...mv, uci].join(' '); q.run('UPDATE daily_games SET moves=?, turn_ts=?, draw_offer=NULL WHERE id=?', all, now(), g.id);
  const st = chess.status(); const fresh = q.get('SELECT * FROM daily_games WHERE id=?', g.id); if (st.over) finish(fresh, st.result, st.reason);
  else hub.sendUser(white ? g.black_id : g.white_id, { t: 'daily', id: g.id, yourTurn: true });
  return view(user, id);
}
export function resign(user, id) { const g = mine(user, id); if (g.status !== 'active') throw bad('This game is over'); finish(g, g.white_id === user.id ? '0-1' : '1-0', 'resignation'); return view(user, id); }
export function draw(user, id, action) {
  const g = mine(user, id); if (g.status !== 'active') throw bad('This game is over');
  if (action === 'offer') { if (g.draw_offer && g.draw_offer !== user.id) { finish(g, '1/2-1/2', 'agreement'); return view(user, id); } q.run('UPDATE daily_games SET draw_offer=? WHERE id=?', user.id, g.id); hub.sendUser(g.white_id === user.id ? g.black_id : g.white_id, { t: 'daily', id: g.id, draw: true }); }
  else if (action === 'accept') { if (!g.draw_offer || g.draw_offer === user.id) throw bad('There is no draw offer to accept'); finish(g, '1/2-1/2', 'agreement'); }
  else if (action === 'decline') { if (g.draw_offer && g.draw_offer !== user.id) q.run('UPDATE daily_games SET draw_offer=NULL WHERE id=?', g.id); }
  else throw bad('Unknown action'); return view(user, id);
}
