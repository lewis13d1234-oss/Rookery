// End-to-end test: starts a real server on a temp database and plays through two real WebSocket clients.
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import WebSocket from 'ws';

const PORT = 3200 + Math.floor(Math.random() * 500);
const DB = path.join(os.tmpdir(), `rk-e2e-${process.pid}.db`);
const base = `http://127.0.0.1:${PORT}`;
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.js'], { env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', ROOKERY_DB: DB, ROOKERY_ADMIN_USERNAME: 'alice' }, stdio: ['ignore', 'pipe', 'inherit'] });
let passed = 0, failed = 0;
const ok = (c, name) => { if (c) { passed++; console.log('PASS', name); } else { failed++; console.log('FAIL', name); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Client {
  constructor(name) { this.name = name; this.cookie = ''; this.msgs = []; }
  async api(method, url, body, raw) {
    const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', 'x-rookery': '1', cookie: this.cookie }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) this.cookie = sc.split(';')[0];
    const j = raw ? await r.text() : await r.json().catch(() => ({}));
    return { status: r.status, ...(raw ? { text: j } : j) };
  }
  connect() { return new Promise((res) => { this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: { cookie: this.cookie, origin: base } }); this.ws.on('message', (d) => { const m = JSON.parse(d); this.msgs.push(m); }); this.ws.on('open', () => setTimeout(res, 100)); }); }
  send(m) { this.ws.send(JSON.stringify(m)); }
  async wait(pred, ms = 5000) { const t = Date.now(); for (;;) { const m = this.msgs.find(pred); if (m) { this.msgs.splice(this.msgs.indexOf(m), 1); return m; } if (Date.now() - t > ms) throw new Error(this.name + ' timeout waiting for message'); await sleep(20); } }
}

