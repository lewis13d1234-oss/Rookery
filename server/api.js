import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { q, tx, db, DB_PATH, ROOT } from './db.js';
import * as S from './security.js';
import { HttpError, bad, vText, vInt } from './security.js';
import * as core from './core.js';
import * as hub from './hub.js';
import * as backup from './backup.js';
import * as TEAM from './team.js';
import * as DAILY from './daily.js';
import { BADGE_IDS, sortBadges } from '../shared/badges.js';
import { smtpConfigured, sendSmtp, brevoConfigured, sendBrevo, scriptConfigured, sendScript } from './mail.js';
import * as G from './games.js';
import * as T from './tournaments.js';
import { Chess, START_FEN } from '../shared/chess.js';
import { mateMoves, longestDefence } from '../shared/engine.js';
import { verifyPuzzle } from '../shared/puzzlegen.js';
import { parsePgnGame } from '../shared/pgn.js';

export const routes = [];
const route = (method, pattern, opts, fn) => { if (typeof opts === 'function') { fn = opts; opts = {}; } const keys = []; const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$'); routes.push({ method, re, keys, opts, fn }); };
const startedAt = Date.now();

const avatarUrl = (u) => !u.avatar ? null : u.avatar.startsWith('data:') ? `/api/avatar/${encodeURIComponent(u.username)}?v=${u.avatar.length}` : u.avatar;
// The owner is the account named in ROOKERY_ADMIN_USERNAME. Nobody else (including other admins) can ban, suspend, demote or reset it.
export const isOwner = (u) => { const o = (process.env.ROOKERY_ADMIN_USERNAME || '').trim().toLowerCase(); return !!(u && o && String(u.username).toLowerCase() === o); };
// Community badges (thank-you badges, not staff roles) are kept in memory: the table is tiny and every user listing shows them.
let badgeMap = null; // loaded on first use (the migration that creates the table runs after this module is imported)
const loadBadges = () => { const m = new Map(); for (const r of q.all('SELECT user_id, badge FROM user_badges')) (m.get(r.user_id) || m.set(r.user_id, []).get(r.user_id)).push(r.badge); for (const [k, v] of m) m.set(k, sortBadges(v)); badgeMap = m; };
DAILY.onBadges(() => loadBadges());
export const badgesOf = (id) => { if (!badgeMap) loadBadges(); return badgeMap.get(id) || []; };
const pub = (u) => ({ id: u.id, username: u.username, avatar: avatarUrl(u), country: u.country, online: hub.isOnline(u.id), role: u.role, owner: isOwner(u), coowner: u.role === 'coowner', badges: badgesOf(u.id) });
const nowMs = () => Date.now();
const userByName = (n) => { const u = q.get('SELECT * FROM users WHERE username=?', String(n || '')); if (!u) throw new HttpError(404, 'User not found'); return u; };
const blockedEither = (a, b) => !!q.get('SELECT 1 FROM blocks WHERE (user_id=? AND blocked_id=?) OR (user_id=? AND blocked_id=?)', a, b, b, a);
const active = (u) => { if (u.status !== 'active') throw new HttpError(403, u.status === 'banned' ? 'Your account is banned' : 'Your account is suspended' + (u.suspended_until ? ' until ' + new Date(u.suspended_until).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : '')); };
const audit = (actor, action, target, detail) => q.run('INSERT INTO audit_log (actor_id,action,target,detail,ts) VALUES (?,?,?,?,?)', actor?.id ?? null, action, String(target ?? ''), detail ? String(detail).slice(0, 500) : null, nowMs());

// ---------------------------------------------------------------- mail
// Real SMTP when ROOKERY_SMTP_USER/PASS are set (see server/mail.js); otherwise an outbox file plus an optional webhook.
export let lastMailError = '';
export const mailMode = () => (brevoConfigured() ? 'brevo' : scriptConfigured() ? 'gmail' : smtpConfigured() ? 'smtp' : process.env.ROOKERY_MAIL_WEBHOOK ? 'webhook' : 'outbox');
export function sendMail(to, subject, text) {
  if (brevoConfigured() || scriptConfigured() || smtpConfigured()) { // nothing is written to disk: reset links stay out of files
    return (brevoConfigured() ? sendBrevo : scriptConfigured() ? sendScript : sendSmtp)(to, subject, text).then(() => { lastMailError = ''; console.log(`[mail] sent subject="${subject}"`); return true; }, (e) => { lastMailError = e.message; console.error(`[mail] FAILED subject="${subject}": ${e.message}`); return false; });
  }
  const dir = path.join(ROOT, 'data', 'outbox'); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${Date.now()}-${crypto.randomBytes(3).toString('hex')}.txt`), `To: ${to}\nSubject: ${subject}\n\n${text}\n`);
  console.log(`[mail] to=${to} subject="${subject}" -> data/outbox/`);
  if (process.env.ROOKERY_MAIL_WEBHOOK) fetch(process.env.ROOKERY_MAIL_WEBHOOK, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ to, subject, text }) }).catch(() => {});
  return Promise.resolve(false);
}

function fullUser(u) {
  return { ...pub(u), email: u.email, bio: u.bio, status: u.status, prefs: JSON.parse(u.prefs || '{}'), created_at: u.created_at, ratings: core.ratingsOf(u.id), achievements: q.all('SELECT achievement_id id, ts FROM user_achievements WHERE user_id=?', u.id) };
}

// ---------------------------------------------------------------- config
const setting = (k, d = '') => q.get('SELECT value FROM settings WHERE key=?', k)?.value ?? d;
export const applyModes = () => { G.setPaused(setting('paused', '')); const csv = setting('modesOff', ''); G.setModesOff(csv); TEAM.setOff(csv.split(',').includes('team')); };
export const applyFilter = () => { try { S.configureFilter({ swears: setting('swears', 'off') === 'on', words: setting('badwords', '') }); } catch { /* table not ready yet; applied again after start-up */ } };
const setSetting = (k, v) => q.run('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v));
// Build id = hash of everything the browser loads, so it changes only when the site really changes (not on every restart).
const BUILD = (() => { const h = crypto.createHash('sha1'); const walk = (d) => { for (const n of fs.readdirSync(d).sort()) { const f = path.join(d, n); const st = fs.statSync(f); if (st.isDirectory()) walk(f); else { h.update(f.slice(ROOT.length)); h.update(fs.readFileSync(f)); } } }; try { walk(path.join(ROOT, 'public')); walk(path.join(ROOT, 'shared')); } catch {} return h.digest('hex').slice(0, 12); })();
route('GET', '/api/config', { auth: false }, () => ({ name: 'Rookery', free: true, build: BUILD, pinned: setting('pinned'), support: setting('supportEmail', 'rookerysupport@gmail.com'), signups: setting('signups', 'open') === 'open', paused: setting('paused', ''), mail: mailMode(), cats: core.ALL_CATS }));

// ---------------------------------------------------------------- auth
route('GET', '/api/healthz', { auth: false }, () => ({ ok: true, backup: { enabled: backup.status.enabled, lastBackupAt: backup.status.lastBackupAt, error: backup.status.lastError ? 'see server logs' : null } }));
route('POST', '/api/auth/register', { auth: false, rl: ['reg', 5, 3600_000] }, ({ body, ip, ua, setCookie }) => {
  const username = S.vUsername(body.username), password = S.vPassword(body.password), email = S.vEmail(body.email);
  if (setting('signups', 'open') !== 'open' && !isOwner({ username })) throw new HttpError(403, 'New sign-ups are closed for now. Please try again later.');
  if (q.get('SELECT 1 FROM users WHERE username=?', username)) throw new HttpError(409, 'That username is taken');
  if (email && q.get('SELECT 1 FROM users WHERE email=?', email)) throw new HttpError(409, 'That email is already registered');
  const recovery = [1, 2, 3].map(() => crypto.randomBytes(2).toString('hex')).join('-');
  const now = nowMs();
  // On a public deployment set ROOKERY_ADMIN_USERNAME so only that username can become admin (otherwise the first account does).
  const adminName = (process.env.ROOKERY_ADMIN_USERNAME || '').trim().toLowerCase();
  const first = adminName ? username.toLowerCase() === adminName : q.get('SELECT COUNT(*) n FROM users').n === 0;
  const r = q.run('INSERT INTO users (username,email,pass_hash,recovery_hash,role,created_at,last_seen) VALUES (?,?,?,?,?,?,?)', username, email, S.hashPassword(password), S.hashPassword(recovery), first ? 'admin' : 'user', now, now);
  const id = Number(r.lastInsertRowid); core.ensureRatings(id);
  setCookie(S.createSession(id, ip, ua));
  return { user: fullUser(q.get('SELECT * FROM users WHERE id=?', id)), recoveryCode: recovery, firstUserIsAdmin: first };
});
route('POST', '/api/auth/login', { auth: false, rl: ['login', 20, 600_000] }, ({ body, ip, ua, setCookie }) => {
  const name = String(body.username || '');
  const u = q.get('SELECT * FROM users WHERE username=? OR email=?', name, name.toLowerCase());
  if (u?.locked_until > nowMs()) throw new HttpError(429, 'Too many failed attempts — account locked for a few minutes');
  const ok = S.verifyPassword(String(body.password || ''), u ? u.pass_hash : S.DUMMY_HASH);
  if (!u || !ok) {
    if (u) { const f = u.failed_logins + 1; q.run('UPDATE users SET failed_logins=?, locked_until=? WHERE id=?', f >= 8 ? 0 : f, f >= 8 ? nowMs() + 5 * 60_000 : null, u.id); }
    throw new HttpError(401, 'Incorrect username or password');
  }
  if (u.status === 'banned') throw new HttpError(403, 'This account has been banned' + (u.status_reason ? ': ' + u.status_reason : ''));
  q.run('UPDATE users SET failed_logins=0, locked_until=NULL, last_seen=? WHERE id=?', nowMs(), u.id);
  setCookie(S.createSession(u.id, ip, ua));
  return { user: fullUser(S.checkStanding(u)) };
});
route('POST', '/api/auth/logout', { auth: false }, ({ token, setCookie }) => { S.destroySession(token); setCookie(''); return { ok: true }; });
route('POST', '/api/auth/forgot', { auth: false, rl: ['forgot', 5, 3600_000] }, ({ body, origin }) => {
  const id = String(body.identifier || '').trim();
  const u = id ? q.get('SELECT * FROM users WHERE username=? OR email=?', id, id.toLowerCase()) : null;
  if (u?.email) {
    const tok = S.randToken(24);
    q.run('INSERT INTO reset_tokens (token_hash,user_id,expires_at) VALUES (?,?,?)', S.sha256(tok), u.id, nowMs() + 3600_000);
    sendMail(u.email, 'Reset your Rookery password', `Hi ${u.username},\n\nSomeone (hopefully you) asked to reset the password for your Rookery account. Use this link within one hour:\n\n${origin}/#/reset/${tok}\n\nIf you did not ask for this, you can ignore this message and your password will stay the same.\n\nRookery support`);
  }
  return { ok: true, message: 'If that account has an email address, a reset link has been sent. You can also reset with your recovery code.' };
});
route('POST', '/api/auth/reset', { auth: false, rl: ['reset', 10, 3600_000] }, ({ body }) => {
  const pw = S.vPassword(body.password);
  let uid = null;
  if (body.token) {
    const r = q.get('SELECT * FROM reset_tokens WHERE token_hash=? AND used=0 AND expires_at>?', S.sha256(String(body.token)), nowMs());
    if (!r) throw bad('This reset link is invalid or has expired');
    q.run('UPDATE reset_tokens SET used=1 WHERE token_hash=?', r.token_hash); uid = r.user_id;
  } else {
    const u = q.get('SELECT * FROM users WHERE username=?', String(body.username || ''));
    const ok = S.verifyPassword(String(body.recoveryCode || '').toLowerCase().trim(), u?.recovery_hash || S.DUMMY_HASH);
    if (!u || !ok) throw bad('Username or recovery code is incorrect');
    uid = u.id;
  }
  q.run('UPDATE users SET pass_hash=?, failed_logins=0, locked_until=NULL WHERE id=?', S.hashPassword(pw), uid);
  q.run('DELETE FROM sessions WHERE user_id=?', uid);
  return { ok: true };
});

