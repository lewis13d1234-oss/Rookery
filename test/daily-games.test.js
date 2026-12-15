// Daily games: challenges, accepting, validated moves, mate, draw offers, resigning and timeouts.
import { spawn } from 'node:child_process'; import { DatabaseSync } from 'node:sqlite'; import os from 'node:os'; import path from 'node:path'; import fs from 'node:fs';
const PORT = 3800 + Math.floor(Math.random() * 90), DB = path.join(os.tmpdir(), `rk-daily-${process.pid}.db`), base = `http://127.0.0.1:${PORT}`;
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.js'], { env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', ROOKERY_DB: DB, ROOKERY_ADMIN_USERNAME: 'nobody' }, stdio: 'ignore' });
let passed = 0, failed = 0; const ok = (c, n) => { c ? passed++ : failed++; console.log(c ? 'PASS' : 'FAIL', n); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
class C { constructor(ip) { this.ip = ip; this.ck = ''; } async api(m, p, b) { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-rookery': '1', 'x-forwarded-for': this.ip, cookie: this.ck }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) this.ck = sc.split(';')[0]; return { s: r.status, j: await r.json().catch(() => ({})) }; } }
try {
  for (let i = 0; i < 40 && !(await fetch(base + '/api/config').then((r) => r.ok).catch(() => false)); i++) await sleep(150);
  const A = new C('5.5.5.1'), B = new C('5.5.5.2'), Z = new C('5.5.5.3'), N = new C('5.5.5.4');
  for (const [c, n] of [[A, 'dg_ann'], [B, 'dg_ben'], [Z, 'dg_cat']]) await c.api('POST', '/api/auth/register', { username: n, password: 'correct horse battery' });
  let r = await N.api('GET', '/api/daily'); ok(r.s === 401, 'daily games need an account');
  r = await A.api('POST', '/api/daily/challenge', { days: 4 }); ok(r.s === 400, 'only the offered numbers of days are allowed');
  r = await A.api('POST', '/api/daily/challenge', { days: 2, opponent: 'dg_ann' }); ok(r.s === 400, 'you cannot challenge yourself');
  r = await A.api('POST', '/api/daily/challenge', { days: 2, opponent: 'nobody_here' }); ok(r.s === 404, 'the opponent must exist');
  r = await A.api('POST', '/api/daily/challenge', { days: 2, opponent: 'dg_ben', color: 'w' }); const g1 = r.j.id; ok(r.s === 200 && g1, 'a direct challenge is created');
  r = await B.api('GET', '/api/daily'); ok(r.j.open.length === 1 && r.j.open[0].direct && r.j.open[0].from === 'dg_ann', 'the challenged player sees it');
  r = await Z.api('GET', '/api/daily'); ok(r.j.open.length === 0, 'other players do not see a direct challenge');
  r = await Z.api('POST', `/api/daily/${g1}/accept`); ok(r.s === 403, 'a third player cannot accept it');
  r = await A.api('POST', `/api/daily/${g1}/accept`); ok(r.s === 400, 'you cannot accept your own challenge');
  r = await B.api('POST', `/api/daily/${g1}/accept`); ok(r.s === 200, 'the opponent accepts');
  r = await A.api('GET', `/api/daily/${g1}`); ok(r.j.game.white === 'dg_ann' && r.j.game.black === 'dg_ben' && r.j.game.you === 'w' && r.j.game.yourTurn && r.j.game.deadline > Date.now() + 1.9 * 864e5, 'the challenger got White and has two days for the first move');
  r = await B.api('POST', `/api/daily/${g1}/move`, { uci: 'e7e5' }); ok(r.s === 400, 'you cannot move out of turn');
  r = await A.api('POST', `/api/daily/${g1}/move`, { uci: 'e2e5' }); ok(r.s === 400, 'illegal moves are refused');
  r = await Z.api('POST', `/api/daily/${g1}/move`, { uci: 'e2e4' }); ok(r.s === 403, 'only the two players can move');
  r = await A.api('POST', `/api/daily/${g1}/move`, { uci: 'e2e4' }); ok(r.s === 200 && r.j.game.moves.join() === 'e2e4' && !r.j.game.yourTurn, 'a legal move is saved');
  r = await B.api('GET', '/api/daily/turns'); ok(r.j.n === 1, 'the opponent has one game waiting for them');
  r = await N.api('GET', `/api/daily/${g1}`); ok(r.j.game.moves.length === 1 && r.j.game.you === null, 'anyone can watch a game');
  r = await B.api('POST', `/api/daily/${g1}/draw`, { action: 'offer' }); ok(r.s === 200 && r.j.game.drawOffer === 'b', 'a draw can be offered');
  r = await A.api('POST', `/api/daily/${g1}/move`, { uci: 'e7e5' }); ok(r.s === 400, 'out of turn still refused');
  r = await B.api('POST', `/api/daily/${g1}/move`, { uci: 'e7e5' }); ok(r.s === 200 && r.j.game.drawOffer === null, 'moving clears a draw offer');
  r = await A.api('POST', `/api/daily/${g1}/draw`, { action: 'offer' }); r = await B.api('POST', `/api/daily/${g1}/draw`, { action: 'accept' }); ok(r.j.game.status === 'finished' && r.j.game.result === '1/2-1/2' && r.j.game.reason === 'agreement', 'an accepted draw ends the game');
  // fool's mate in a second game, opened to anyone
  r = await A.api('POST', '/api/daily/challenge', { days: 1, color: 'b' }); const g2 = r.j.id; r = await B.api('GET', '/api/daily'); ok(r.j.open.some((o) => o.id === g2 && !o.direct), 'an open challenge shows to everyone');
  await B.api('POST', `/api/daily/${g2}/accept`); r = await A.api('GET', `/api/daily/${g2}`); ok(r.j.game.black === 'dg_ann', 'the challenger asked for Black');
  for (const [c, u] of [[B, 'f2f3'], [A, 'e7e5'], [B, 'g2g4'], [A, 'd8h4']]) r = await c.api('POST', `/api/daily/${g2}/move`, { uci: u });
  ok(r.j.game.status === 'finished' && r.j.game.result === '0-1' && r.j.game.reason === 'checkmate', 'checkmate ends the game');
  r = await B.api('POST', `/api/daily/${g2}/move`, { uci: 'a2a3' }); ok(r.s === 400, 'no moves after the game is over');
  // resignation and timeout
  r = await B.api('POST', '/api/daily/challenge', { days: 1, opponent: 'dg_cat' }); const g3 = r.j.id; await Z.api('POST', `/api/daily/${g3}/accept`);
  r = await Z.api('POST', `/api/daily/${g3}/resign`); ok(r.j.game.status === 'finished' && r.j.game.reason === 'resignation', 'resigning ends the game');
  r = await B.api('POST', '/api/daily/challenge', { days: 1 }); const g4 = r.j.id; r = await B.api('POST', `/api/daily/${g4}/cancel`); ok(r.s === 200, 'an open challenge can be withdrawn'); r = await Z.api('POST', `/api/daily/${g4}/accept`); ok(r.s === 404, 'a withdrawn challenge cannot be accepted');
  r = await A.api('POST', '/api/daily/challenge', { days: 1, opponent: 'dg_cat', color: 'w' }); const g5 = r.j.id; await Z.api('POST', `/api/daily/${g5}/accept`);
  const db = new DatabaseSync(DB); db.prepare('UPDATE daily_games SET turn_ts = ? WHERE id = ?').run(Date.now() - 2 * 864e5, g5); db.close();
  r = await A.api('GET', `/api/daily/${g5}`); ok(r.j.game.status === 'finished' && r.j.game.result === '0-1' && r.j.game.reason === 'timeout', 'the player to move loses when their days run out');
  r = await A.api('GET', '/api/daily'); ok(r.j.finished.length >= 3 && Array.isArray(r.j.active), 'finished games are listed');
  // a ten-ply game seen through earns the Correspondent badge
  r = await A.api('POST', '/api/daily/challenge', { days: 1, opponent: 'dg_ben', color: 'w' }); const g6 = r.j.id; await B.api('POST', `/api/daily/${g6}/accept`);
  for (const [i, m] of ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'd2d3', 'f8c5', 'c2c3', 'd7d6'].entries()) await (i % 2 ? B : A).api('POST', `/api/daily/${g6}/move`, { uci: m });
  await A.api('POST', `/api/daily/${g6}/resign`); r = await A.api('GET', '/api/users/dg_ann'); ok(JSON.stringify(r.j).includes('correspondent'), 'finishing a ten-move Daily game earns Correspondent');
} catch (e) { failed++; console.log('FAIL (exception)', e.message); }
srv.kill(); for (const f of [DB, DB + '-wal', DB + '-shm']) try { fs.unlinkSync(f); } catch {}
console.log(`daily games: ${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
