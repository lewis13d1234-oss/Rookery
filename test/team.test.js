// End-to-end test: starts a real server on a temp database and plays through two real WebSocket clients.
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import WebSocket from 'ws';

const PORT = 3750 + Math.floor(Math.random() * 200);
const DB = path.join(os.tmpdir(), `rk-team-${process.pid}.db`);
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
  const names = ['wanda', 'bert', 'wilma', 'bart']; const U = names.map((n) => new Client(n));
  for (const u of U) { const r = await u.api('POST', '/api/auth/register', { username: u.name, password: 'correct horse battery' }); ok(r.status === 200, 'registered ' + u.name); await u.connect(); }
  const [W1, B1, W2, B2] = U;
  W1.send({ t: 'team_create', initial: 300, inc: 0, side: 'w' }); const made = await W1.wait((m) => m.t === 'team_created'); const id = made.id; ok(!!id, 'a 2v2 table is created');
  B1.send({ t: 'team_lobby' }); const lob = await B1.wait((m) => m.t === 'team_tables'); ok(lob.tables.some((x) => x.id === id && x.seats.w[0] === 'wanda'), 'the open table is listed in the lobby');
  W1.send({ t: 'team_join', id, side: 'w' }); ok(!!(await W1.wait((m) => m.t === 'team')), 'joining your own table is harmless');
  B1.send({ t: 'team_join', id, side: 'b' }); await B1.wait((m) => m.t === 'team_joined');
  W2.send({ t: 'team_join', id, side: 'b' }); await W2.wait((m) => m.t === 'team_joined');
  B2.send({ t: 'team_join', id, side: 'b' }); const full = await B2.wait((m) => m.t === 'error'); ok(/full/.test(full.error), 'a full team cannot be joined');
  // wilma joined the black side above on purpose; put her on white by leaving and rejoining
  W2.send({ t: 'team_leave', id }); await W2.wait((m) => m.t === 'team_left'); W2.send({ t: 'team_join', id, side: 'w' }); await W2.wait((m) => m.t === 'team_joined');
  B2.send({ t: 'team_join', id, side: 'b' }); await B2.wait((m) => m.t === 'team_joined');
  const g0 = await W1.wait((m) => m.t === 'team' && m.game.status === 'active'); ok(g0.game.status === 'active' && g0.game.seats.w[1].name === 'wilma' && g0.game.seats.b[1].name === 'bart', 'the game starts when four players have joined');
  ok(g0.game.mover.name === 'wanda', 'White 1 moves first');
  W2.send({ t: 'team_move', id, uci: 'e2e4' }); let e = await W2.wait((m) => m.t === 'error'); ok(/teammate/.test(e.error), 'a player cannot move out of turn within the team');
  B1.send({ t: 'team_move', id, uci: 'e7e5' }); e = await B1.wait((m) => m.t === 'error'); ok(/Not your turn/.test(e.error), 'the other side cannot move first');
  const mv = async (c, uci) => { c.send({ t: 'team_move', id, uci }); return c.wait((m) => m.t === 'team_move' && m.uci === uci); };
  let m1 = await mv(W1, 'e2e4'); ok(m1.mover.name === 'bert', 'then Black 1');
  m1 = await mv(B1, 'e7e5'); ok(m1.mover.name === 'wilma', 'then White 2 (the teammate)');
  m1 = await mv(W2, 'd1h5'); ok(m1.mover.name === 'bart', 'then Black 2');
  m1 = await mv(B2, 'b8c6'); ok(m1.mover.name === 'wanda', 'then back to White 1');
  m1 = await mv(W1, 'f1c4'); await mv(B1, 'g8f6'); m1 = await mv(W2, 'h5f7'); await sleep(200);
  const over = await W1.wait((m) => m.t === 'team_over'); ok(over.result === '1-0' && over.reason === 'checkmate', 'scholar\'s mate ends the game with a win for White\'s team');
  const saved = await fetch(base + '/api/config'); ok(saved.ok, 'server still healthy');
  // second game: chat, draw and resignation
  W1.send({ t: 'team_create', initial: 180, inc: 2 }); const m2 = await W1.wait((m) => m.t === 'team_created');
  for (const [c, side] of [[B1, 'b'], [W2, 'w'], [B2, 'b']]) { c.send({ t: 'team_join', id: m2.id, side }); await c.wait((m) => m.t === 'team_joined'); }
  W1.send({ t: 'team_chat', id: m2.id, text: 'Good luck team' }); const ch = await B2.wait((m) => m.t === 'team_chat'); ok(ch.text === 'Good luck team' && ch.from === 'wanda', 'chat reaches all four players');
  W1.send({ t: 'team_draw', id: m2.id }); await B1.wait((m) => m.t === 'team_draw' && m.by === 'w'); B2.send({ t: 'team_draw', id: m2.id }); const dr = await W1.wait((m) => m.t === 'team_over' && m.id === m2.id); ok(dr.result === '1/2-1/2', 'a draw offer accepted by the other team ends the game');
  W1.send({ t: 'team_create', initial: 180, inc: 2 }); const m3 = await W1.wait((m) => m.t === 'team_created');
  for (const [c, side] of [[B1, 'b'], [W2, 'w'], [B2, 'b']]) { c.send({ t: 'team_join', id: m3.id, side }); await c.wait((m) => m.t === 'team_joined'); }
  B2.send({ t: 'team_resign', id: m3.id }); const rs = await W2.wait((m) => m.t === 'team_over' && m.id === m3.id); ok(rs.result === '1-0' && rs.reason === 'resignation', 'any member can resign for the team');
} catch (e) { failed++; console.log('FAIL (exception)', e); }
finally { srv.kill(); for (const f of [DB, DB + '-wal', DB + '-shm']) try { fs.unlinkSync(f); } catch {} }
console.log(`\nteam e2e: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