// ---------------------------------------------------------------- me
route('GET', '/api/me', { auth: false }, ({ user }) => ({ user: user ? fullUser(user) : null }));
route('PUT', '/api/me', { auth: 'user', maxBody: 900_000 }, ({ user, body }) => {
  const bio = body.bio != null ? S.cleanChat(vText(body.bio, { max: 300, field: 'Bio' })) : user.bio;
  const country = body.country != null ? vText(String(body.country), { max: 2, field: 'Country' }).toUpperCase() : user.country;
  let avatar = user.avatar;
  if (body.avatar === null) avatar = null;
  else if (typeof body.avatar === 'string') {
    if (/^preset:[a-z0-9-]{1,20}(:#[0-9a-fA-F]{6})?$/.test(body.avatar)) avatar = body.avatar;
    else {
      const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(body.avatar);
      if (!m) throw bad('Avatar must be a PNG, JPEG or WebP image');
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length > 500_000) throw bad('Avatar must be under 500 KB');
      const magic = { png: [0x89, 0x50, 0x4e, 0x47], jpeg: [0xff, 0xd8, 0xff], webp: [0x52, 0x49, 0x46, 0x46] }[m[1]];
      if (!magic.every((b, i) => buf[i] === b)) throw bad('Image data does not match its type');
      avatar = body.avatar;
    }
  }
  let prefs = JSON.parse(user.prefs || '{}');
  if (body.prefs && typeof body.prefs === 'object') { const s = JSON.stringify(body.prefs); if (s.length > 4000) throw bad('Preferences too large'); prefs = body.prefs; }
  q.run('UPDATE users SET bio=?, country=?, avatar=?, prefs=? WHERE id=?', bio, country, avatar, JSON.stringify(prefs), user.id);
  return { user: fullUser(q.get('SELECT * FROM users WHERE id=?', user.id)) };
});
route('PUT', '/api/me/password', { auth: 'user', rl: ['pw', 10, 3600_000] }, ({ user, body, token, setCookie }) => {
  if (!S.verifyPassword(String(body.current || ''), user.pass_hash)) throw bad('Current password is incorrect');
  q.run('UPDATE users SET pass_hash=? WHERE id=?', S.hashPassword(S.vPassword(body.password)), user.id);
  q.run('DELETE FROM sessions WHERE user_id=? AND token_hash != ?', user.id, S.sha256(token));
  return { ok: true };
});
// Deleting an account removes the player and everything that belongs to them (friends, messages, ratings, badges, ...).
// Finished games stay in other players' histories under the name that was used; the owner account can never be deleted.
function removeAccount(target, actor, why) {
  if (isOwner(target)) throw new HttpError(403, 'The owner account cannot be deleted');
  if (G.activeGameOf(target.id)) throw bad(actor.id === target.id ? 'Finish or resign your current game first' : 'They are in a game right now');
  if (TEAM.tableOf(target.id)) throw bad(actor.id === target.id ? 'Leave your 2v2 table first' : 'They are at a 2v2 table right now');
  if ((target.role === 'admin' || target.role === 'coowner') && q.get("SELECT COUNT(*) n FROM users WHERE role IN ('admin','coowner')").n <= 1) throw bad('This is the only administrator, so the account cannot be deleted');
  audit(actor, actor.id === target.id ? 'account:self-delete' : 'account:delete', target.username, why);
  const socks = [...hub.socketsOf(target.id)]; q.run('DELETE FROM users WHERE id=?', target.id); loadBadges();
  for (const ws of socks) { try { ws.close(); } catch { /* already closed */ } }
}
route('POST', '/api/me/delete', { auth: 'user', rl: ['delete', 5, 3600_000] }, ({ user, body, setCookie }) => {
  if (!S.verifyPassword(String(body.password || ''), user.pass_hash)) throw bad('Password is incorrect');
  if (String(body.confirm || '').trim().toLowerCase() !== user.username.toLowerCase()) throw bad('Type your username to confirm');
  removeAccount(user, user, ''); setCookie(''); return { ok: true };
});
route('POST', '/api/admin/users/:id/delete', { auth: 'user' }, ({ user, params, body }) => {
  needAdmin(user); const t = q.get('SELECT * FROM users WHERE id=?', Number(params.id)); if (!t) throw new HttpError(404, 'No such user');
  if (t.id === user.id) throw bad('Use Settings to delete your own account');
  if (t.role === 'coowner' && !isOwner(user)) throw new HttpError(403, 'Only the owner can delete a co-owner');
  if (t.role === 'admin' && !isOwner(user) && !isCoOwner(user)) throw new HttpError(403, 'Only the owner or a co-owner can delete an administrator');
  removeAccount(t, user, String(body.reason || '').slice(0, 200)); return { ok: true };
});
route('GET', '/api/avatar/:name', { auth: false }, ({ params, res }) => {
  const u = q.get('SELECT avatar FROM users WHERE username=?', params.name);
  const m = u?.avatar && /^data:(image\/[a-z]+);base64,(.+)$/.exec(u.avatar);
  if (!m) throw new HttpError(404, 'No avatar');
  return { __raw: Buffer.from(m[2], 'base64'), type: m[1], cache: 'public, max-age=3600' };
});

// ---------------------------------------------------------------- users & profiles
route('GET', '/api/users/search', { auth: false, rl: ['search', 60, 60_000] }, ({ query }) => {
  const t = String(query.q || '').replace(/[%_\\]/g, '').slice(0, 20); if (t.length < 2) return { users: [] };
  return { users: q.all("SELECT * FROM users WHERE username LIKE ? AND status != 'banned' ORDER BY username LIMIT 20", t + '%').map((u) => ({ ...pub(u), rating: Math.round(core.getRating(u.id, 'blitz').rating) })) };
});
route('GET', '/api/users/:name', { auth: false }, ({ params, user }) => {
  const u = userByName(params.name);
  let rel = null;
  if (user && user.id !== u.id) {
    const f = q.get('SELECT * FROM friends WHERE (user_id=? AND friend_id=?) OR (user_id=? AND friend_id=?)', user.id, u.id, u.id, user.id);
    rel = { friend: f?.status === 'accepted', pendingOut: f?.status === 'pending' && f.user_id === user.id, pendingIn: f?.status === 'pending' && f.friend_id === user.id, blocked: !!q.get('SELECT 1 FROM blocks WHERE user_id=? AND blocked_id=?', user.id, u.id) };
  }
  const recent = q.all("SELECT id,white_name,black_name,result,reason,category,rated,tc_initial,tc_inc,created_at,white_id,black_id,ai_level FROM games WHERE (white_id=? OR black_id=?) AND status='finished' ORDER BY created_at DESC LIMIT 20", u.id, u.id);
  const hist = q.all("SELECT category, rating, ts FROM rating_history WHERE user_id=? ORDER BY ts DESC LIMIT 200", u.id).reverse();
  const friends = q.all("SELECT u.* FROM friends f JOIN users u ON u.id=f.friend_id WHERE f.user_id=? AND f.status='accepted' LIMIT 50", u.id).map(pub);
  const pz = q.get('SELECT COUNT(*) attempts, SUM(solved) solved FROM puzzle_attempts WHERE user_id=?', u.id);
  return {
    user: { ...pub(u), bio: u.bio, created_at: u.created_at, last_seen: u.last_seen, status: u.status }, rel, ratings: core.ratingsOf(u.id), recent, ratingHistory: hist, friends,
    achievements: q.all('SELECT a.*, ua.ts FROM user_achievements ua JOIN achievements a ON a.id=ua.achievement_id WHERE ua.user_id=? ORDER BY ua.ts', u.id),
    puzzles: { attempts: pz.attempts, solved: pz.solved || 0 }, tournaments: q.all("SELECT t.id,t.name,t.kind,tp.score FROM tournament_players tp JOIN tournaments t ON t.id=tp.tournament_id WHERE tp.user_id=? AND t.private=0 ORDER BY t.start_ts DESC LIMIT 10", u.id),
    clubs: q.all('SELECT c.id,c.name FROM club_members m JOIN clubs c ON c.id=m.club_id WHERE m.user_id=? AND c.private=0', u.id),
  };
});
route('GET', '/api/achievements', { auth: false }, ({ user }) => ({ achievements: q.all('SELECT * FROM achievements'), mine: user ? q.all('SELECT achievement_id id, ts FROM user_achievements WHERE user_id=?', user.id) : [] }));

// ---------------------------------------------------------------- games
route('GET', '/api/games/live', { auth: false }, () => ({ games: G.liveGames(30) }));
route('GET', '/api/games/mine/active', { auth: 'user' }, ({ user }) => ({ games: G.activeGamesOf(user.id).map((g) => ({ id: g.id, white: g.white.name, black: g.black.name })) }));
route('GET', '/api/games/:id', { auth: false }, ({ params, user }) => {
  const g = G.live.get(params.id) || G.restoreOne(params.id);
  if (!g) throw new HttpError(404, 'Game not found');
  if (g.status === 'waiting' && g.colorOf(user?.id) < 0) throw new HttpError(404, 'Game not found');
  const v = G.view(g, user?.id); const row = q.get('SELECT created_at, ai_level FROM games WHERE id=?', g.id);
  return { game: { ...v, createdAt: row.created_at } };
});
route('GET', '/api/games/:id/pgn', { auth: false }, ({ params }) => {
  const r = q.get('SELECT * FROM games WHERE id=?', params.id); if (!r) throw new HttpError(404, 'Game not found');
  return { __raw: Buffer.from(gamePgn(r)), type: 'application/x-chess-pgn; charset=utf-8', cache: 'no-cache', filename: `rookery-${r.id}.pgn` };
});
import { toPgn } from '../shared/pgn.js';
function gamePgn(r) {
  const res = r.result || '*';
  return toPgn({ headers: { Event: `Rookery ${r.rated ? 'rated' : 'casual'} ${r.category}`, Site: 'Rookery', ...(r.variant ? { Variant: ({ koth: 'King of the Hill', '3check': 'Three-check', anti: 'Antichess', zh: 'Crazyhouse', race: 'Racing Kings', horde: 'Horde' })[r.variant] } : {}), Date: new Date(r.created_at).toISOString().slice(0, 10).replace(/-/g, '.'), White: r.white_name, Black: r.black_name, TimeControl: `${r.tc_initial}+${r.tc_inc}`, Termination: r.reason || '', ...(r.white_rating_before ? { WhiteElo: Math.round(r.white_rating_before), BlackElo: Math.round(r.black_rating_before) } : {}) }, moves: JSON.parse(r.moves), result: res, fen: r.start_fen });
}
route('GET', '/api/users/:name/insights', { auth: false }, ({ params }) => {
  const u = userByName(params.name);
  const rows = q.all("SELECT id, white_id, result, category, variant FROM games WHERE (white_id=? OR black_id=?) AND status='finished' AND result IS NOT NULL AND result<>'*' ORDER BY created_at", u.id, u.id);
  const empty = () => ({ games: 0, wins: 0, draws: 0, losses: 0 }); const col = { white: empty(), black: empty() }, cats = {}, modes = {}; let cur = 0, best = 0;
  for (const g of rows) {
    const white = g.white_id === u.id, out = g.result === '1/2-1/2' ? 'draws' : (g.result === '1-0') === white ? 'wins' : 'losses'; const c = col[white ? 'white' : 'black'];
    c.games++; c[out]++; if (g.variant) { const m = modes[g.variant] || (modes[g.variant] = empty()); m.games++; m[out]++; } cats[g.category] = (cats[g.category] || 0) + 1; if (out === 'wins') { cur++; best = Math.max(best, cur); } else cur = 0;
  }
  const len = q.get("SELECT AVG(n) a, MIN(CASE WHEN w=1 THEN n END) fast FROM (SELECT g.id, COUNT(*) n, CASE WHEN (g.white_id=? AND g.result='1-0') OR (g.black_id=? AND g.result='0-1') THEN 1 ELSE 0 END w FROM games g JOIN moves m ON m.game_id=g.id WHERE (g.white_id=? OR g.black_id=?) AND g.status='finished' GROUP BY g.id)", u.id, u.id, u.id, u.id);
  const fav = (sql) => q.get(sql, u.id) || null;
  const first = fav("SELECT m.san, COUNT(*) c FROM games g JOIN moves m ON m.game_id=g.id AND m.ply=1 WHERE g.white_id=? AND g.status='finished' GROUP BY m.san ORDER BY c DESC LIMIT 1");
  const reply = fav("SELECT m.san, COUNT(*) c FROM games g JOIN moves m ON m.game_id=g.id AND m.ply=2 WHERE g.black_id=? AND g.status='finished' GROUP BY m.san ORDER BY c DESC LIMIT 1");
  const total = col.white.games + col.black.games, wins = col.white.wins + col.black.wins, draws = col.white.draws + col.black.draws;
  return { modes, total, wins, draws, losses: total - wins - draws, winRate: total ? Math.round((100 * (wins + draws / 2)) / total) : null, white: col.white, black: col.black, currentStreak: cur, bestStreak: best, avgMoves: len?.a ? Math.round(len.a / 2) : null, fastestWin: len?.fast ? Math.ceil(len.fast / 2) : null, firstMove: first?.san || null, reply: reply?.san || null, categories: cats };
});
route('GET', '/api/users/:name/games', { auth: false }, ({ params, query }) => {
  const u = userByName(params.name);
  const lim = Math.min(50, Number(query.limit) || 20), off = Math.max(0, Number(query.offset) || 0);
  const rows = q.all("SELECT id,white_name,black_name,white_id,black_id,result,reason,category,rated,tc_initial,tc_inc,created_at,ai_level,white_rating_before,black_rating_before FROM games WHERE (white_id=? OR black_id=?) AND status='finished' ORDER BY created_at DESC LIMIT ? OFFSET ?", u.id, u.id, lim, off);
  return { games: rows };
});
// Save a finished game vs the computer (client-played, so always unrated; replayed through the rules engine to validate)
route('POST', '/api/games/computer', { auth: 'user', rl: ['aigame', 60, 3600_000] }, ({ user, body }) => {
  active(user);
  const sans = Array.isArray(body.moves) ? body.moves.slice(0, 600).map(String) : null; if (!sans?.length) throw bad('No moves');
  const startFen = typeof body.fen === 'string' ? body.fen : START_FEN;
  const variant = ['koth', '3check', 'anti', 'zh', 'race', 'horde'].includes(body.variant) ? body.variant : null;
  let c; try { c = Chess.replay(sans, startFen, variant); } catch { throw bad('Game contains an illegal move'); }
  const level = vInt(body.level, { min: 1, max: 6, field: 'Level' }); const color = body.color === 'b' ? 'b' : 'w';
  const st = c.status(); let result = ['1-0', '0-1', '1/2-1/2'].includes(body.result) ? body.result : '*'; let reason = String(body.reason || '').slice(0, 30);
  if (st.over) { result = st.result; reason = st.reason; } else if (result === '1-0' || result === '0-1') { if (!['resignation', 'timeout'].includes(reason)) throw bad('Result does not match the position'); const loser = result === '1-0' ? 'b' : 'w'; if (loser !== color) throw bad('Only the human player can resign or lose on time'); }
  const tcI = Math.max(0, Math.min(10800, Number(body.initial) || 0)), tcInc = Math.max(0, Math.min(180, Number(body.inc) || 0));
  const id = crypto.randomBytes(6).toString('base64url'); const lvl = ['', 'Beginner', 'Easy', 'Intermediate', 'Advanced', 'Expert', 'Maximum'][level];
  const human = user.username, cpu = `Computer (${lvl})`;
  q.run(`INSERT INTO games (id,white_id,black_id,white_name,black_name,ai_level,category,tc_initial,tc_inc,rated,status,result,reason,fen,start_fen,moves,clocks,created_at,ended_at) VALUES (?,?,?,?,?,?,?,?,?,0,'finished',?,?,?,?,?,?,?,?)`,
    id, color === 'w' ? user.id : null, color === 'b' ? user.id : null, color === 'w' ? human : cpu, color === 'w' ? cpu : human, level, core.categoryFor(tcI || 900, tcInc), tcI, tcInc, result, reason, c.fen(), startFen, JSON.stringify(c.history()), '[0,0]', nowMs(), nowMs());
  tx(() => { c.history().forEach((san, i) => q.run('INSERT INTO moves (game_id,ply,san,uci,fen_after) VALUES (?,?,?,?,?)', id, i + 1, san, '', '')); });
  const won = result === (color === 'w' ? '1-0' : '0-1');
  core.checkGameAchievements(user.id, { won, plies: c.ply, mate: reason === 'checkmate', vsAiLevel: level });
  return { id };
});

// ---------------------------------------------------------------- opening stats from games played on the platform
route('GET', '/api/openings/stats', { auth: false, rl: ['ostats', 120, 60_000] }, ({ query }) => {
  const prefix = String(query.moves || '').split(',').filter(Boolean).slice(0, 30);
  const like = '[' + prefix.map((m) => JSON.stringify(m)).join(',');
  const esc = like.replace(/[\\%_]/g, '\\$&') + (prefix.length ? ',%' : '%');
  const rows = q.all("SELECT moves, result FROM games WHERE status='finished' AND result IN ('1-0','0-1','1/2-1/2') AND start_fen=? AND moves LIKE ? ESCAPE '\\' LIMIT 20000", START_FEN, esc);
  const total = { w: 0, d: 0, b: 0, n: 0 }, next = {};
  for (const r of rows) {
    let mv; try { mv = JSON.parse(r.moves); } catch { continue; }
    if (mv.length <= prefix.length) continue;
    const k = r.result === '1-0' ? 'w' : r.result === '0-1' ? 'b' : 'd';
    total[k]++; total.n++;
    const s = mv[prefix.length]; next[s] = next[s] || { san: s, w: 0, d: 0, b: 0, n: 0 }; next[s][k]++; next[s].n++;
  }
  return { total, next: Object.values(next).sort((a, b) => b.n - a.n).slice(0, 12), source: 'Rookery games' };
});
route('GET', '/api/repertoires', { auth: 'user' }, ({ user }) => ({ repertoires: q.all('SELECT * FROM repertoires WHERE user_id=? ORDER BY updated_at DESC', user.id).map((r) => ({ ...r, lines: JSON.parse(r.lines) })) }));
route('POST', '/api/repertoires', { auth: 'user' }, ({ user, body }) => {
  const name = vText(body.name, { min: 1, max: 60, field: 'Name' }); const color = body.color === 'b' ? 'b' : 'w';
  const lines = (Array.isArray(body.lines) ? body.lines : []).slice(0, 200).map((l) => { const mv = (Array.isArray(l) ? l : []).slice(0, 80).map(String); try { Chess.replay(mv); } catch { throw bad('A repertoire line contains an illegal move'); } return mv; });
  if (body.id) { const r = q.run('UPDATE repertoires SET name=?, color=?, lines=?, updated_at=? WHERE id=? AND user_id=?', name, color, JSON.stringify(lines), nowMs(), body.id, user.id); if (!Number(r.changes)) throw new HttpError(404, 'Not found'); return { id: body.id }; }
  if (q.get('SELECT COUNT(*) n FROM repertoires WHERE user_id=?', user.id).n >= 50) throw bad('Repertoire limit reached (50)');
  return { id: Number(q.run('INSERT INTO repertoires (user_id,name,color,lines,updated_at) VALUES (?,?,?,?,?)', user.id, name, color, JSON.stringify(lines), nowMs()).lastInsertRowid) };
});
route('DELETE', '/api/repertoires/:id', { auth: 'user' }, ({ user, params }) => { q.run('DELETE FROM repertoires WHERE id=? AND user_id=?', params.id, user.id); return { ok: true }; });

// ---------------------------------------------------------------- puzzles (solutions are verified on the server)
const attempts = new Map(); // attemptId -> state
const runs = new Map();     // runId -> state
const streaks = new Map();  // userId -> current streak
setInterval(() => { const cut = nowMs() - 3600_000; for (const [k, a] of attempts) if (a.t < cut) attempts.delete(k); for (const [k, r] of runs) if (r.t < cut) runs.delete(k); }, 600_000).unref();
const pzPublic = (p) => ({ id: p.id, fen: p.fen, kind: p.kind, themes: JSON.parse(p.themes), rating: Math.round(p.rating), mate: p.mate, turn: p.fen.split(' ')[1] });

function pickPuzzle(user, kind, target, exclude = []) {
  const kinds = { mate: ['mate'], tactic: ['tactic'], endgame: ['endgame'], opening: ['opening'] }[kind];
  let where = 'enabled=1'; const args = [];
  if (kinds) { where += ' AND kind=?'; args.push(kinds[0]); }
  const doneIds = user ? q.all('SELECT DISTINCT puzzle_id FROM puzzle_attempts WHERE user_id=? ORDER BY id DESC LIMIT 400', user.id).map((r) => r.puzzle_id) : [];
  const skip = [...new Set([...doneIds, ...exclude])];
  const pool = (useSkip) => q.all(`SELECT * FROM puzzles WHERE ${where}${useSkip && skip.length ? ` AND id NOT IN (${skip.map(() => '?').join(',')})` : ''} ORDER BY ABS(rating-?) LIMIT 8`, ...args, ...(useSkip ? skip : []), target);
  let c = pool(true); if (!c.length) c = pool(false);
  return c.length ? c[Math.floor(Math.random() * Math.min(c.length, 4))] : null;
}
function newAttempt(user, p, mode, runId) {
  const id = crypto.randomBytes(8).toString('base64url');
  attempts.set(id, { id, p, uid: user?.id || null, pos: new Chess(p.fen), step: 0, solverMoves: 0, hinted: false, done: false, mode, runId: runId || null, t: nowMs(), startedAt: nowMs(), solution: JSON.parse(p.solution), alts: JSON.parse(p.solutions) });
  return id;
}
route('GET', '/api/puzzles/next', { auth: false, rl: ['pznext', 200, 60_000] }, ({ user, query }) => {
  const mode = ['rated', 'rush', 'survival', 'streak', 'practice'].includes(query.mode) ? query.mode : 'rated';
  let run = null, target = user ? core.getRating(user.id, 'puzzle').rating : 1200;
  if (query.run) { run = runs.get(query.run); if (!run || (user?.id ?? null) !== run.uid) throw bad('Unknown run'); if (run.over) throw bad('Run is over'); target = run.mode === 'rush' ? 700 + run.score * 70 : 800 + run.score * 90; }
  const p = pickPuzzle(user, query.kind, target, run ? run.seen : []);
  if (!p) throw new HttpError(404, 'No puzzles available');
  if (run) run.seen.push(p.id);
  return { puzzle: pzPublic(p), attempt: newAttempt(user, p, run ? run.mode : mode, run?.id) };
});
// The daily puzzle counts once per UTC day, whether it was solved or not.
function dailyDoneToday(userId) { return q.get("SELECT solved FROM puzzle_attempts WHERE user_id=? AND mode='daily' AND ts>=? ORDER BY ts LIMIT 1", userId, Date.parse(new Date().toISOString().slice(0, 10))); }
// --- Daily games (correspondence): 1 to 14 days per move, kept on the server
route('GET', '/api/daily', { auth: 'user' }, ({ user }) => DAILY.lobby(user));
route('GET', '/api/daily/turns', { auth: 'user' }, ({ user }) => DAILY.turns(user));
route('POST', '/api/daily/challenge', { auth: 'user', rl: ['dchal', 20, 60_000] }, ({ user, body }) => DAILY.create(user, body));
route('POST', '/api/daily/:id/accept', { auth: 'user' }, ({ user, params }) => DAILY.accept(user, params.id));
route('POST', '/api/daily/:id/cancel', { auth: 'user' }, ({ user, params }) => DAILY.cancel(user, params.id));
route('POST', '/api/daily/:id/decline', { auth: 'user' }, ({ user, params }) => DAILY.decline(user, params.id));
route('GET', '/api/daily/:id', { auth: false }, ({ user, params }) => DAILY.view(user, params.id));
route('POST', '/api/daily/:id/move', { auth: 'user', rl: ['dmove', 120, 60_000] }, ({ user, params, body }) => DAILY.move(user, params.id, body.uci));
route('POST', '/api/daily/:id/resign', { auth: 'user' }, ({ user, params }) => DAILY.resign(user, params.id));
route('POST', '/api/daily/:id/draw', { auth: 'user' }, ({ user, params, body }) => DAILY.draw(user, params.id, body.action));
// Weekly daily-puzzle table: how many of this week's daily puzzles (Monday to Sunday, UTC) each player has solved. Ties go to whoever got there first.
route('GET', '/api/puzzles/weekly', { auth: false }, ({ user }) => {
  const now = new Date(), dow = (now.getUTCDay() + 6) % 7, weekStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - dow), endsAt = weekStart + 7 * 864e5;
  const rows = q.all("SELECT u.id, u.username, COUNT(DISTINCT CAST(a.ts / 86400000 AS INTEGER)) days, MAX(a.ts) last FROM puzzle_attempts a JOIN users u ON u.id = a.user_id WHERE a.mode = 'daily' AND a.solved = 1 AND a.ts >= ? AND u.status = 'active' GROUP BY u.id ORDER BY days DESC, last ASC LIMIT 200", weekStart);
  const me = user ? rows.findIndex((r) => r.id === user.id) : -1;
  return { weekStart, endsAt, total: rows.length, top: rows.slice(0, 10).map((r, i) => ({ rank: i + 1, username: r.username, days: r.days })), me: me >= 0 ? { rank: me + 1, days: rows[me].days } : null };
});
route('GET', '/api/puzzles/daily', { auth: false }, ({ user }) => {
  const day = new Date().toISOString().slice(0, 10);
  const all = q.all("SELECT * FROM puzzles WHERE enabled=1 AND kind IN ('tactic','mate','endgame') ORDER BY id");
  const h = crypto.createHash('sha256').update('rookery-daily-' + day).digest().readUInt32BE(0);
  const p = all[h % all.length];
  const start = Date.parse(day), nextAt = start + 86400000;
  const prev = user ? dailyDoneToday(user.id) : null;
  if (prev) return { puzzle: null, attempt: null, day, doneToday: true, solvedToday: !!prev.solved, nextAt };
  return { puzzle: pzPublic(p), attempt: newAttempt(user, p, 'daily'), day, doneToday: false, solvedToday: false, nextAt };
});
route('POST', '/api/puzzles/attempt/:id/hint', { auth: false }, ({ params }) => {
  const a = attempts.get(params.id); if (!a || a.done) throw bad('Attempt not found');
  a.hinted = true;
  const exp = a.p.mate ? mateMoves(a.pos, a.p.mate - a.solverMoves, a.p.mate > 2 ? { checksOnlyAfterFirst: true } : {})[0] : (a.step === 0 ? a.alts[0] : a.solution[a.step]);
  return { from: exp.slice(0, 2) };
});
route('POST', '/api/puzzles/attempt/:id/move', { auth: false, rl: ['pzmove', 300, 60_000] }, ({ params, body, user }) => {
  const a = attempts.get(params.id); if (!a || a.done) throw bad('Attempt not found or already finished');
  if (a.uid !== (user?.id ?? null)) throw new HttpError(403, 'Not your attempt');
  const uci = String(body.uci || ''); if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) throw bad('Bad move');
  const { p, pos } = a; let ok;
  if (p.mate) ok = mateMoves(pos, p.mate - a.solverMoves, p.mate > 2 ? { checksOnlyAfterFirst: a.solverMoves >= 0 } : {}).includes(uci);
  else ok = (a.step === 0 ? a.alts : [a.solution[a.step]]).includes(uci);
  if (!pos.move(uci)) throw bad('Illegal move');
  const out = { correct: !!ok };
  if (ok) {
    a.solverMoves++;
    if (p.mate) {
      if (pos.isCheckmate()) a.done = true;
      else { const r = longestDefence(pos, p.mate - a.solverMoves); out.reply = r; pos.move(r); }
    } else {
      // when the solver took an alternative first move the stored continuation no longer applies
      if (a.step === 0 && uci !== a.solution[0]) a.done = true;
      else if (a.step + 1 >= a.solution.length) a.done = true;
      else { out.reply = a.solution[a.step + 1]; pos.move(out.reply); a.step += 2; if (a.step >= a.solution.length) a.done = true; }
    }
    if (a.done) finishAttempt(a, true, out, user);
  } else { a.done = true; finishAttempt(a, false, out, user); out.solution = a.p.mate ? mateMoves(new Chess(p.fen), p.mate, p.mate > 2 ? { checksOnlyAfterFirst: true } : {})[0] : a.solution[0]; }
  return out;
});
function finishAttempt(a, solved, out, user) {
  const p = q.get('SELECT * FROM puzzles WHERE id=?', a.p.id);
  out.solved = solved; out.explanation = p.explanation; out.puzzleRating = Math.round(p.rating);
  if (!user) return;
  if (a.mode === 'daily' && dailyDoneToday(user.id)) { out.alreadyDone = true; return; } // a repeat of today's daily changes nothing
  const counted = !a.hinted && ['rated', 'daily', 'rush', 'survival', 'streak'].includes(a.mode);
  let rc = null;
  if (counted && a.mode !== 'rush') rc = core.ratePuzzle(user.id, p, solved);
  q.run('INSERT INTO puzzle_attempts (user_id,puzzle_id,mode,solved,rating_before,rating_after,ms,ts) VALUES (?,?,?,?,?,?,?,?)', user.id, p.id, a.mode, solved ? 1 : 0, rc?.before ?? null, rc?.after ?? null, nowMs() - a.startedAt, nowMs());
  if (rc) out.ratingChange = { before: Math.round(rc.before), after: Math.round(rc.after) };
  if (solved) core.checkPuzzleAchievements(user.id);
  if (solved && a.mode === 'daily') { // seven different days solved in this Monday-to-Sunday week earns the Daily Devotee badge
    const now = new Date(), weekStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7));
    if (q.get("SELECT COUNT(DISTINCT CAST(ts / 86400000 AS INTEGER)) n FROM puzzle_attempts WHERE user_id=? AND mode='daily' AND solved=1 AND ts>=?", user.id, weekStart).n >= 7) { q.run('INSERT OR IGNORE INTO user_badges (user_id, badge, granted_by, ts) VALUES (?,?,NULL,?)', user.id, 'devotee', nowMs()); loadBadges(); out.badge = 'devotee'; }
  }
  if (a.mode === 'streak' || a.mode === 'rated') {
    const s = solved && !a.hinted ? (streaks.get(user.id) || 0) + 1 : 0; streaks.set(user.id, s); out.streak = s;
    if (s >= 10) core.award(user.id, 'puzzle-streak-10');
    if (!solved) { const prev = a._streakBefore; }
  }
  if (a.runId) {
    const run = runs.get(a.runId);
    if (run) { if (solved) run.score++; else run.strikes++; const lim = run.mode === 'rush' ? 3 : 3; if (run.strikes >= lim || (run.mode === 'rush' && nowMs() - run.t0 > run.limitMs + 2000)) endRun(run); out.run = { score: run.score, strikes: run.strikes, over: run.over, best: run.best }; }
  }
}
function endRun(run) {
  if (run.over) return; run.over = true;
  if (run.uid) { const prev = q.get('SELECT MAX(score) m FROM puzzle_runs WHERE user_id=? AND mode=?', run.uid, run.mode).m || 0; run.best = Math.max(prev, run.score); q.run('INSERT INTO puzzle_runs (user_id,mode,score,ts) VALUES (?,?,?,?)', run.uid, run.mode, run.score, nowMs()); if (run.mode === 'rush' && run.score >= 20) core.award(run.uid, 'rush-20'); }
}
route('POST', '/api/puzzles/run/start', { auth: false }, ({ user, body }) => {
  const mode = body.mode === 'survival' ? 'survival' : 'rush';
  const run = { id: crypto.randomBytes(6).toString('base64url'), uid: user?.id ?? null, mode, score: 0, strikes: 0, seen: [], t: nowMs(), t0: nowMs(), limitMs: mode === 'rush' ? 180_000 : 0, over: false, best: 0 };
  runs.set(run.id, run);
  return { run: run.id, mode, limitMs: run.limitMs, strikesAllowed: 3, best: user ? q.get('SELECT MAX(score) m FROM puzzle_runs WHERE user_id=? AND mode=?', user.id, mode).m || 0 : 0 };
});
route('POST', '/api/puzzles/run/:id/end', { auth: false }, ({ params, user }) => {
  const run = runs.get(params.id); if (!run || run.uid !== (user?.id ?? null)) throw bad('Unknown run');
  endRun(run); return { score: run.score, best: run.best, strikes: run.strikes };
});
route('GET', '/api/puzzles/stats', { auth: 'user' }, ({ user }) => {
  const a = q.get('SELECT COUNT(*) n, SUM(solved) s, AVG(ms) ms FROM puzzle_attempts WHERE user_id=?', user.id);
  const byKind = q.all('SELECT p.kind, COUNT(*) n, SUM(a.solved) s FROM puzzle_attempts a JOIN puzzles p ON p.id=a.puzzle_id WHERE a.user_id=? GROUP BY p.kind', user.id);
  const hist = q.all("SELECT rating, ts FROM rating_history WHERE user_id=? AND category='puzzle' ORDER BY ts DESC LIMIT 100", user.id).reverse();
  const best = q.all('SELECT mode, MAX(score) best, COUNT(*) runs FROM puzzle_runs WHERE user_id=? GROUP BY mode', user.id);
  const recent = q.all('SELECT puzzle_id, mode, solved, ts FROM puzzle_attempts WHERE user_id=? ORDER BY id DESC LIMIT 20', user.id);
  return { rating: Math.round(core.getRating(user.id, 'puzzle').rating), attempts: a.n, solved: a.s || 0, avgMs: Math.round(a.ms || 0), byKind, history: hist, best, recent, streak: streaks.get(user.id) || 0, totalPuzzles: q.get('SELECT COUNT(*) n FROM puzzles WHERE enabled=1').n };
});