try {
  for (let i = 0; i < 50; i++) { try { await fetch(base + '/api/config'); break; } catch { await sleep(100); } }
  const A = new Client('alice'), B = new Client('bob'), C = new Client('carol');

  // --- security basics
  let r = await fetch(base + '/api/auth/register', { method: 'POST', body: '{}' }); ok(r.status === 403, 'POST without CSRF header is rejected');
  r = await A.api('POST', '/api/auth/register', { username: 'a', password: 'x' }); ok(r.status === 400, 'invalid registration rejected');
  r = await A.api('POST', '/api/auth/register', { username: 'alice', password: 'correct horse battery', email: 'alice@example.com' });
  ok(r.status === 200 && r.user.username === 'alice' && r.recoveryCode, 'register returns user + recovery code');
  ok(r.user.role === 'admin', 'first user becomes admin');
  const recovery = r.recoveryCode;
  r = await A.api('POST', '/api/auth/register', { username: 'ALICE', password: 'correct horse battery' }); ok(r.status === 409, 'usernames are unique case-insensitively');
  await B.api('POST', '/api/auth/register', { username: 'bob', password: 'hunter2hunter2' });
  await C.api('POST', '/api/auth/register', { username: 'carol', password: 'swordfish123' });
  r = await B.api('GET', '/api/admin/stats'); ok(r.status === 403, 'non-admin cannot read admin stats');
  r = await A.api('GET', '/api/admin/stats'); ok(r.status === 200 && r.users === 3, 'admin can read admin stats');
  r = await (await fetch(base + '/api/me')).json(); ok(r.user === null, 'anonymous /api/me is null');
  const bad = new Client('bad'); r = await bad.api('POST', '/api/auth/login', { username: 'alice', password: 'wrong' }); ok(r.status === 401, 'wrong password rejected');

  // --- password recovery with recovery code
  r = await bad.api('POST', '/api/auth/reset', { username: 'bob', recoveryCode: 'zzzz-zzzz-zzzz', password: 'newpassword99' }); ok(r.status === 400, 'bad recovery code rejected');

  // --- matchmaking + live game
  await A.connect(); await B.connect();
  A.send({ t: 'quick', initial: 300, inc: 0, rated: true }); B.send({ t: 'quick', initial: 300, inc: 0, rated: true });
  const ga = await A.wait((m) => m.t === 'game'); const gb = await B.wait((m) => m.t === 'game');
  ok(ga.game.id === gb.game.id && ga.game.cat === 'blitz', 'quick pairing matches two real players into one blitz game');
  const id = ga.game.id; const white = ga.game.myColor === 'w' ? A : B, black = white === A ? B : A;
  white.send({ t: 'move', id, uci: 'e2e5' }); const e1 = await white.wait((m) => m.t === 'error'); ok(/Illegal/.test(e1.error), 'illegal move rejected by server');
  black.send({ t: 'move', id, uci: 'e7e5' }); const e2 = await black.wait((m) => m.t === 'error'); ok(/Not your turn/.test(e2.error), 'moving out of turn rejected');
  // Fool's mate: 1.f3 e5 2.g4 Qh4#
  const seq = [[white, 'f2f3'], [black, 'e7e5'], [white, 'g2g4'], [black, 'd8h4']];
  for (const [c, u] of seq) { c.send({ t: 'move', id, uci: u }); await c.wait((m) => m.t === 'move' && m.uci === u); }
  const end = await white.wait((m) => m.t === 'end');
  ok(end.result === '0-1' && end.reason === 'checkmate', 'checkmate detected, black wins');
  ok(end.ratingChange && end.ratingChange.black.after > end.ratingChange.black.before && end.ratingChange.white.after < end.ratingChange.white.before, 'Glicko-2 ratings updated on the server');
  r = await A.api('GET', `/api/games/${id}/pgn`, null, true); ok(/Qh4#/.test(r.text) && /0-1/.test(r.text), 'PGN export contains the game');
  r = await A.api('GET', '/api/leaderboard?cat=blitz'); ok(r.rows.length === 2 && r.rows[0].rating > r.rows[1].rating, 'leaderboard ranks by rating');
  r = await A.api('GET', '/api/users/alice'); ok(r.recent.length === 1 && r.achievements.some((a) => a.id === 'first-game'), 'profile shows recent game and achievement');

  // --- rematch
  white.send({ t: 'rematch', id }); black.send({ t: 'rematch', id });
  const rm = await white.wait((m) => m.t === 'rematch_game'); ok(!!rm.newId, 'rematch creates a new game');
  const id2 = rm.newId; await white.wait((m) => m.t === 'game'); await black.wait((m) => m.t === 'game');
  const g2 = (await A.api('GET', `/api/games/${id2}`)).game; const w2 = g2.myColor === 'w' ? A : B, b2 = w2 === A ? B : A;
  ok(g2.white.id === black === undefined ? true : g2.white.name !== ga.game.white.name, 'rematch swaps colours');

  // --- draw offers
  for (const [c, u] of [[w2, 'e2e4'], [b2, 'e7e5']]) { c.send({ t: 'move', id: id2, uci: u }); await A.wait((m) => m.t === 'move' && m.id === id2 && m.uci === u); }
  w2.send({ t: 'draw', id: id2, kind: 'offer' }); await b2.wait((m) => m.t === 'draw_offer');
  b2.send({ t: 'draw', id: id2, kind: 'accept' }); const de = await w2.wait((m) => m.t === 'end' && m.id === id2);
  ok(de.result === '1/2-1/2' && de.reason === 'agreement', 'draw by agreement');

  // --- spectators + resign + disconnect handling
  await C.connect(); A.send({ t: 'quick', initial: 60, inc: 0, rated: false }); B.send({ t: 'quick', initial: 60, inc: 0, rated: false });
  const g3 = await A.wait((m) => m.t === 'game'); await B.wait((m) => m.t === 'game');
  C.send({ t: 'watch', id: g3.game.id }); const sp = await C.wait((m) => m.t === 'game'); ok(sp.spectating && sp.game.cat === 'bullet', 'spectator receives the live game');
  const wh = g3.game.myColor === 'w' ? A : B, bl = wh === A ? B : A;
  wh.send({ t: 'move', id: g3.game.id, uci: 'd2d4' }); await C.wait((m) => m.t === 'move' && m.uci === 'd2d4'); ok(true, 'spectator sees moves in real time');
  bl.send({ t: 'move', id: g3.game.id, uci: 'd7d5' }); await C.wait((m) => m.t === 'move' && m.uci === 'd7d5');
  bl.send({ t: 'resign', id: g3.game.id }); const re = await C.wait((m) => m.t === 'end' && m.id === g3.game.id); ok(re.reason === 'resignation', 'resignation ends game');
  r = await A.api('GET', '/api/games/live'); ok(Array.isArray(r.games), 'live games list available');

  // --- invite link / private game
  A.send({ t: 'invite', initial: 600, inc: 5, rated: false, color: 'w' }); const inv = await A.wait((m) => m.t === 'invite_created');
  C.send({ t: 'join', code: inv.code }); const jn = await C.wait((m) => m.t === 'joined'); ok(jn.id === inv.id, 'invite link joins a private game');
  const gv = (await C.api('GET', `/api/games/${inv.id}`)).game; ok(gv.status === 'active' && gv.private && gv.cat === 'rapid', 'private rapid game active');
  // clocks: moves then check increments applied
  A.send({ t: 'move', id: inv.id, uci: 'e2e4' }); await A.wait((m) => m.t === 'move' && m.id === inv.id); C.send({ t: 'move', id: inv.id, uci: 'e7e5' }); const mv = await A.wait((m) => m.t === 'move' && m.id === inv.id && m.ply === 2);
  ok(mv.clocks[0] === 600000 && mv.clocks[1] === 600000, 'clock does not run before both sides have moved');
  A.send({ t: 'move', id: inv.id, uci: 'g1f3' }); await sleep(300); C.send({ t: 'move', id: inv.id, uci: 'b8c6' }); const mv4 = await A.wait((m) => m.t === 'move' && m.id === inv.id && m.ply === 4);
  ok(mv4.clocks[0] > 600000 + 5000 - 300 && mv4.clocks[0] < 600000 + 5000 + 50 && mv4.clocks[1] < 600000 + 5000, 'clocks tick server-side and increment is applied');
  // threefold claim: shuffle knights
  let pl = 4; for (const u of ['f3g1', 'c6b8', 'g1f3', 'b8c6', 'f3g1', 'c6b8']) { const c = (['f3g1', 'g1f3'].includes(u) ? A : C); pl++; c.send({ t: 'move', id: inv.id, uci: u }); await c.wait((m) => m.t === 'move' && m.id === inv.id && m.ply === pl); }
  A.send({ t: 'draw', id: inv.id, kind: 'claim' }); const cl = await A.wait((m) => (m.t === 'end' && m.id === inv.id) || m.t === 'error'); ok(cl.t === 'end' && cl.reason === 'threefold', 'threefold repetition claim accepted');

  // --- disconnect handling
  C.ws.close(); await sleep(300);
  r = await B.api('GET', '/api/friends'); ok(r.status === 200, 'friends endpoint works');

  // --- social
  r = await A.api('POST', '/api/friends/request', { username: 'bob' }); ok(r.status === 'pending', 'friend request sent');
  r = await B.api('POST', '/api/friends/accept', { username: 'alice' }); ok(r.status === 200, 'friend request accepted');
  r = await A.api('POST', '/api/messages', { to: 'bob', body: 'good game!' }); ok(r.status === 200, 'direct message sent');
  r = await B.api('GET', '/api/messages/with/alice'); ok(r.messages.length === 1 && r.messages[0].body === 'good game!', 'direct message received');
  r = await A.api('POST', '/api/messages', { to: 'bob', body: '<script>alert(1)</script>' }); ok(r.status === 200, 'html in messages is stored as text (escaped on render)');
  await B.api('POST', '/api/blocks', { username: 'alice' }); r = await A.api('POST', '/api/messages', { to: 'bob', body: 'hello?' }); ok(r.status === 403, 'blocked users cannot message');
  r = await C.api('POST', '/api/reports', { username: 'bob', reason: 'abuse', details: 'test' }); ok(r.status === 200, 'report filed');
  r = await A.api('GET', '/api/admin/reports'); ok(r.reports.length === 1, 'moderator sees the report');
  r = await A.api('POST', `/api/admin/reports/${r.reports[0].id}/resolve`, { action: 'dismiss' }); ok(r.status === 200, 'report resolved');
  r = await A.api('POST', '/api/clubs', { name: 'Test Club', description: 'hi' }); ok(r.status === 200, 'club created'); const cid = r.id;
  r = await B.api('POST', `/api/clubs/${cid}/join`, {}); ok(r.status === 200, 'club joined');
  await B.api('POST', `/api/clubs/${cid}/messages`, { body: 'hello club' }); r = await A.api('GET', `/api/clubs/${cid}/messages`); ok(r.messages.length === 1, 'club chat works');
  r = await C.api('GET', `/api/clubs/${cid}/messages`); ok(r.status === 403, 'club chat is members-only');

  // --- puzzles (server-verified)
  r = await A.api('GET', '/api/puzzles/next?kind=mate'); ok(r.puzzle && r.attempt && !('solution' in r.puzzle), 'puzzle served without leaking the solution');
  const pz = r.puzzle, att = r.attempt;
  let wrong = null; const { Chess } = await import('../shared/chess.js'); const pos = new Chess(pz.fen);
  const legal = pos.legalMoves().map((m) => pos.uciOf(m));
  const { mateMoves } = await import('../shared/engine.js'); const good = mateMoves(new Chess(pz.fen), pz.mate, pz.mate > 2 ? { checksOnlyAfterFirst: true } : {});
  wrong = legal.find((m) => !good.includes(m));
  const ra = (await A.api('POST', `/api/puzzles/attempt/${att}/move`, { uci: wrong }));
  ok(ra.correct === false && ra.solved === false && ra.solution, 'wrong puzzle move fails the puzzle');
  r = await A.api('GET', '/api/puzzles/next?kind=mate'); const att2 = r.attempt; const p2 = r.puzzle;
  let cur = new Chess(p2.fen), done = false, guard = 0, last;
  while (!done && guard++ < 6) {
    const sol = mateMoves(new Chess(cur.fen()), p2.mate - guard + 1, p2.mate > 2 ? { checksOnlyAfterFirst: true } : {});
    const mv = sol[0]; last = await A.api('POST', `/api/puzzles/attempt/${att2}/move`, { uci: mv }); cur.move(mv); if (last.reply) cur.move(last.reply); done = last.solved !== undefined;
  }
  ok(last.correct && last.solved && last.ratingChange, 'solving a mate puzzle updates the puzzle rating');
  r = await A.api('POST', '/api/puzzles/run/start', { mode: 'rush' }); const run = r.run; r = await A.api('GET', `/api/puzzles/next?run=${run}&mode=rush`); ok(r.attempt, 'puzzle rush run serves puzzles');
  r = await A.api('GET', '/api/puzzles/daily'); ok(r.puzzle && r.day, 'daily puzzle available');
  r = await A.api('GET', '/api/puzzles/stats'); ok(r.attempts >= 2, 'puzzle stats tracked');

  // --- lessons / openings
  r = await A.api('GET', '/api/lessons'); ok(r.lessons.length >= 20, `lessons available (${r.lessons.length})`);
  r = await A.api('POST', `/api/lessons/${(await A.api('GET', '/api/lessons')).lessons[0].id}/progress`, { step: 3, completed: false }); ok(r.status === 200, 'lesson progress saved');
  r = await A.api('GET', '/api/openings/stats?moves=f3,e5'); ok(r.total.n >= 1, 'opening stats computed from real games');

  // --- computer game saving validates the position
  r = await A.api('POST', '/api/games/computer', { moves: ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'], level: 3, color: 'w', result: '1-0' }); ok(r.status === 200 && r.id, 'computer game saved after server replays it');
  r = await A.api('POST', '/api/games/computer', { moves: ['e4', 'e5', 'Ke3'], level: 3, color: 'w', result: '*' }); ok(r.status === 400, 'illegal computer game rejected');
  r = await A.api('POST', '/api/games/computer', { moves: ['e4', 'e5'], level: 3, color: 'w', result: '1-0', reason: 'resignation' }); ok(r.status === 400, 'cannot claim a win by resignation for yourself');

  // --- Chess960 online
  { const D = A, E = C;
    for (const X of [D, E]) { const act = await X.api('GET', '/api/games/mine/active'); for (const g of act.games || []) { X.send({ t: 'resign', id: g.id }); } } await sleep(400); await E.connect(); await sleep(200); D.msgs.length = 0; E.msgs.length = 0;
    D.send({ t: 'quick', initial: 300, inc: 0, rated: true, variant: 'chess960' }); E.send({ t: 'quick', initial: 300, inc: 0, rated: true, variant: 'chess960' });
    const gd = await D.wait((m) => m.t === 'game' && m.game?.id); const gid = gd.game.id; const gm = gd.game;
    const { Chess } = await import('../shared/chess.js'); const cc = new Chess(gm.startFen);
    ok(cc.c960 && gm.rated === false, '960: quick match makes an unrated Chess960 game: ' + gm.startFen);
    const mover = gm.white.name === 'alice' ? D : E, other = mover === D ? E : D; const uci = cc.uciOf(cc.legalMoves()[0]);
    other.msgs.length = 0; mover.send({ t: 'move', id: gid, uci });
    const mm = await other.wait((m) => m.t === 'move' && m.id === gid, 4000).catch(() => null);
    ok(!!mm, '960: server accepts a move in the shuffled position');
    D.send({ t: 'resign', id: gid }); await sleep(400); D.msgs.length = 0; E.msgs.length = 0;
    D.send({ t: 'quick', initial: 300, inc: 0, rated: false }); E.send({ t: 'quick', initial: 300, inc: 0, rated: false, variant: 'chess960' }); await sleep(2500);
    ok(!D.msgs.some((m) => m.t === 'game'), '960 seeks never pair with standard seeks');
    D.send({ t: 'cancel_seek' }); E.send({ t: 'cancel_seek' }); await sleep(300); }
  // --- King of the Hill online: the white king walks to d4
  { const D = A, E = C; await sleep(300); D.msgs.length = 0; E.msgs.length = 0;
    D.send({ t: 'quick', initial: 300, inc: 0, rated: true, variant: 'koth' }); E.send({ t: 'quick', initial: 300, inc: 0, rated: true, variant: 'koth' });
    const gd = await D.wait((m) => m.t === 'game' && m.game?.id); const gid = gd.game.id, gm = gd.game;
    ok(gm.variant === 'koth' && gm.rated === false, 'koth: quick match is an unrated King of the Hill game');
    const wp = gm.white.name === 'alice' ? D : E, bp = wp === D ? E : D;
    const seq = [['e2e3', wp], ['e7e6', bp], ['e1e2', wp], ['e8e7', bp], ['e2d3', wp], ['e7d6', bp], ['d3d4', wp]];
    for (const [u, who] of seq) { who.send({ t: 'move', id: gid, uci: u }); await sleep(150); }
    const end = await D.wait((m) => m.t === 'end' && m.id === gid, 4000).catch(() => null);
    ok(end && end.result === '1-0' && end.reason === 'hill', 'koth: reaching d4 ends the game for white: ' + JSON.stringify(end && [end.result, end.reason])); }


  // --- Antichess online: captures are compulsory
  { const D = A, E = C; await sleep(400); D.msgs.length = 0; E.msgs.length = 0;
    D.send({ t: 'quick', initial: 300, inc: 0, rated: false, variant: 'anti' }); E.send({ t: 'quick', initial: 300, inc: 0, rated: false, variant: 'anti' });
    const gd = await D.wait((m) => m.t === 'game' && m.game?.id); const gid = gd.game.id, gm = gd.game; ok(gm.variant === 'anti', 'anti: quick match makes an Antichess game');
    const wp = gm.white.name === 'alice' ? D : E, bp = wp === D ? E : D;
    for (const [u, who] of [['e2e3', wp], ['b7b5', bp]]) { who.send({ t: 'move', id: gid, uci: u }); await sleep(150); }
    bp.msgs.length = 0; wp.send({ t: 'move', id: gid, uci: 'a2a3' }); await sleep(500);
    ok(!bp.msgs.some((m) => m.t === 'move'), 'anti: a quiet move is refused while a capture is available');
    wp.send({ t: 'move', id: gid, uci: 'f1b5' }); const ok2 = await bp.wait((m) => m.t === 'move' && m.id === gid, 3000).catch(() => null); ok(!!ok2, 'anti: the compulsory capture is accepted');
    wp.send({ t: 'resign', id: gid }); await sleep(300); }

  // --- Crazyhouse online: captures fill the pocket, drops are accepted, bad drops are refused
  { const D = A, E = C; await sleep(400); D.msgs.length = 0; E.msgs.length = 0; D.send({ t: 'quick', initial: 300, inc: 0, rated: false, variant: 'zh' }); E.send({ t: 'quick', initial: 300, inc: 0, rated: false, variant: 'zh' });
    const gd = await D.wait((m) => m.t === 'game' && m.game?.id && m.game.variant === 'zh'); const gid = gd.game.id; ok(gd.game.variant === 'zh' && /\[\]/.test(gd.game.fen), 'zh: quick match makes a Crazyhouse game with empty pockets');
    const wp = gd.game.white.name === 'alice' ? D : E, bp = wp === D ? E : D;
    for (const [u, who] of [['e2e4', wp], ['d7d5', bp], ['e4d5', wp], ['d8d5', bp], ['b1c3', wp], ['d5a5', bp]]) { who.send({ t: 'move', id: gid, uci: u }); await sleep(150); }
    wp.send({ t: 'move', id: gid, uci: 'P@e5' }); const mv = await bp.wait((m) => m.t === 'move' && m.id === gid && /@/.test(m.uci || ''), 3000).catch(() => null); ok(!!mv && mv.san === 'P@e5', 'zh: a pawn drop from the pocket is accepted');
    bp.send({ t: 'move', id: gid, uci: 'Q@e6' }); await sleep(400); ok(!wp.msgs.some((m) => m.t === 'move' && m.uci === 'Q@e6'), 'zh: dropping a piece you do not have is refused');
    wp.send({ t: 'resign', id: gid }); await sleep(300); }
  { const D = A, E = C; await sleep(400); D.msgs.length = 0; E.msgs.length = 0; D.send({ t: 'quick', initial: 300, inc: 0, rated: false, variant: 'horde' }); E.send({ t: 'quick', initial: 300, inc: 0, rated: false, variant: 'horde' });
    const gd = await D.wait((m) => m.t === 'game' && m.game?.id && m.game.variant === 'horde'); const gid = gd.game.id; ok(gd.game.variant === 'horde' && gd.game.fen.startsWith('rnbqkbnr/pppppppp/8/1PP2PP1/PPPPPPPP/'), 'horde: quick match starts from the Horde position');
    const wp = gd.game.white.name === 'alice' ? D : E, bp = wp === D ? E : D;
    wp.send({ t: 'move', id: gid, uci: 'd4d5' }); const m1 = await bp.wait((m) => m.t === 'move' && m.id === gid, 3000).catch(() => null); ok(!!m1, 'horde: the horde side can move');
    bp.send({ t: 'move', id: gid, uci: 'e7e5' }); const m2 = await wp.wait((m) => m.t === 'move' && m.id === gid && m.uci === 'e7e5', 3000).catch(() => null); ok(!!m2, 'horde: Black can reply');
    wp.send({ t: 'resign', id: gid }); await sleep(300); }
  { const ins = await A.api('GET', '/api/users/alice/insights'); ok(ins.modes?.horde?.games === 1 && ins.modes?.zh?.games === 1, 'profile insights count finished games by game mode'); }

  // --- owner tools: mail status, test email, per-mode switches
  { let o = await B.api('GET', '/api/owner/stats'); ok(o.status === 403, 'owner stats are closed to other users');
    o = await A.api('GET', '/api/owner/stats'); ok(o.status === 200 && o.mail === 'outbox' && Array.isArray(o.modesOff) && typeof o.modesToday === 'object', 'owner stats report mail mode and mode counts: ' + o.mail);
    o = await A.api('POST', '/api/owner/mail-test'); ok(o.status === 200 && o.sent === false && o.mode === 'outbox' && /@/.test(o.to), 'test email reports honestly when delivery is not set up');
    o = await B.api('POST', '/api/owner/mail-test'); ok(o.status === 403, 'test email is owner-only');
    o = await A.api('POST', '/api/owner/settings', { modesOff: ['anti', 'nonsense'] }); o = await A.api('GET', '/api/owner/stats'); ok(o.modesOff.length === 1 && o.modesOff[0] === 'anti', 'owner can switch a mode off (unknown ids ignored)');
    await sleep(300); A.msgs.length = 0; A.send({ t: 'quick', initial: 300, inc: 0, rated: false, variant: 'anti' }); const er = await A.wait((m) => m.t === 'error', 3000).catch(() => null);
    ok(er && /switched off/.test(er.error), 'a switched-off mode cannot be queued for');
    await A.api('POST', '/api/owner/settings', { modesOff: [] }); o = await A.api('GET', '/api/owner/stats'); ok(o.modesOff.length === 0, 'mode switched back on'); }
  // --- co-owner rank: owner-level tools for someone the owner appoints, minus the few owner-only things (carol is appointed, bob is the admin/player)
  { const D = C, E = B;
    const idOf = async (n) => { const x = await A.api('GET', '/api/admin/users?q=' + n); return (x.users || []).find((u) => u.username === n)?.id; };
    const carol = await idOf('carol'), bobId = await idOf('bob'), aliceId = await idOf('alice'); let o;
    o = await E.api('POST', `/api/admin/users/${carol}/role`, { role: 'coowner' }); ok(o.status === 403, 'a normal player cannot appoint a co-owner');
    o = await A.api('POST', `/api/admin/users/${carol}/role`, { role: 'coowner' }); ok(o.status === 200, 'the owner appoints a co-owner');
    o = await D.api('GET', '/api/me'); ok(o.user.role === 'coowner' && o.user.coowner === true && !o.user.owner, 'the co-owner is flagged on their own account');
    o = await D.api('GET', '/api/owner/stats'); ok(o.status === 200, 'a co-owner can use the owner tools');
    o = await D.api('GET', '/api/admin/stats'); ok(o.status === 200, 'a co-owner can use the admin tools');
    o = await D.api('POST', `/api/admin/users/${bobId}/status`, { status: 'suspended', days: 0.01, reason: 'test' }); ok(o.status === 200, 'a co-owner can moderate players');
    await D.api('POST', `/api/admin/users/${bobId}/status`, { status: 'active' }); await E.api('POST', '/api/auth/login', { username: 'bob', password: 'hunter2hunter2' });
    o = await D.api('POST', `/api/admin/users/${bobId}/role`, { role: 'admin' }); ok(o.status === 200, 'a co-owner can make an admin');
    o = await D.api('POST', `/api/admin/users/${bobId}/role`, { role: 'coowner' }); ok(o.status === 403, 'a co-owner cannot appoint another co-owner');
    o = await D.api('GET', '/api/owner/export/users'); ok(o.status === 403, 'exports stay owner-only');
    o = await D.api('POST', '/api/owner/backup-now'); ok(o.status === 403, 'backups stay owner-only');
    o = await D.api('POST', '/api/owner/users/alice/kick'); ok(o.status === 403, 'a co-owner cannot act on the owner');
    o = await D.api('POST', `/api/admin/users/${aliceId}/status`, { status: 'banned' }); ok(o.status === 403, 'a co-owner cannot moderate the owner');
    o = await E.api('POST', `/api/admin/users/${carol}/status`, { status: 'banned' }); ok(o.status === 403, 'an admin cannot moderate a co-owner');
    o = await E.api('POST', `/api/admin/users/${carol}/role`, { role: 'user' }); ok(o.status === 403, 'an admin cannot demote a co-owner');
    await A.api('POST', `/api/admin/users/${bobId}/role`, { role: 'user' });
    o = await A.api('POST', `/api/admin/users/${carol}/role`, { role: 'user' }); ok(o.status === 200, 'the owner can remove a co-owner');
    o = await D.api('GET', '/api/owner/stats'); ok(o.status === 403, 'a removed co-owner loses the owner tools'); }

  // --- owner tools: maintenance pause, online list, sign-ups, notes, exports; admin audit filter and badge holders
  { let o = await B.api('POST', '/api/owner/maintenance', { paused: true }); ok(o.status === 403, 'only the owner can pause the site');
    o = await A.api('GET', '/api/owner/online'); ok(o.status === 200 && Array.isArray(o.users) && o.count >= 0, 'owner sees who is online');
    o = await B.api('GET', '/api/owner/online'); ok(o.status === 403, 'online list is owner-only');
    o = await A.api('GET', '/api/owner/signups'); ok(o.status === 200 && o.users.length >= 2 && o.users[0].username, 'owner sees recent sign-ups');
    o = await A.api('POST', '/api/owner/notes/bob', { note: 'Helpful in chat' }); ok(o.status === 200, 'owner can save a private note');
    o = await A.api('GET', '/api/owner/notes/bob'); ok(o.note === 'Helpful in chat', 'the note is stored');
    o = await B.api('GET', '/api/owner/notes/bob'); ok(o.status === 403, 'players cannot read notes');
    o = await A.api('POST', '/api/owner/notes/bob', { note: '' }); o = await A.api('GET', '/api/owner/notes/bob'); ok(o.note === '', 'an empty note clears it');
    o = await A.api('GET', '/api/owner/export/users'); ok(o.status === 200 && /^id,username,email/.test(o.csv) && /alice/.test(o.csv) && /\.csv$/.test(o.filename), 'players export is a CSV');
    o = await A.api('GET', '/api/owner/export/games'); ok(o.status === 200 && /^id,created,white,black/.test(o.csv), 'games export is a CSV');
    o = await A.api('GET', '/api/owner/export/audit'); ok(o.status === 200 && /owner:note/.test(o.csv), 'audit export includes owner actions');
    o = await A.api('GET', '/api/owner/export/secrets'); ok(o.status === 404, 'unknown export is refused');
    o = await B.api('GET', '/api/owner/export/users'); ok(o.status === 403, 'exports are owner-only');
    o = await A.api('POST', '/api/owner/maintenance', { paused: true, message: 'Back in ten minutes' }); ok(o.status === 200 && o.paused === 'Back in ten minutes', 'owner can pause new games');
    o = await (await fetch(base + '/api/config')).json(); ok(o.paused === 'Back in ten minutes', 'config tells the site it is paused');
    o = await A.api('POST', '/api/tournaments', { name: 'Paused cup', tc: '5+0' }); ok(o.status === 503, 'new tournaments are blocked while paused');
    o = await A.api('POST', '/api/owner/maintenance', { paused: false }); o = await (await fetch(base + '/api/config')).json(); ok(!o.paused, 'resuming clears the pause');
    o = await A.api('GET', '/api/admin/audit?action=owner:pause'); ok(o.status === 200 && o.log.length >= 1 && o.log.every((l) => l.action.startsWith('owner:pause')), 'audit log can be filtered by action');
    o = await A.api('GET', '/api/admin/audit?q=bob'); ok(o.log.length >= 1 && Array.isArray(o.actions), 'audit log can be searched');
    await A.api('POST', '/api/admin/users/' + (await A.api('GET', '/api/owner/users/bob')).id + '/badges', { badge: 'helper', on: true });
    o = await A.api('GET', '/api/admin/badge-holders'); ok(o.status === 200 && o.holders.helper?.some((h) => h.username === 'bob') && o.total >= 1, 'badge holders are listed');
    o = await B.api('GET', '/api/admin/badge-holders'); ok(o.status === 403, 'badge holders are admin-only');
    await A.api('POST', '/api/admin/users/' + (await A.api('GET', '/api/owner/users/bob')).id + '/badges', { badge: 'helper', on: false}); }

  // --- tournaments
  const soon = Date.now() + 2500;
  r = await A.api('POST', '/api/tournaments', { name: 'Test Swiss', kind: 'swiss', initial: 60, inc: 0, rounds: 1, startTs: soon }); ok(r.status === 200, 'swiss tournament created'); const tid = r.id;
  r = await B.api('POST', `/api/tournaments/${tid}/join`, {}); ok(r.status === 200, 'joined tournament');
  await sleep(4500);
  r = await B.api('GET', `/api/tournaments/${tid}`); ok(r.tournament.status === 'running' && r.myGame, 'swiss round paired automatically');
  const tg = r.myGame; A.ws.close(); await sleep(100); await A.connect(); B.msgs.length = 0;
  const gt = (await B.api('GET', `/api/games/${tg}`)).game; const tw = gt.white.name === 'alice' ? A : B, tb = tw === A ? B : A;
  tb.send({ t: 'resign', id: tg }); tw.send({ t: 'move', id: tg, uci: 'e2e4' }); await sleep(300);
  tb.send({ t: 'resign', id: tg }); await sleep(2800);
  r = await A.api('GET', `/api/tournaments/${tid}`); ok(r.tournament.status === 'finished' && r.standings.some((s) => s.score === 1), 'tournament finished and scored');

  // --- admin moderation
  r = await A.api('GET', '/api/admin/users?q=bob'); const bobId = r.users[0].id;
  r = await A.api('POST', `/api/admin/users/${bobId}/badges`, { badge: 'tester', on: true }); ok(r.status === 200 && r.badges.join() === 'tester', 'admin gives a community badge');
  r = await A.api('POST', `/api/admin/users/${bobId}/badges`, { badge: 'bugfixer', on: true }); ok(r.badges.join() === 'bugfixer,tester' || r.badges.join() === 'tester,bugfixer', 'badges can stack');
  r = await A.api('POST', `/api/admin/users/${bobId}/badges`, { badge: 'nope', on: true }); ok(r.status === 400, 'unknown badge is refused');
  r = await B.api('POST', `/api/admin/users/${bobId}/badges`, { badge: 'meme', on: true }); ok(r.status === 403, 'non-admins cannot give badges');
  r = await A.api('GET', '/api/users/bob'); ok((r.user?.badges || r.badges || []).includes('tester'), 'badges show on the profile');
  r = await A.api('POST', `/api/admin/users/${bobId}/badges`, { badge: 'bugfixer', on: false }); ok(r.badges.join() === 'tester', 'a badge can be taken away');
  r = await A.api('POST', `/api/admin/users/${bobId}/status`, { status: 'banned', reason: 'test' }); ok(r.status === 200, 'admin bans user');
  r = await B.api('GET', '/api/friends'); ok(r.status === 401 || r.status === 403, 'banned user loses access');
  r = await (new Client('b2')).api('POST', '/api/auth/login', { username: 'bob', password: 'hunter2hunter2' }); ok(r.status === 403, 'banned user cannot log in');
  r = await A.api('GET', '/api/admin/health'); ok(r.wsConnections >= 1 && r.uptimeSec >= 0, 'server health available');

  // --- deleting accounts
  r = await C.api('POST', '/api/me/delete', { password: 'wrong', confirm: 'carol' }); ok(r.status === 400, 'deleting needs the right password');
  r = await C.api('POST', '/api/me/delete', { password: 'swordfish123', confirm: 'someone' }); ok(r.status === 400, 'deleting needs the username typed');
  r = await A.api('POST', '/api/me/delete', { password: 'correct horse battery', confirm: 'alice' }); ok(r.status === 403, 'the owner account cannot be deleted');
  r = await C.api('POST', '/api/me/delete', { password: 'swordfish123', confirm: 'Carol' }); ok(r.status === 200, 'a player can delete their own account');
  r = await (new Client('c2')).api('POST', '/api/auth/login', { username: 'carol', password: 'swordfish123' }); ok(r.status === 401 || r.status === 400 || r.status === 404, 'a deleted account cannot log in');
  r = await A.api('GET', '/api/users/carol'); ok(r.status === 404, 'a deleted player has no profile');
  r = await A.api('POST', `/api/admin/users/${bobId}/delete`, { reason: 'test' }); ok(r.status === 200, 'an admin can delete another account');
  r = await A.api('POST', `/api/admin/users/${bobId}/delete`, { reason: 'again' }); ok(r.status === 404, 'deleting twice reports no such user');
  // --- static + headers
  r = await fetch(base + '/'); ok(r.status === 200 && /default-src 'self'/.test(r.headers.get('content-security-policy')), 'static site served with CSP header');
  r = await fetch(base + '/shared/../server/db.js'); ok(r.status === 404 || r.status === 403 || !(await r.text()).includes('DatabaseSync'), 'path traversal blocked');
} catch (e) { failed++; console.log('FAIL (exception)', e); }
finally { srv.kill(); for (const f of [DB, DB + '-wal', DB + '-shm']) try { fs.unlinkSync(f); } catch {} }
console.log(`\nserver e2e: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