// ---------------------------------------------------------------- lessons
route('GET', '/api/lessons', { auth: false }, ({ user }) => {
  const prog = user ? new Map(q.all('SELECT * FROM lesson_progress WHERE user_id=?', user.id).map((r) => [r.lesson_id, r])) : new Map();
  return { lessons: q.all('SELECT id,level,category,title,summary,minutes,steps FROM lessons WHERE published=1 ORDER BY sort').map((l) => ({ ...l, steps: JSON.parse(l.steps).length, completed: !!prog.get(l.id)?.completed, step: prog.get(l.id)?.step || 0 })) };
});
route('GET', '/api/lessons/:id', { auth: false }, ({ params, user }) => {
  const l = q.get('SELECT * FROM lessons WHERE id=? AND published=1', params.id); if (!l) throw new HttpError(404, 'Lesson not found');
  const pr = user ? q.get('SELECT * FROM lesson_progress WHERE user_id=? AND lesson_id=?', user.id, l.id) : null;
  return { lesson: { ...l, steps: JSON.parse(l.steps) }, progress: pr || null };
});
route('POST', '/api/lessons/:id/progress', { auth: 'user' }, ({ params, body, user }) => {
  const l = q.get('SELECT * FROM lessons WHERE id=?', params.id); if (!l) throw new HttpError(404, 'Lesson not found');
  const n = JSON.parse(l.steps).length; const step = vInt(body.step, { min: 0, max: n, field: 'Step' }); const done = body.completed && step >= n - 1 ? 1 : 0;
  q.run('INSERT INTO lesson_progress (user_id,lesson_id,step,completed,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(user_id,lesson_id) DO UPDATE SET step=MAX(step,excluded.step), completed=MAX(completed,excluded.completed), updated_at=excluded.updated_at', user.id, l.id, step, done, nowMs());
  if (done) { core.award(user.id, 'lesson-1'); const left = q.get("SELECT COUNT(*) n FROM lessons l WHERE level='beginner' AND published=1 AND NOT EXISTS (SELECT 1 FROM lesson_progress p WHERE p.lesson_id=l.id AND p.user_id=? AND p.completed=1)", user.id).n; if (!left) core.award(user.id, 'lesson-all-beginner'); }
  return { ok: true };
});

// ---------------------------------------------------------------- leaderboards
route('GET', '/api/leaderboard', { auth: false }, ({ query, user }) => {
  const cat = core.ALL_CATS.includes(query.cat) ? query.cat : 'blitz';
  const period = ['all', 'day', 'week', 'month'].includes(query.period) ? query.period : 'all';
  const scope = query.scope === 'friends' && user ? 'friends' : 'global';
  const since = nowMs() - { day: 864e5, week: 7 * 864e5, month: 30 * 864e5 }[period];
  const fr = scope === 'friends' ? `AND (u.id=${Number(user.id)} OR u.id IN (SELECT friend_id FROM friends WHERE user_id=${Number(user.id)} AND status='accepted'))` : '';
  let rows;
  if (period === 'all') rows = q.all(`SELECT u.id,u.username,u.avatar,u.country,r.rating,r.rd,r.games,r.wins,r.losses,r.draws FROM ratings r JOIN users u ON u.id=r.user_id WHERE r.category=? AND r.games>0 AND u.status!='banned' ${fr} ORDER BY r.rating DESC LIMIT 100`, cat);
  else rows = q.all(`SELECT u.id,u.username,u.avatar,u.country,r.rating,r.rd,r.games,r.wins,r.losses,r.draws, SUM(h.delta) gain, COUNT(*) played FROM rating_history h JOIN users u ON u.id=h.user_id JOIN ratings r ON r.user_id=u.id AND r.category=h.category WHERE h.category=? AND h.ts>? AND u.status!='banned' ${fr} GROUP BY u.id ORDER BY gain DESC LIMIT 100`, cat, since);
  return { cat, period, scope, rows: rows.map((r, i) => ({ rank: i + 1, id: r.id, username: r.username, avatar: avatarUrl(r), country: r.country, rating: Math.round(r.rating), provisional: r.rd > 110, games: r.games, wins: r.wins, losses: r.losses, draws: r.draws, gain: r.gain != null ? Math.round(r.gain) : undefined, played: r.played, online: hub.isOnline(r.id) })) };
});

// ---------------------------------------------------------------- friends / blocks / messages / reports
route('GET', '/api/friends', { auth: 'user' }, ({ user }) => {
  const rows = q.all('SELECT u.*, f.status, f.user_id requester FROM friends f JOIN users u ON u.id = CASE WHEN f.user_id=? THEN f.friend_id ELSE f.user_id END WHERE f.user_id=? OR f.friend_id=?', user.id, user.id, user.id);
  const unread = new Map(q.all('SELECT from_id, COUNT(*) n FROM messages WHERE to_id=? AND read=0 GROUP BY from_id', user.id).map((r) => [r.from_id, r.n]));
  return {
    friends: rows.filter((r) => r.status === 'accepted').map((r) => ({ ...pub(r), blitz: Math.round(core.getRating(r.id, 'blitz').rating), unread: unread.get(r.id) || 0, lastSeen: r.last_seen })),
    incoming: rows.filter((r) => r.status === 'pending' && r.requester !== user.id).map(pub), outgoing: rows.filter((r) => r.status === 'pending' && r.requester === user.id).map(pub),
    blocked: q.all('SELECT u.* FROM blocks b JOIN users u ON u.id=b.blocked_id WHERE b.user_id=?', user.id).map(pub),
  };
});
route('POST', '/api/friends/request', { auth: 'user', rl: ['freq', 30, 3600_000] }, ({ user, body }) => {
  active(user); const o = userByName(body.username);
  if (o.id === user.id) throw bad('You cannot friend yourself'); if (blockedEither(user.id, o.id)) throw bad('Unable to send request to this user');
  const ex = q.get('SELECT * FROM friends WHERE (user_id=? AND friend_id=?) OR (user_id=? AND friend_id=?)', user.id, o.id, o.id, user.id);
  if (ex?.status === 'accepted') throw bad('Already friends');
  if (ex && ex.user_id === o.id) { q.run("UPDATE friends SET status='accepted' WHERE user_id=? AND friend_id=?", o.id, user.id); core.award(user.id, 'first-friend'); core.award(o.id, 'first-friend'); return { status: 'accepted' }; }
  if (!ex) q.run("INSERT INTO friends (user_id,friend_id,status,created_at) VALUES (?,?,'pending',?)", user.id, o.id, nowMs());
  hub.sendUser(o.id, { t: 'friend_request', from: user.username });
  return { status: 'pending' };
});
route('POST', '/api/friends/accept', { auth: 'user' }, ({ user, body }) => {
  const o = userByName(body.username);
  const r = q.run("UPDATE friends SET status='accepted' WHERE user_id=? AND friend_id=? AND status='pending'", o.id, user.id);
  if (!Number(r.changes)) throw bad('No pending request from that user');
  core.award(user.id, 'first-friend'); core.award(o.id, 'first-friend'); hub.sendUser(o.id, { t: 'notice', text: `${user.username} accepted your friend request` });
  return { ok: true };
});
route('DELETE', '/api/friends/:name', { auth: 'user' }, ({ user, params }) => { const o = userByName(params.name); q.run('DELETE FROM friends WHERE (user_id=? AND friend_id=?) OR (user_id=? AND friend_id=?)', user.id, o.id, o.id, user.id); return { ok: true }; });
route('POST', '/api/blocks', { auth: 'user' }, ({ user, body }) => { const o = userByName(body.username); if (o.id === user.id) throw bad('You cannot block yourself'); q.run('INSERT OR IGNORE INTO blocks (user_id,blocked_id,created_at) VALUES (?,?,?)', user.id, o.id, nowMs()); q.run('DELETE FROM friends WHERE (user_id=? AND friend_id=?) OR (user_id=? AND friend_id=?)', user.id, o.id, o.id, user.id); return { ok: true }; });
route('DELETE', '/api/blocks/:name', { auth: 'user' }, ({ user, params }) => { q.run('DELETE FROM blocks WHERE user_id=? AND blocked_id=?', user.id, userByName(params.name).id); return { ok: true }; });
route('GET', '/api/messages/threads', { auth: 'user' }, ({ user }) => {
  const rows = q.all(`SELECT u.*, CASE WHEN m.body='' AND m.att_id IS NOT NULL THEN '📎 ' || COALESCE((SELECT name FROM attachments WHERE id=m.att_id),'file') ELSE m.body END body, m.ts, m.from_id, (SELECT COUNT(*) FROM messages x WHERE x.to_id=? AND x.from_id=u.id AND x.read=0) unread FROM messages m JOIN users u ON u.id = CASE WHEN m.from_id=? THEN m.to_id ELSE m.from_id END WHERE m.id IN (SELECT MAX(id) FROM messages WHERE club_id IS NULL AND game_id IS NULL AND (from_id=? OR to_id=?) GROUP BY CASE WHEN from_id=? THEN to_id ELSE from_id END) ORDER BY m.ts DESC`, user.id, user.id, user.id, user.id, user.id);
  return { threads: rows.map((r) => ({ user: pub(r), last: r.body, ts: r.ts, mine: r.from_id === user.id, unread: r.unread })) };
});
route('GET', '/api/messages/with/:name', { auth: 'user' }, ({ user, params }) => {
  const o = userByName(params.name);
  const rows = q.all('SELECT m.id,m.from_id,m.body,m.ts,a.id fid,a.name fname,a.mime fmime,a.size fsize FROM messages m LEFT JOIN attachments a ON a.id=m.att_id WHERE m.club_id IS NULL AND m.game_id IS NULL AND ((m.from_id=? AND m.to_id=?) OR (m.from_id=? AND m.to_id=?)) ORDER BY m.id DESC LIMIT 100', user.id, o.id, o.id, user.id).reverse();
  q.run('UPDATE messages SET read=1 WHERE to_id=? AND from_id=?', user.id, o.id);
  return { user: pub(o), messages: rows.map((m) => ({ id: m.id, mine: m.from_id === user.id, body: m.body, ts: m.ts, file: fileOut(m) })) };
});
route('POST', '/api/messages', { auth: 'user', rl: ['dm', 40, 60_000] }, ({ user, body }) => {
  active(user); const o = userByName(body.to); const text = S.cleanChat(vText(body.body || '', { min: body.file || body.gif ? 0 : 1, max: 500, field: 'Message' }));
  if (blockedEither(user.id, o.id)) throw new HttpError(403, 'You cannot message this user');
  if (text) { const ok = S.chatAllowed(user.id, text); if (!ok.ok) throw new HttpError(429, ok.reason); }
  const att = body.file ? takeFile(user, body.file, { to_user: o.id }) : body.gif ? gifFile(user, body.gif, { to_user: o.id }) : null;
  const id = Number(q.run('INSERT INTO messages (from_id,to_id,body,ts,att_id) VALUES (?,?,?,?,?)', user.id, o.id, text, nowMs(), att?.id || null).lastInsertRowid);
  hub.sendUser(o.id, { t: 'dm', from: user.username, body: text, ts: nowMs(), id, file: att ? fileOut({ fid: att.id, fname: att.name, fmime: att.mime, fsize: att.size }) : null });
  return { id, file: att ? fileOut({ fid: att.id, fname: att.name, fmime: att.mime, fsize: att.size }) : null };
});
// ---- custom titles and name styles (set by the owner)
const NAME_FX = ['none', 'glow', 'pulse', 'shimmer', 'rainbow', 'wave', 'flame'], TAG_FX = ['none', 'shine', 'pulse'];
let flairCache = null, flairAt = 0;
const flairMap = () => { if (!flairCache || Date.now() - flairAt > 60_000) { flairAt = Date.now(); flairCache = {}; for (const r of q.all('SELECT u.username, f.* FROM user_flair f JOIN users u ON u.id=f.user_id')) flairCache[r.username] = { tag: r.tag, tagColor: r.tag_color, nameColor: r.name_color, nameFx: r.name_fx, tagFx: r.tag_fx }; } return flairCache; };
const hex = (v, field, blankOk) => { const x = String(v ?? '').trim(); if (!x && blankOk) return ''; if (!/^#[0-9a-fA-F]{6}$/.test(x)) throw bad(field + ' must be a colour like #81b64c'); return x.toLowerCase(); };
route('GET', '/api/flair', {}, () => ({ flair: flairMap() }));
route('PUT', '/api/admin/flair/:username', { auth: 'user' }, ({ user, params, body }) => {
  needOwner(user); const t = userByName(params.username); guardTarget(user, t);
  const tag = String(body.tag ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 16);
  const nameColor = hex(body.nameColor, 'Name colour', true), tagColor = hex(body.tagColor || '#81b64c', 'Title colour', false);
  const nameFx = String(body.nameFx || 'none'), tagFx = String(body.tagFx || 'none'); if (!NAME_FX.includes(nameFx) || !TAG_FX.includes(tagFx)) throw bad('Unknown animation');
  if (!tag && !nameColor && nameFx === 'none') { q.run('DELETE FROM user_flair WHERE user_id=?', t.id); flairCache = null; audit(user, 'flair.clear', t.username); return { ok: true, flair: null }; }
  q.run('INSERT INTO user_flair (user_id,tag,tag_color,name_color,name_fx,tag_fx,updated_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET tag=excluded.tag, tag_color=excluded.tag_color, name_color=excluded.name_color, name_fx=excluded.name_fx, tag_fx=excluded.tag_fx, updated_at=excluded.updated_at', t.id, tag, tagColor, nameColor, nameFx, tagFx, nowMs());
  flairCache = null; audit(user, 'flair.set', t.username, `${tag} ${nameColor} ${nameFx}/${tagFx}`); hub.broadcast?.({ t: 'flair' }); return { ok: true, flair: flairMap()[t.username] };
});
// ---- files, images and GIFs in messages
const FILE_MAX = 5 * 1024 * 1024, FILE_QUOTA = 100 * 1024 * 1024, BLOCKED_EXT = /\.(exe|bat|cmd|com|scr|msi|vbs|vbe|ps1|jar|apk|dll|sh|app|pif|lnk|reg|hta|cpl)$/i;
const sniff = (b) => { if (b.length > 12 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png'; if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'; if (b.length > 6 && b.toString('latin1', 0, 4) === 'GIF8') return 'image/gif'; if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp'; return null; };
const fileOut = (r) => (r && r.fid ? { id: r.fid, name: r.fname, mime: r.fmime, size: r.fsize, image: r.fmime.startsWith('image/') } : null);
const cleanName = (n) => { let x = String(n || 'file').split(/[\\/]/).pop().replace(/[^\w.\- ()\[\]]+/g, '_').replace(/\s+/g, ' ').trim().replace(/^\.+/, ''); if (x.length > 80) { const e = x.match(/\.[A-Za-z0-9]{1,8}$/)?.[0] || ''; x = x.slice(0, 80 - e.length) + e; } return x || 'file'; };
function takeFile(user, id, dest) {
  const a = q.get('SELECT id,owner_id,to_user,to_group,name,mime,size,used FROM attachments WHERE id=?', String(id));
  if (!a || a.owner_id !== user.id || a.used || (dest.to_user ? a.to_user !== dest.to_user : a.to_group !== dest.to_group)) throw bad('That file is no longer available, attach it again');
  q.run('UPDATE attachments SET used=1 WHERE id=?', a.id); return a;
}
const GIF_DIR = new URL('../public/img/gifs/', import.meta.url);
let gifIds = null; const gifList = () => (gifIds ||= new Set(JSON.parse(fs.readFileSync(new URL('index.json', GIF_DIR), 'utf8')).map((g) => g.id)));
/** A built-in reaction GIF sent as a message: stored like any other file so the usual access rules apply. */
function gifFile(user, id, dest) {
  id = String(id); if (!gifList().has(id)) throw bad('Unknown GIF'); const data = fs.readFileSync(new URL(id + '.gif', GIF_DIR)); const aid = crypto.randomBytes(16).toString('hex');
  q.run('INSERT INTO attachments (id,owner_id,to_user,to_group,name,mime,size,data,used,ts) VALUES (?,?,?,?,?,?,?,?,1,?)', aid, user.id, dest.to_user ?? null, dest.to_group ?? null, id + '.gif', 'image/gif', data.length, data, nowMs());
  return { id: aid, name: id + '.gif', mime: 'image/gif', size: data.length };
}
route('POST', '/api/attachments', { auth: 'user', maxBody: 7_400_000, rl: ['upload', 30, 3600_000] }, ({ user, body }) => {
  active(user); const name = cleanName(body.name); if (BLOCKED_EXT.test(name)) throw bad('Programs and scripts cannot be sent here');
  if (typeof body.data !== 'string' || !body.data) throw bad('No file'); const buf = Buffer.from(body.data, 'base64'); if (!buf.length) throw bad('That file is empty'); if (buf.length > FILE_MAX) throw bad('Files can be up to 5 MB');
  let to_user = null, to_group = null;
  if (body.group != null) to_group = gOf(user, body.group).id; else { const o = userByName(body.to); if (blockedEither(user.id, o.id)) throw new HttpError(403, 'You cannot message this user'); to_user = o.id; }
  const used = q.get('SELECT COALESCE(SUM(size),0) n FROM attachments WHERE owner_id=?', user.id).n; if (used + buf.length > FILE_QUOTA) throw bad('You have used your 100 MB of file space. Ask a moderator to clear old files or send fewer.');
  const mime = sniff(buf) || 'application/octet-stream'; const id = crypto.randomBytes(16).toString('hex');
  q.run('DELETE FROM attachments WHERE owner_id=? AND used=0 AND ts<?', user.id, nowMs() - 3600_000);
  q.run('INSERT INTO attachments (id,owner_id,to_user,to_group,name,mime,size,data,used,ts) VALUES (?,?,?,?,?,?,?,?,0,?)', id, user.id, to_user, to_group, name, mime, buf.length, buf, nowMs());
  return { file: { id, name, mime, size: buf.length, image: mime.startsWith('image/') } };
});
route('GET', '/api/files/:id', { auth: 'user' }, ({ user, params }) => {
  const a = q.get('SELECT * FROM attachments WHERE id=?', params.id);
  const allowed = a && (a.owner_id === user.id || (a.used && ((a.to_user && a.to_user === user.id) || (a.to_group && gMember(a.to_group, user.id)))));
  if (!allowed) throw new HttpError(404, 'File not found');
  const img = a.mime.startsWith('image/'); // only sniffed raster images are ever shown inline; everything else downloads
  return { __raw: Buffer.from(a.data), type: img ? a.mime : 'application/octet-stream', cache: 'private, max-age=86400', ...(img ? { inline: true } : { filename: a.name.replace(/"/g, '') }) };
});
// ---- group chats (up to 20 people, owner adds and removes, anyone can leave)
const GROUP_MAX = 20, GROUPS_PER_USER = 20;
const gMember = (gid, uid) => q.get('SELECT * FROM chat_group_members WHERE group_id=? AND user_id=?', gid, uid);
const gOf = (user, id) => { const g = q.get('SELECT * FROM chat_groups WHERE id=?', Number(id)); if (!g || !gMember(g.id, user.id)) throw new HttpError(404, 'Group not found'); return g; };
const gMembers = (gid) => q.all('SELECT u.*, m.joined_at FROM chat_group_members m JOIN users u ON u.id=m.user_id WHERE m.group_id=? ORDER BY m.joined_at, u.id', gid);
const gNotify = (gid, msg, exceptId) => { for (const m of q.all('SELECT user_id FROM chat_group_members WHERE group_id=?', gid)) if (m.user_id !== exceptId) hub.sendUser(m.user_id, msg); };
const gName = (v) => S.cleanChat(vText(v, { min: 1, max: 40, field: 'Group name' }));
function gAdd(user, g, name) {
  const o = userByName(name); if (gMember(g.id, o.id)) return null;
  if (o.status !== 'active') throw bad(o.username + ' cannot join groups right now');
  if (blockedEither(user.id, o.id)) throw new HttpError(403, 'You cannot add ' + o.username);
  if (q.get('SELECT COUNT(*) n FROM chat_group_members WHERE group_id=?', g.id).n >= GROUP_MAX) throw bad('A group holds up to ' + GROUP_MAX + ' people');
  if (q.get('SELECT COUNT(*) n FROM chat_group_members WHERE user_id=?', o.id).n >= GROUPS_PER_USER) throw bad(o.username + ' is in too many groups');
  const last = q.get('SELECT COALESCE(MAX(id),0) m FROM chat_group_messages WHERE group_id=?', g.id).m;
  q.run('INSERT INTO chat_group_members (group_id,user_id,joined_at,last_read) VALUES (?,?,?,?)', g.id, o.id, nowMs(), last); return o;
}
function gSystem(gid, text) { const ts = nowMs(); const id = Number(q.run('INSERT INTO chat_group_messages (group_id,from_id,body,ts) VALUES (?,NULL,?,?)', gid, text, ts).lastInsertRowid); gNotify(gid, { t: 'gm', group: gid, from: null, body: text, ts, id }); }
route('GET', '/api/groups', { auth: 'user' }, ({ user }) => {
  const rows = q.all('SELECT g.*, m.last_read, (SELECT COUNT(*) FROM chat_group_members WHERE group_id=g.id) members FROM chat_groups g JOIN chat_group_members m ON m.group_id=g.id WHERE m.user_id=?', user.id);
  const out = rows.map((g) => { const last = q.get("SELECT CASE WHEN x.body='' AND x.att_id IS NOT NULL THEN '📎 ' || COALESCE((SELECT name FROM attachments WHERE id=x.att_id),'file') ELSE x.body END body, x.ts, u.username FROM chat_group_messages x LEFT JOIN users u ON u.id=x.from_id WHERE x.group_id=? ORDER BY x.id DESC LIMIT 1", g.id); const unread = q.get('SELECT COUNT(*) n FROM chat_group_messages WHERE group_id=? AND id>? AND (from_id IS NULL OR from_id<>?)', g.id, g.last_read, user.id).n; return { id: g.id, name: g.name, members: g.members, last: last?.body || '', lastFrom: last?.username || null, ts: last?.ts || g.created_at, unread }; });
  return { groups: out.sort((a, b) => b.ts - a.ts) };
});
route('POST', '/api/groups', { auth: 'user', rl: ['gcreate', 10, 3600_000] }, ({ user, body }) => {
  active(user); const name = gName(body.name);
  if (q.get('SELECT COUNT(*) n FROM chat_group_members WHERE user_id=?', user.id).n >= GROUPS_PER_USER) throw bad('You are in too many groups');
  const names = [...new Set((Array.isArray(body.members) ? body.members : []).map((x) => String(x).trim()).filter(Boolean))].slice(0, GROUP_MAX);
  const id = Number(q.run('INSERT INTO chat_groups (name,owner_id,created_at) VALUES (?,?,?)', name, user.id, nowMs()).lastInsertRowid);
  q.run('INSERT INTO chat_group_members (group_id,user_id,joined_at,last_read) VALUES (?,?,?,0)', id, user.id, nowMs());
  const g = q.get('SELECT * FROM chat_groups WHERE id=?', id); const added = [];
  try { for (const n of names) { if (n.toLowerCase() === user.username.toLowerCase()) continue; const o = gAdd(user, g, n); if (o) added.push(o); } } catch (e) { q.run('DELETE FROM chat_groups WHERE id=?', id); throw e; }
  for (const o of added) hub.sendUser(o.id, { t: 'gm', group: id, from: null, body: user.username + ' added you to ' + name, ts: nowMs(), id: 0 });
  return { id };
});
route('GET', '/api/groups/:id', { auth: 'user' }, ({ user, params }) => {
  const g = gOf(user, params.id); const rows = q.all('SELECT x.id, x.from_id, x.body, x.ts, u.username, a.id fid, a.name fname, a.mime fmime, a.size fsize FROM chat_group_messages x LEFT JOIN users u ON u.id=x.from_id LEFT JOIN attachments a ON a.id=x.att_id WHERE x.group_id=? AND x.ts >= ? ORDER BY x.id DESC LIMIT 100', g.id, gMember(g.id, user.id).joined_at).reverse();
  const maxId = rows.length ? rows[rows.length - 1].id : 0; q.run('UPDATE chat_group_members SET last_read=MAX(last_read,?) WHERE group_id=? AND user_id=?', maxId, g.id, user.id);
  return { group: { id: g.id, name: g.name, owner: g.owner_id === user.id, max: GROUP_MAX }, members: gMembers(g.id).map((u) => ({ ...pub(u), isOwner: u.id === g.owner_id })), messages: rows.map((m) => ({ id: m.id, mine: m.from_id === user.id, system: m.from_id == null, from: m.username, body: m.body, ts: m.ts, file: fileOut(m) })) };
});
route('POST', '/api/groups/:id/messages', { auth: 'user', rl: ['gmsg', 60, 60_000] }, ({ user, params, body }) => {
  active(user); const g = gOf(user, params.id); const text = S.cleanChat(vText(body.body || '', { min: body.file || body.gif ? 0 : 1, max: 500, field: 'Message' }));
  if (text) { const ok = S.chatAllowed(user.id, text); if (!ok.ok) throw new HttpError(429, ok.reason); }
  const att = body.file ? takeFile(user, body.file, { to_group: g.id }) : body.gif ? gifFile(user, body.gif, { to_group: g.id }) : null; const file = att ? fileOut({ fid: att.id, fname: att.name, fmime: att.mime, fsize: att.size }) : null;
  const ts = nowMs(); const id = Number(q.run('INSERT INTO chat_group_messages (group_id,from_id,body,ts,att_id) VALUES (?,?,?,?,?)', g.id, user.id, text, ts, att?.id || null).lastInsertRowid);
  q.run('UPDATE chat_group_members SET last_read=? WHERE group_id=? AND user_id=?', id, g.id, user.id);
  gNotify(g.id, { t: 'gm', group: g.id, name: g.name, from: user.username, body: text, ts, id, file }, user.id); return { id, file };
});
route('POST', '/api/groups/:id/members', { auth: 'user', rl: ['gadd', 30, 3600_000] }, ({ user, params, body }) => {
  active(user); const g = gOf(user, params.id); if (g.owner_id !== user.id) throw new HttpError(403, 'Only the group owner can add people');
  const o = gAdd(user, g, body.username); if (!o) throw bad('Already in the group'); gSystem(g.id, user.username + ' added ' + o.username); return { ok: true };
});
route('POST', '/api/groups/:id/kick', { auth: 'user' }, ({ user, params, body }) => {
  const g = gOf(user, params.id); if (g.owner_id !== user.id) throw new HttpError(403, 'Only the group owner can remove people');
  const o = userByName(body.username); if (o.id === user.id) throw bad('Use Leave to leave the group'); if (!gMember(g.id, o.id)) throw bad('Not in the group');
  q.run('DELETE FROM chat_group_members WHERE group_id=? AND user_id=?', g.id, o.id); hub.sendUser(o.id, { t: 'gm', group: g.id, from: null, body: 'You were removed from ' + g.name, ts: nowMs(), id: 0, removed: true }); gSystem(g.id, user.username + ' removed ' + o.username); return { ok: true };
});
route('POST', '/api/groups/:id/rename', { auth: 'user' }, ({ user, params, body }) => {
  const g = gOf(user, params.id); if (g.owner_id !== user.id) throw new HttpError(403, 'Only the group owner can rename it');
  const name = gName(body.name); q.run('UPDATE chat_groups SET name=? WHERE id=?', name, g.id); gSystem(g.id, user.username + ' renamed the group to ' + name); return { ok: true };
});
route('POST', '/api/groups/:id/leave', { auth: 'user' }, ({ user, params }) => {
  const g = gOf(user, params.id); q.run('DELETE FROM chat_group_members WHERE group_id=? AND user_id=?', g.id, user.id);
  const next = q.get('SELECT user_id FROM chat_group_members WHERE group_id=? ORDER BY joined_at, user_id LIMIT 1', g.id);
  if (!next) q.run('DELETE FROM chat_groups WHERE id=?', g.id);
  else { if (g.owner_id === user.id) { q.run('UPDATE chat_groups SET owner_id=? WHERE id=?', next.user_id, g.id); } gSystem(g.id, user.username + ' left'); }
  return { ok: true };
});
route('POST', '/api/reports', { auth: 'user', rl: ['report', 10, 3600_000] }, ({ user, body }) => {
  const o = userByName(body.username); if (o.id === user.id) throw bad('You cannot report yourself');
  const reason = ['cheating', 'abuse', 'spam', 'inappropriate-name', 'other'].includes(body.reason) ? body.reason : 'other';
  const id = Number(q.run('INSERT INTO reports (reporter_id,target_id,game_id,reason,details,created_at) VALUES (?,?,?,?,?,?)', user.id, o.id, body.gameId ? String(body.gameId).slice(0, 20) : null, reason, vText(body.details || '', { max: 500, field: 'Details' }), nowMs()).lastInsertRowid);
  return { id, message: 'Thanks — a moderator will review your report.' };
});

// ---------------------------------------------------------------- clubs
const clubRole = (cid, uid) => q.get('SELECT role FROM club_members WHERE club_id=? AND user_id=?', cid, uid)?.role || null;
route('GET', '/api/clubs', { auth: false }, ({ query, user }) => {
  const t = String(query.q || '').replace(/[%_\\]/g, '').slice(0, 30);
  const rows = q.all(`SELECT c.id,c.name,c.description,c.private,c.created_at,(SELECT COUNT(*) FROM club_members m WHERE m.club_id=c.id) members FROM clubs c WHERE (c.private=0 ${user ? 'OR c.id IN (SELECT club_id FROM club_members WHERE user_id=' + Number(user.id) + ')' : ''}) AND c.name LIKE ? ORDER BY members DESC LIMIT 50`, '%' + t + '%');
  return { clubs: rows, mine: user ? q.all('SELECT club_id FROM club_members WHERE user_id=?', user.id).map((r) => r.club_id) : [] };
});
route('POST', '/api/clubs', { auth: 'user', rl: ['club', 5, 86400_000] }, ({ user, body }) => {
  active(user); const name = vText(body.name, { min: 3, max: 40, field: 'Club name' }), description = vText(body.description || '', { max: 400, field: 'Description' });
  if (q.get('SELECT 1 FROM clubs WHERE name=?', name)) throw new HttpError(409, 'A club with that name already exists');
  const priv = body.private ? 1 : 0;
  const id = tx(() => { const id = Number(q.run('INSERT INTO clubs (name,description,owner_id,private,join_code,created_at) VALUES (?,?,?,?,?,?)', name, description, user.id, priv, priv ? crypto.randomBytes(4).toString('hex') : null, nowMs()).lastInsertRowid); q.run("INSERT INTO club_members (club_id,user_id,role,joined_at) VALUES (?,?,'owner',?)", id, user.id, nowMs()); return id; });
  core.award(user.id, 'join-club'); return { id };
});
route('GET', '/api/clubs/:id', { auth: false }, ({ params, user }) => {
  const c = q.get('SELECT * FROM clubs WHERE id=?', params.id); if (!c) throw new HttpError(404, 'Club not found');
  const role = user ? clubRole(c.id, user.id) : null; if (c.private && !role) throw new HttpError(404, 'Club not found');
  const members = q.all('SELECT u.*, m.role FROM club_members m JOIN users u ON u.id=m.user_id WHERE m.club_id=? ORDER BY CASE m.role WHEN \'owner\' THEN 0 WHEN \'admin\' THEN 1 ELSE 2 END, u.username LIMIT 200', c.id);
  return { club: { id: c.id, name: c.name, description: c.description, private: !!c.private, created_at: c.created_at, joinCode: role === 'owner' || role === 'admin' ? c.join_code : undefined }, role, members: members.map((m) => ({ ...pub(m), role: m.role })), tournaments: q.all('SELECT id,name,kind,status,start_ts,tc_initial,tc_inc FROM tournaments WHERE club_id=? ORDER BY start_ts DESC LIMIT 20', c.id) };
});
route('POST', '/api/clubs/:id/join', { auth: 'user' }, ({ params, user, body }) => {
  active(user); const c = q.get('SELECT * FROM clubs WHERE id=?', params.id); if (!c) throw new HttpError(404, 'Club not found');
  if (c.private && c.join_code !== String(body.code || '')) throw new HttpError(403, 'This club needs an invite code');
  q.run("INSERT OR IGNORE INTO club_members (club_id,user_id,role,joined_at) VALUES (?,?,'member',?)", c.id, user.id, nowMs()); core.award(user.id, 'join-club'); return { ok: true };
});
route('POST', '/api/clubs/:id/leave', { auth: 'user' }, ({ params, user }) => { const r = clubRole(params.id, user.id); if (r === 'owner') throw bad('Owners cannot leave — delete the club or transfer it first'); q.run('DELETE FROM club_members WHERE club_id=? AND user_id=?', params.id, user.id); return { ok: true }; });
route('POST', '/api/clubs/:id/kick', { auth: 'user' }, ({ params, user, body }) => { const r = clubRole(params.id, user.id); if (!['owner', 'admin'].includes(r)) throw new HttpError(403, 'Not allowed'); const o = userByName(body.username); if (clubRole(params.id, o.id) === 'owner') throw bad('Cannot remove the owner'); q.run('DELETE FROM club_members WHERE club_id=? AND user_id=?', params.id, o.id); return { ok: true }; });
route('POST', '/api/clubs/:id/promote', { auth: 'user' }, ({ params, user, body }) => { if (clubRole(params.id, user.id) !== 'owner') throw new HttpError(403, 'Only the owner can do that'); const o = userByName(body.username); q.run("UPDATE club_members SET role=? WHERE club_id=? AND user_id=? AND role!='owner'", body.admin === false ? 'member' : 'admin', params.id, o.id); return { ok: true }; });
route('DELETE', '/api/clubs/:id', { auth: 'user' }, ({ params, user }) => { if (clubRole(params.id, user.id) !== 'owner' && user.role !== 'admin') throw new HttpError(403, 'Only the owner can delete a club'); q.run('DELETE FROM clubs WHERE id=?', params.id); return { ok: true }; });
route('GET', '/api/clubs/:id/messages', { auth: 'user' }, ({ params, user }) => {
  if (!clubRole(params.id, user.id)) throw new HttpError(403, 'Members only');
  const rows = q.all('SELECT m.id,m.body,m.ts,u.username FROM messages m JOIN users u ON u.id=m.from_id WHERE m.club_id=? ORDER BY m.id DESC LIMIT 100', params.id).reverse();
  return { messages: rows };
});
route('POST', '/api/clubs/:id/messages', { auth: 'user', rl: ['clubmsg', 40, 60_000] }, ({ params, user, body }) => {
  active(user); if (!clubRole(params.id, user.id)) throw new HttpError(403, 'Members only');
  const text = S.cleanChat(vText(body.body, { min: 1, max: 400, field: 'Message' })); const ok = S.chatAllowed(user.id, text); if (!ok.ok) throw new HttpError(429, ok.reason);
  const ts = nowMs(); const id = Number(q.run('INSERT INTO messages (from_id,club_id,body,ts) VALUES (?,?,?,?)', user.id, params.id, text, ts).lastInsertRowid);
  for (const m of q.all('SELECT user_id FROM club_members WHERE club_id=? AND user_id!=?', params.id, user.id)) hub.sendUser(m.user_id, { t: 'club_msg', clubId: Number(params.id), from: user.username, body: text, ts, id });
  return { id };
});

// ---------------------------------------------------------------- tournaments
route('GET', '/api/tournaments', { auth: false }, ({ user }) => {
  const mine = user ? new Set(q.all('SELECT tournament_id FROM tournament_players WHERE user_id=? AND withdrawn=0', user.id).map((r) => r.tournament_id)) : new Set();
  const rows = q.all(`SELECT t.*, (SELECT COUNT(*) FROM tournament_players p WHERE p.tournament_id=t.id AND p.withdrawn=0) players, (SELECT username FROM users WHERE id=t.creator_id) creator FROM tournaments t WHERE (t.private=0 ${user ? 'OR t.creator_id=' + Number(user.id) + ' OR t.id IN (SELECT tournament_id FROM tournament_players WHERE user_id=' + Number(user.id) + ')' : ''}) AND (t.status IN ('scheduled','running') OR t.start_ts > ?) ORDER BY CASE t.status WHEN 'running' THEN 0 WHEN 'scheduled' THEN 1 ELSE 2 END, t.start_ts DESC LIMIT 60`, nowMs() - 14 * 864e5);
  return { tournaments: rows.map((t) => ({ id: t.id, name: t.name, kind: t.kind, status: t.status, start_ts: t.start_ts, end_ts: t.end_ts, tc: { initial: t.tc_initial, inc: t.tc_inc }, cat: t.category, rated: !!t.rated, rounds: t.rounds, durationMin: t.duration_min, players: t.players, private: !!t.private, club_id: t.club_id, creator: t.creator, joined: mine.has(t.id) })) };
});
route('POST', '/api/tournaments', { auth: 'user', rl: ['tcreate', 10, 3600_000] }, ({ user, body }) => {
  active(user); if (setting('paused', '')) throw new HttpError(503, setting('paused', ''));
  const name = vText(body.name, { min: 3, max: 60, field: 'Name' });
  try { const id = T.createTournament(user, { ...body, name, clubId: body.clubId ? Number(body.clubId) : null }); const t = q.get('SELECT * FROM tournaments WHERE id=?', id); if (!body.clubId || true) T.joinTournament(t, user, t.join_code); return { id, joinCode: t.join_code }; }
  catch (e) { throw e instanceof HttpError ? e : bad(e.message); }
});
route('GET', '/api/tournaments/:id', { auth: false }, ({ params, user }) => {
  const t = q.get('SELECT * FROM tournaments WHERE id=?', params.id); if (!t) throw new HttpError(404, 'Tournament not found');
  const joined = user ? q.get('SELECT * FROM tournament_players WHERE tournament_id=? AND user_id=?', t.id, user.id) : null;
  if (t.private && !joined && t.creator_id !== user?.id && user?.role !== 'admin') { /* visible by id to those with the link, but without code cannot join */ }
  const st = T.standings(t.id);
  const games = q.all(`SELECT tg.round, tg.game_id, tg.result, tg.white_id, tg.black_id, (SELECT username FROM users WHERE id=tg.white_id) white, (SELECT username FROM users WHERE id=tg.black_id) black, g.status FROM tournament_games tg LEFT JOIN games g ON g.id=tg.game_id WHERE tg.tournament_id=? ORDER BY tg.id DESC LIMIT 300`, t.id);
  const myGame = user ? games.find((g) => g.status === 'active' && (g.white_id === user.id || g.black_id === user.id)) : null;
  return { tournament: { id: t.id, name: t.name, kind: t.kind, status: t.status, start_ts: t.start_ts, end_ts: t.end_ts, tc: { initial: t.tc_initial, inc: t.tc_inc }, cat: t.category, rated: !!t.rated, rounds: t.rounds, currentRound: t.current_round, durationMin: t.duration_min, private: !!t.private, club_id: t.club_id, maxPlayers: t.max_players, joinCode: t.creator_id === user?.id ? t.join_code : undefined, creatorId: t.creator_id, serverNow: nowMs() }, standings: st.players, games, joined: !!joined && !joined.withdrawn, myGame: myGame?.game_id || null };
});
route('POST', '/api/tournaments/:id/join', { auth: 'user' }, ({ params, user, body }) => { active(user); const t = q.get('SELECT * FROM tournaments WHERE id=?', params.id); if (!t) throw new HttpError(404, 'Tournament not found'); try { T.joinTournament(t, user, String(body.code || '')); } catch (e) { throw bad(e.message); } return { ok: true }; });
route('POST', '/api/tournaments/:id/leave', { auth: 'user' }, ({ params, user }) => { const t = q.get('SELECT * FROM tournaments WHERE id=?', params.id); if (!t) throw new HttpError(404, 'Not found'); T.leaveTournament(t, user); return { ok: true }; });

// ---------------------------------------------------------------- admin / moderation
// Staff ranks, highest first: owner (the ROOKERY_ADMIN_USERNAME account), co-owner, admin, mod. A co-owner can do everything an admin can plus the owner tools,
// except the few things only the real owner may do (appoint or remove co-owners, exports, backups) and anything aimed at the owner.
const isCoOwner = (u) => !!u && u.role === 'coowner';
const isAdminRank = (u) => !!u && (u.role === 'admin' || u.role === 'coowner' || isOwner(u));
const needMod = (u) => { if (!(isAdminRank(u) || u.role === 'mod')) throw new HttpError(403, 'Moderators only'); };
const needAdmin = (u) => { if (!isAdminRank(u)) throw new HttpError(403, 'Administrators only'); };
// ---------------------------------------------------------------- owner tools (owner only, all logged in the audit log)
const needOwner = (u) => { if (!isOwner(u) && !isCoOwner(u)) throw new HttpError(403, 'Owner only'); };
// A co-owner cannot act on the owner or on another co-owner; only the owner can.
const guardTarget = (user, t) => { if (!isOwner(user) && t.id !== user.id && (isOwner(t) || t.role === 'coowner')) throw new HttpError(403, 'Only the owner can do that to the owner or a co-owner'); };
const needTrueOwner = (u) => { if (!isOwner(u)) throw new HttpError(403, 'Only the owner can do this'); };
const liveGame = (id) => { const g = G.live.get(String(id)); if (!g || g.status !== 'active') throw new HttpError(404, 'That game is not in progress'); return g; };
route('GET', '/api/owner/info', { auth: 'user' }, ({ user }) => {
  needOwner(user);
  return { build: BUILD, categories: core.ALL_CATS, achievements: q.all('SELECT id, name FROM achievements ORDER BY id'), games: [...G.live.values()].filter((g) => g.status === 'active').map((g) => ({ id: g.id, white: g.white.name, black: g.black.name, tc: g.tc, cat: g.cat, plies: g.ply, rated: !!g.rated, private: !!g.private, mode: g.variant || (g.chess.c960 ? 'chess960' : ''), spectators: g.spectators.size })) };
});
route('POST', '/api/owner/games/:id/result', { auth: 'user' }, ({ user, params, body }) => {
  needOwner(user); const g = liveGame(params.id); if (!['1-0', '0-1', '1/2-1/2'].includes(body.result)) throw bad('Invalid result');
  if (body.unrated) g.rated = false; // result stands, ratings do not move
  G.finish(g, body.result, 'adjudicated by the site owner'); audit(user, 'owner:result', g.id, body.result + (body.unrated ? ' (ratings unchanged)' : '')); return { ok: true };
});
route('POST', '/api/owner/games/:id/abort', { auth: 'user' }, ({ user, params }) => { needOwner(user); const g = liveGame(params.id); G.finish(g, '*', 'aborted'); audit(user, 'owner:abort', g.id); return { ok: true }; });
route('POST', '/api/owner/games/abort-all', { auth: 'user' }, ({ user }) => { needOwner(user); let n = 0; for (const g of [...G.live.values()]) if (g.status === 'active') { G.finish(g, '*', 'aborted'); n++; } audit(user, 'owner:abort-all', n + ' games'); return { ok: true, aborted: n }; });
route('POST', '/api/owner/users/:name/rating', { auth: 'user' }, ({ user, params, body }) => {
  needOwner(user); const t = userByName(params.name); guardTarget(user, t); const cat = String(body.category); if (!core.ALL_CATS.includes(cat)) throw bad('Unknown category');
  const r = Math.round(Number(body.rating)); if (!Number.isFinite(r) || r < 100 || r > 3500) throw bad('Rating must be between 100 and 3500');
  core.ensureRatings(t.id); q.run('UPDATE ratings SET rating=?, updated_at=? WHERE user_id=? AND category=?', r, nowMs(), t.id, cat); audit(user, 'owner:rating', t.username, cat + ' = ' + r); return { ok: true };
});
route('POST', '/api/owner/users/:name/achievements', { auth: 'user' }, ({ user, params, body }) => {
  needOwner(user); const t = userByName(params.name); guardTarget(user, t); let n = 0;
  if (body.all) { for (const a of q.all('SELECT id FROM achievements')) if (core.award(t.id, a.id)) n++; } else { if (!q.get('SELECT 1 FROM achievements WHERE id=?', String(body.id))) throw bad('Unknown achievement'); if (core.award(t.id, String(body.id))) n++; }
  audit(user, 'owner:achievements', t.username, body.all ? 'all' : body.id); return { ok: true, granted: n };
});
route('POST', '/api/owner/users/:name/kick', { auth: 'user' }, ({ user, params }) => {
  needOwner(user); const t = userByName(params.name); guardTarget(user, t); if (t.id === user.id) throw bad('Not yourself'); q.run('DELETE FROM sessions WHERE user_id=?', t.id);
  let n = 0; for (const ws of hub.all) if (ws.user && ws.user.id === t.id) { try { ws.close(4000, 'signed out by the owner'); } catch {} n++; } audit(user, 'owner:kick', t.username); return { ok: true, connections: n };
});
const MODE_IDS = ['chess960', 'koth', '3check', 'anti', 'zh', 'race', 'horde', 'team'];
function modesToday(since) {
  const out = {}; for (const r of q.all("SELECT variant v, COUNT(*) n FROM games WHERE variant IS NOT NULL AND created_at>? GROUP BY variant", since)) out[r.v] = r.n;
  out.chess960 = q.get("SELECT COUNT(*) n FROM games WHERE ai_level IS NULL AND variant IS NULL AND created_at>? AND start_fen NOT LIKE 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR %'", since).n;
  return out;
}
route('POST', '/api/owner/mail-test', { auth: 'user' }, async ({ user }) => {
  needTrueOwner(user); const to = setting('supportEmail', 'rookerysupport@gmail.com');
  const sent = await sendMail(to, 'Rookery test email', 'This is a test email from your Rookery owner panel. If you can read it, password-reset and notification emails are being delivered.');
  audit(user, 'owner:mail-test', '', `${mailMode()} ${sent ? 'sent' : 'not sent'}`); return { mode: mailMode(), sent, to, error: sent ? '' : lastMailError };
});
route('GET', '/api/owner/stats', { auth: 'user' }, ({ user }) => {
  needOwner(user); const c = (sql, ...a) => q.get(sql, ...a).n; const day = nowMs() - 864e5; let dbSize = 0; try { dbSize = fs.statSync(DB_PATH).size; } catch {}
  return { paused: setting('paused', ''), build: BUILD, uptimeMin: Math.round((nowMs() - startedAt) / 60000), online: hub.onlineIds().length, connections: hub.all.size, liveGames: G.stats().live, team: TEAM.stats(), seeks: G.stats().seeks, users: c('SELECT COUNT(*) n FROM users'), newToday: c('SELECT COUNT(*) n FROM users WHERE created_at>?', day), gamesToday: c("SELECT COUNT(*) n FROM games WHERE status='finished' AND created_at>?", day), dbKB: Math.round(dbSize / 1024), backup: { enabled: backup.status.enabled, last: backup.status.lastBackupAt, error: backup.status.lastError }, pinned: setting('pinned'), support: setting('supportEmail', 'rookerysupport@gmail.com'), signupsOpen: setting('signups', 'open') === 'open', swears: setting('swears', 'off') === 'on', badwords: setting('badwords', ''), mail: mailMode(), modesOff: setting('modesOff', '').split(',').filter(Boolean), modesToday: modesToday(day) };
});
route('POST', '/api/owner/settings', { auth: 'user' }, ({ user, body }) => {
  needOwner(user);
  if (typeof body.pinned === 'string') { const t = body.pinned.trim() ? vText(body.pinned, { min: 1, max: 200, field: 'Pinned message' }) : ''; setSetting('pinned', t); audit(user, 'owner:pinned', '', t || '(cleared)'); }
  if (typeof body.supportEmail === 'string') { const m = S.vEmail(body.supportEmail.trim()) || 'rookerysupport@gmail.com'; setSetting('supportEmail', m); audit(user, 'owner:support-email', '', m); }
  if (Array.isArray(body.modesOff)) { const list = [...new Set(body.modesOff.filter((v) => MODE_IDS.includes(v)))]; setSetting('modesOff', list.join(',')); applyModes(); audit(user, 'owner:modes-off', '', list.join(',') || '(all on)'); }
  if (typeof body.swears === 'boolean') { setSetting('swears', body.swears ? 'on' : 'off'); audit(user, 'owner:swear-filter', '', body.swears ? 'on' : 'off'); }
  if (typeof body.badwords === 'string') { setSetting('badwords', body.badwords.slice(0, 2000)); audit(user, 'owner:badwords', '', 'updated'); }
  applyFilter();
  if (typeof body.signupsOpen === 'boolean') { setSetting('signups', body.signupsOpen ? 'open' : 'closed'); audit(user, 'owner:signups', '', body.signupsOpen ? 'open' : 'closed'); }
  return { ok: true };
});
route('GET', '/api/owner/users/:name', { auth: 'user' }, ({ user, params }) => {
  needOwner(user); const t = userByName(params.name); core.ensureRatings(t.id);
  return { id: t.id, username: t.username, email: t.email, role: t.role, owner: isOwner(t), status: t.status, reason: t.status_reason, created_at: t.created_at, last_seen: t.last_seen, online: hub.isOnline(t.id), games: q.get("SELECT COUNT(*) n FROM games WHERE (white_id=? OR black_id=?) AND status='finished'", t.id, t.id).n, ratings: core.ratingsOf(t.id).map((r) => ({ category: r.category, rating: Math.round(r.rating), games: r.games })) };
});
route('POST', '/api/owner/users/:name/reset-ratings', { auth: 'user' }, ({ user, params }) => { needOwner(user); const t = userByName(params.name); guardTarget(user, t); core.ensureRatings(t.id); q.run('UPDATE ratings SET rating=1500, rd=350, updated_at=? WHERE user_id=?', nowMs(), t.id); audit(user, 'owner:reset-ratings', t.username); return { ok: true }; });
route('POST', '/api/owner/users/:name/rename', { auth: 'user' }, ({ user, params, body }) => {
  needOwner(user); const t = userByName(params.name); guardTarget(user, t); const n = S.vUsername(body.username); if (isOwner(t)) throw bad('The owner account cannot be renamed here');
  if (q.get('SELECT 1 FROM users WHERE username=? AND id<>?', n, t.id)) throw new HttpError(409, 'That username is taken'); q.run('UPDATE users SET username=? WHERE id=?', n, t.id); audit(user, 'owner:rename', t.username, '-> ' + n); return { ok: true, username: n };
});
route('POST', '/api/owner/seeks/clear', { auth: 'user' }, ({ user }) => { needOwner(user); const n = G.clearSeeks(); audit(user, 'owner:clear-seeks', n + ' seeks'); return { ok: true, cleared: n }; });
route('POST', '/api/owner/broadcast', { auth: 'user' }, ({ user, body }) => { needOwner(user); const text = vText(body.text, { min: 1, max: 200, field: 'Message' }); hub.broadcast({ t: 'announce', text }); audit(user, 'owner:broadcast', '', text); return { ok: true }; });
route('POST', '/api/owner/refresh-all', { auth: 'user' }, ({ user }) => { needOwner(user); hub.broadcast({ t: 'announce', refresh: true, text: '' }); audit(user, 'owner:refresh-all', ''); return { ok: true, online: hub.onlineIds().length }; });
route('POST', '/api/owner/backup-now', { auth: 'user' }, async ({ user }) => { needTrueOwner(user); if (!backup.enabled) throw bad('Backups are not configured'); const done = await backup.snapshot(db, DB_PATH, true); return { ok: done, lastBackupAt: backup.status.lastBackupAt, error: backup.status.lastError }; });

// ---- more owner tools: maintenance pause, who is online, recent sign-ups, private notes, CSV exports (all owner-only and logged)
route('POST', '/api/owner/maintenance', { auth: 'user' }, ({ user, body }) => {
  needOwner(user); const on = !!body.paused; const msg = on ? vText(body.message || 'Rookery is paused for maintenance. Games in progress can finish; new games will be back soon.', { min: 1, max: 200, field: 'Message' }) : '';
  setSetting('paused', msg); G.setPaused(msg); audit(user, on ? 'owner:pause' : 'owner:resume', '', msg);
  if (on) hub.broadcast({ t: 'announce', text: msg }); return { ok: true, paused: msg };
});
route('GET', '/api/owner/online', { auth: 'user' }, ({ user }) => {
  needOwner(user); const ids = hub.onlineIds(); const rows = ids.length ? q.all(`SELECT id, username, role FROM users WHERE id IN (${ids.map(() => '?').join(',')}) ORDER BY username COLLATE NOCASE LIMIT 200`, ...ids) : [];
  return { count: ids.length, users: rows.map((u) => ({ ...u, inGame: !!G.activeGameOf(u.id) })) };
});
route('GET', '/api/owner/signups', { auth: 'user' }, ({ user }) => {
  needOwner(user); return { users: q.all("SELECT u.id, u.username, u.created_at, u.status, (SELECT COUNT(*) FROM games g WHERE g.white_id=u.id OR g.black_id=u.id) games FROM users u ORDER BY u.created_at DESC LIMIT 15") };
});
route('GET', '/api/owner/notes/:name', { auth: 'user' }, ({ user, params }) => { needOwner(user); const t = userByName(params.name); return { note: setting('note:' + t.id, '') }; });
route('POST', '/api/owner/notes/:name', { auth: 'user' }, ({ user, params, body }) => {
  needOwner(user); const t = userByName(params.name); guardTarget(user, t); const note = String(body.note ?? '').slice(0, 1000);
  if (note.trim()) setSetting('note:' + t.id, note); else q.run('DELETE FROM settings WHERE key=?', 'note:' + t.id);
  audit(user, 'owner:note', t.username, note.trim() ? 'saved' : 'cleared'); return { ok: true };
});
const csvCell = (v) => { let t = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
const toCsv = (cols, rows) => [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n') + '\n';
const iso = (t) => (t ? new Date(Number(t)).toISOString() : '');
route('GET', '/api/owner/export/:kind', { auth: 'user' }, ({ user, params }) => {
  needTrueOwner(user); const kind = params.kind; let csv;
  if (kind === 'users') csv = toCsv(['id', 'username', 'email', 'role', 'status', 'created', 'last_seen'], q.all('SELECT id,username,email,role,status,created_at,last_seen FROM users ORDER BY id').map((u) => ({ ...u, created: iso(u.created_at), last_seen: iso(u.last_seen) })));
  else if (kind === 'audit') csv = toCsv(['when', 'actor', 'action', 'target', 'detail'], q.all('SELECT a.*, (SELECT username FROM users WHERE id=a.actor_id) actor FROM audit_log a ORDER BY id DESC LIMIT 5000').map((a) => ({ when: iso(a.ts), actor: a.actor, action: a.action, target: a.target, detail: a.detail })));
  else if (kind === 'games') csv = toCsv(['id', 'created', 'white', 'black', 'variant', 'result', 'reason', 'rated'], q.all("SELECT g.id, g.created_at, g.variant, g.result, g.reason, g.rated, g.white_name white, g.black_name black FROM games g WHERE g.status='finished' ORDER BY g.created_at DESC LIMIT 5000").map((g) => ({ ...g, created: iso(g.created_at) })));
  else throw new HttpError(404, 'Unknown export');
  audit(user, 'owner:export', kind, csv.split('\n').length - 2 + ' rows'); return { csv, filename: `rookery-${kind}-${new Date().toISOString().slice(0, 10)}.csv` };
});

route('GET', '/api/admin/stats', { auth: 'user' }, ({ user }) => {
  needMod(user); const day = nowMs() - 864e5;
  const c = (sql, ...a) => q.get(sql, ...a).n;
  return {
    users: c('SELECT COUNT(*) n FROM users'), newToday: c('SELECT COUNT(*) n FROM users WHERE created_at>?', day), activeToday: c('SELECT COUNT(*) n FROM users WHERE last_seen>?', day), online: hub.onlineIds().length,
    games: c("SELECT COUNT(*) n FROM games WHERE status='finished'"), gamesToday: c("SELECT COUNT(*) n FROM games WHERE status='finished' AND created_at>?", day), live: G.stats(),
    puzzles: c('SELECT COUNT(*) n FROM puzzles'), puzzleAttempts: c('SELECT COUNT(*) n FROM puzzle_attempts'), lessons: c('SELECT COUNT(*) n FROM lessons'), clubs: c('SELECT COUNT(*) n FROM clubs'),
    tournaments: c("SELECT COUNT(*) n FROM tournaments WHERE status IN ('scheduled','running')"), openReports: c("SELECT COUNT(*) n FROM reports WHERE status='open'"), openFlags: c('SELECT COUNT(*) n FROM fair_play_flags WHERE reviewed=0'),
    signups: q.all("SELECT strftime('%Y-%m-%d', created_at/1000, 'unixepoch') d, COUNT(*) n FROM users WHERE created_at>? GROUP BY d ORDER BY d", nowMs() - 14 * 864e5), gamesPerDay: q.all("SELECT strftime('%Y-%m-%d', created_at/1000, 'unixepoch') d, COUNT(*) n FROM games WHERE created_at>? GROUP BY d ORDER BY d", nowMs() - 14 * 864e5),
  };
});
route('GET', '/api/admin/health', { auth: 'user' }, ({ user }) => {
  needMod(user); const m = process.memoryUsage();
  let dbSize = 0; try { dbSize = fs.statSync(DB_PATH).size; } catch {}
  return { uptimeSec: Math.round((nowMs() - startedAt) / 1000), node: process.version, rssMB: Math.round(m.rss / 1048576), heapMB: Math.round(m.heapUsed / 1048576), wsConnections: hub.all.size, onlineUsers: hub.onlineIds().length, games: G.stats(), dbSizeMB: Math.round(dbSize / 1048576 * 100) / 100, eventLoopLagMs: globalThis.__lag || 0, time: nowMs() };
});
route('GET', '/api/admin/users', { auth: 'user' }, ({ user, query }) => {
  needMod(user); const t = String(query.q || '').replace(/[%_\\]/g, '');
  return { users: q.all("SELECT id,username,email,role,status,suspended_until,status_reason,created_at,last_seen,fair_flags FROM users WHERE username LIKE ? OR email LIKE ? ORDER BY created_at DESC LIMIT 100", '%' + t + '%', '%' + t + '%').map((u) => ({ ...u, owner: isOwner(u), badges: badgesOf(u.id) })) };
});
route('POST', '/api/admin/users/:id/status', { auth: 'user' }, ({ user, params, body }) => {
  needMod(user); const t = q.get('SELECT * FROM users WHERE id=?', params.id); if (!t) throw new HttpError(404, 'User not found');
  if (isOwner(t)) throw new HttpError(403, 'The owner cannot be moderated');
  if (t.role === 'coowner' && !isOwner(user)) throw new HttpError(403, 'Only the owner can moderate a co-owner');
  if (t.role === 'admin' && !isAdminRank(user)) throw new HttpError(403, 'Cannot moderate administrators'); if (t.id === user.id) throw bad('You cannot moderate yourself');
  const status = ['active', 'suspended', 'banned'].includes(body.status) ? body.status : null; if (!status) throw bad('Invalid status');
  const until = status === 'suspended' ? nowMs() + Math.min(365, Math.max(0.01, Number(body.days) || 1)) * 864e5 : null;
  q.run('UPDATE users SET status=?, suspended_until=?, status_reason=? WHERE id=?', status, until, vText(body.reason || '', { max: 200, field: 'Reason' }), t.id);
  if (status !== 'active') q.run('DELETE FROM sessions WHERE user_id=?', t.id);
  audit(user, 'status:' + status, t.username, body.reason); return { ok: true };
});
route('POST', '/api/admin/users/:id/role', { auth: 'user' }, ({ user, params, body }) => {
  needAdmin(user); if (!['user', 'mod', 'admin', 'coowner'].includes(body.role)) throw bad('Invalid role'); if (Number(params.id) === user.id) throw bad('Cannot change your own role');
  const t = q.get('SELECT * FROM users WHERE id=?', params.id); if (!t) throw new HttpError(404, 'No such user'); if (isOwner(t)) throw new HttpError(403, 'The owner\'s role cannot be changed');
  if ((body.role === 'coowner' || t.role === 'coowner') && !isOwner(user)) throw new HttpError(403, 'Only the owner can appoint or remove a co-owner');
  q.run('UPDATE users SET role=? WHERE id=?', body.role, t.id); audit(user, 'role:' + body.role, t.username); return { ok: true };
});
route('POST', '/api/admin/users/:id/badges', { auth: 'user' }, ({ user, params, body }) => {
  needAdmin(user); const id = Number(params.id), badge = String(body.badge || '');
  if (!BADGE_IDS.has(badge)) throw bad('Unknown badge'); const t = q.get('SELECT id, username FROM users WHERE id=?', id); if (!t) throw new HttpError(404, 'No such user');
  if (body.on) q.run('INSERT OR IGNORE INTO user_badges (user_id, badge, granted_by, ts) VALUES (?,?,?,?)', id, badge, user.id, nowMs()); else q.run('DELETE FROM user_badges WHERE user_id=? AND badge=?', id, badge);
  loadBadges(); audit(user, body.on ? 'badge:give' : 'badge:remove', t.username, badge); return { badges: badgesOf(id) };
});
route('POST', '/api/admin/users/:id/reset-link', { auth: 'user' }, ({ user, params, origin }) => { needAdmin(user); if (isOwner(q.get('SELECT username FROM users WHERE id=?', params.id)) && !isOwner(user)) throw new HttpError(403, 'Only the owner can reset the owner\'s password'); const tok = S.randToken(24); q.run('INSERT INTO reset_tokens (token_hash,user_id,expires_at) VALUES (?,?,?)', S.sha256(tok), params.id, nowMs() + 3600_000); audit(user, 'reset-link', params.id); return { link: `${origin}/#/reset/${tok}` }; });
route('GET', '/api/admin/reports', { auth: 'user' }, ({ user, query }) => { needMod(user); const st = ['open', 'actioned', 'dismissed'].includes(query.status) ? query.status : 'open'; return { reports: q.all('SELECT r.*, (SELECT username FROM users WHERE id=r.reporter_id) reporter, (SELECT username FROM users WHERE id=r.target_id) target FROM reports r WHERE status=? ORDER BY created_at DESC LIMIT 100', st) }; });
route('POST', '/api/admin/reports/:id/resolve', { auth: 'user' }, ({ user, params, body }) => {
  needMod(user); const r = q.get('SELECT * FROM reports WHERE id=?', params.id); if (!r) throw new HttpError(404, 'Report not found');
  const action = ['dismiss', 'warn', 'suspend', 'ban'].includes(body.action) ? body.action : 'dismiss';
  if (action === 'suspend' || action === 'ban') { const t = q.get('SELECT * FROM users WHERE id=?', r.target_id); if (isOwner(t)) throw new HttpError(403, 'The owner cannot be moderated'); if (t.role === 'admin') throw new HttpError(403, 'Cannot moderate administrators'); q.run('UPDATE users SET status=?, suspended_until=?, status_reason=? WHERE id=?', action === 'ban' ? 'banned' : 'suspended', action === 'suspend' ? nowMs() + (Number(body.days) || 3) * 864e5 : null, 'Report #' + r.id + ': ' + r.reason, t.id); q.run('DELETE FROM sessions WHERE user_id=?', t.id); }
  if (action === 'warn') hub.sendUser(r.target_id, { t: 'notice', text: 'A moderator has warned you about your conduct. Please play fair and be respectful.' });
  q.run('UPDATE reports SET status=?, resolved_by=?, note=?, resolved_at=? WHERE id=?', action === 'dismiss' ? 'dismissed' : 'actioned', user.id, vText(body.note || '', { max: 300, field: 'Note' }), nowMs(), r.id);
  audit(user, 'report:' + action, r.id); return { ok: true };
});
route('GET', '/api/admin/flags', { auth: 'user' }, ({ user }) => { needMod(user); return { flags: q.all('SELECT f.*, u.username FROM fair_play_flags f JOIN users u ON u.id=f.user_id ORDER BY reviewed, ts DESC LIMIT 100') }; });
route('POST', '/api/admin/flags/:id/review', { auth: 'user' }, ({ user, params }) => { needMod(user); q.run('UPDATE fair_play_flags SET reviewed=1 WHERE id=?', params.id); return { ok: true }; });
route('GET', '/api/admin/tournaments', { auth: 'user' }, ({ user }) => { needMod(user); return { tournaments: q.all('SELECT t.*, (SELECT COUNT(*) FROM tournament_players p WHERE p.tournament_id=t.id) players FROM tournaments t ORDER BY start_ts DESC LIMIT 100') }; });
route('POST', '/api/admin/tournaments/:id/cancel', { auth: 'user' }, ({ user, params }) => { needMod(user); q.run("UPDATE tournaments SET status='cancelled' WHERE id=? AND status IN ('scheduled','running')", params.id); audit(user, 'tournament-cancel', params.id); return { ok: true }; });
route('GET', '/api/admin/puzzles', { auth: 'user' }, ({ user, query }) => { needAdmin(user); return { puzzles: q.all('SELECT id,fen,kind,rating,mate,enabled,plays,solved,themes FROM puzzles ORDER BY rowid DESC LIMIT ? OFFSET ?', Math.min(200, Number(query.limit) || 50), Number(query.offset) || 0), total: q.get('SELECT COUNT(*) n FROM puzzles').n }; });
route('POST', '/api/admin/puzzles', { auth: 'user' }, ({ user, body }) => {
  needAdmin(user);
  const p = { id: 'u' + crypto.randomBytes(4).toString('hex'), fen: String(body.fen || ''), kind: ['mate', 'tactic', 'endgame', 'opening'].includes(body.kind) ? body.kind : 'tactic', solution: (Array.isArray(body.solution) ? body.solution : String(body.solution || '').split(/\s+/)).filter(Boolean).map(String), mate: body.mate ? Number(body.mate) : null, rating: Math.max(400, Math.min(3000, Number(body.rating) || 1500)), explanation: vText(body.explanation || '', { max: 600, field: 'Explanation' }), themes: [] };
  if (!p.solution.length) throw bad('Solution moves required (UCI, e.g. e2e4 e7e5)');
  const err = verifyPuzzle(p); if (err) throw bad('Puzzle failed verification: ' + err);
  q.run('INSERT INTO puzzles (id,fen,kind,solution,solutions,themes,rating,mate,explanation) VALUES (?,?,?,?,?,?,?,?,?)', p.id, p.fen, p.kind, JSON.stringify(p.solution), JSON.stringify([p.solution[0]]), JSON.stringify([p.kind]), p.rating, p.mate, p.explanation);
  audit(user, 'puzzle-add', p.id); return { id: p.id };
});
route('POST', '/api/admin/puzzles/:id/toggle', { auth: 'user' }, ({ user, params }) => { needAdmin(user); q.run('UPDATE puzzles SET enabled=1-enabled WHERE id=?', params.id); return { ok: true }; });
route('DELETE', '/api/admin/puzzles/:id', { auth: 'user' }, ({ user, params }) => { needAdmin(user); q.run('DELETE FROM puzzles WHERE id=?', params.id); audit(user, 'puzzle-delete', params.id); return { ok: true }; });
route('GET', '/api/admin/lessons', { auth: 'user' }, ({ user }) => { needAdmin(user); return { lessons: q.all('SELECT id,level,category,title,summary,minutes,published,sort,steps FROM lessons ORDER BY sort').map((l) => ({ ...l, steps: JSON.parse(l.steps) })) }; });
route('PUT', '/api/admin/lessons/:id', { auth: 'user', maxBody: 400_000 }, ({ user, params, body }) => {
  needAdmin(user); const l = q.get('SELECT * FROM lessons WHERE id=?', params.id); if (!l) throw new HttpError(404, 'Lesson not found');
  const steps = body.steps ?? JSON.parse(l.steps); if (!Array.isArray(steps) || !steps.length) throw bad('Steps must be a non-empty array');
  q.run('UPDATE lessons SET title=?, summary=?, level=?, category=?, minutes=?, published=?, steps=? WHERE id=?', vText(body.title ?? l.title, { min: 1, max: 100, field: 'Title' }), vText(body.summary ?? l.summary, { max: 300, field: 'Summary' }), body.level ?? l.level, body.category ?? l.category, vInt(body.minutes ?? l.minutes, { min: 1, max: 120 }), body.published === false ? 0 : 1, JSON.stringify(steps), l.id);
  audit(user, 'lesson-edit', l.id); return { ok: true };
});
route('GET', '/api/admin/audit', { auth: 'user' }, ({ user, query }) => {
  needAdmin(user); const action = String(query?.action || '').slice(0, 40), text = String(query?.q || '').slice(0, 60), limit = Math.min(500, Math.max(10, Number(query?.limit) || 100));
  const where = [], args = []; if (action) { where.push('a.action LIKE ?'); args.push(action + '%'); }
  if (text) { where.push('(a.target LIKE ? OR a.detail LIKE ? OR (SELECT username FROM users WHERE id=a.actor_id) LIKE ?)'); args.push(`%${text}%`, `%${text}%`, `%${text}%`); }
  return { log: q.all(`SELECT a.*, (SELECT username FROM users WHERE id=a.actor_id) actor FROM audit_log a ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT ${limit}`, ...args),
    actions: q.all("SELECT DISTINCT substr(action, 1, instr(action || ':', ':') - 1) a FROM audit_log ORDER BY a").map((r) => r.a) };
});
route('GET', '/api/admin/badge-holders', { auth: 'user' }, ({ user }) => {
  needAdmin(user); const rows = q.all('SELECT b.badge, b.ts, u.id, u.username FROM user_badges b JOIN users u ON u.id=b.user_id ORDER BY b.ts DESC');
  const by = {}; for (const r of rows) (by[r.badge] ||= []).push({ id: r.id, username: r.username, ts: r.ts }); return { holders: by, total: rows.length, people: new Set(rows.map((r) => r.id)).size };
});
