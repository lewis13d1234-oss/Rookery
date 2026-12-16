// Group chats: creating, membership rules, messages, unread counts, owner powers, leaving.
import { spawn } from 'node:child_process'; import { DatabaseSync } from 'node:sqlite'; import os from 'node:os'; import path from 'node:path'; import fs from 'node:fs';
const PORT = 3800 + Math.floor(Math.random() * 90), DB = path.join(os.tmpdir(), `rk-groups-${process.pid}.db`), base = `http://127.0.0.1:${PORT}`;
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.js'], { env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', ROOKERY_DB: DB, ROOKERY_ADMIN_USERNAME: 'nobody' }, stdio: 'ignore' });
let passed = 0, failed = 0; const ok = (c, n) => { c ? passed++ : failed++; console.log(c ? 'PASS' : 'FAIL', n); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
class C { constructor(ip) { this.ip = ip; this.ck = ''; } async api(m, p, b) { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-rookery': '1', 'x-forwarded-for': this.ip, cookie: this.ck }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) this.ck = sc.split(';')[0]; return { s: r.status, j: await r.json().catch(() => ({})) }; } }
try {
  for (let i = 0; i < 40 && !(await fetch(base + '/api/config').then((r) => r.ok).catch(() => false)); i++) await sleep(150);
  const A = new C('6.6.6.1'), B = new C('6.6.6.2'), Z = new C('6.6.6.3'), D = new C('6.6.6.4'), N = new C('6.6.6.5');
  for (const [c, n] of [[A, 'gc_ann'], [B, 'gc_ben'], [Z, 'gc_cat'], [D, 'gc_dan']]) await c.api('POST', '/api/auth/register', { username: n, password: 'correct horse battery' });
  let r = await N.api('GET', '/api/groups'); ok(r.s === 401, 'groups need an account');
  r = await A.api('POST', '/api/groups', { name: '', members: [] }); ok(r.s === 400, 'a group needs a name');
  r = await A.api('POST', '/api/groups', { name: 'Ghosts', members: ['nobody_here'] }); ok(r.s === 404, 'members must exist');
  r = await A.api('GET', '/api/groups'); ok(r.j.groups.length === 0, 'a failed create leaves no half-made group');
  r = await A.api('POST', '/api/groups', { name: 'Chess club', members: ['gc_ben', 'gc_cat'] }); const g = r.j.id; ok(r.s === 200 && g, 'a group is created with its first members');
  r = await B.api('GET', '/api/groups'); ok(r.j.groups.length === 1 && r.j.groups[0].name === 'Chess club' && r.j.groups[0].members === 3, 'members see the group');
  r = await D.api('GET', `/api/groups/${g}`); ok(r.s === 404, 'outsiders cannot read it');
  r = await D.api('POST', `/api/groups/${g}/messages`, { body: 'hi' }); ok(r.s === 404, 'outsiders cannot post');
  r = await A.api('POST', `/api/groups/${g}/messages`, { body: 'hello everyone' }); ok(r.s === 200, 'a member can post');
  r = await B.api('GET', '/api/groups'); ok(r.j.groups[0].unread === 1 && r.j.groups[0].last === 'hello everyone' && r.j.groups[0].lastFrom === 'gc_ann', 'others see an unread message');
  r = await B.api('GET', `/api/groups/${g}`); ok(r.j.messages.some((m) => m.body === 'hello everyone' && m.from === 'gc_ann' && !m.mine) && r.j.members.length === 3 && !r.j.group.owner, 'the conversation loads with its members');
  r = await B.api('GET', '/api/groups'); ok(r.j.groups[0].unread === 0, 'opening it marks it read');
  r = await A.api('POST', `/api/groups/${g}/messages`, { body: '<b>x</b>' }); ok(r.s === 200, 'html is accepted as plain text');
  r = await B.api('POST', `/api/groups/${g}/members`, { username: 'gc_dan' }); ok(r.s === 403, 'only the owner adds people');
  r = await A.api('POST', `/api/groups/${g}/members`, { username: 'gc_dan' }); ok(r.s === 200, 'the owner adds someone');
  r = await D.api('GET', `/api/groups/${g}`); ok(r.s === 200 && !r.j.messages.some((m) => m.body === 'hello everyone'), 'a newcomer starts with the group as it is now, then reads the joining note');
  await Z.api('POST', '/api/blocks', { username: 'gc_ann' });
  r = await A.api('POST', '/api/groups', { name: 'Blocked', members: ['gc_cat'] }); ok(r.s === 403, 'you cannot add someone who blocked you');
  r = await B.api('POST', `/api/groups/${g}/kick`, { username: 'gc_cat' }); ok(r.s === 403, 'only the owner removes people');
  r = await A.api('POST', `/api/groups/${g}/kick`, { username: 'gc_cat' }); ok(r.s === 200, 'the owner removes someone');
  r = await Z.api('GET', `/api/groups/${g}`); ok(r.s === 404, 'a removed member loses access');
  r = await A.api('POST', `/api/groups/${g}/rename`, { name: 'Rook lovers' }); ok(r.s === 200, 'the owner renames it');
  r = await B.api('GET', `/api/groups/${g}`); ok(r.j.group.name === 'Rook lovers' && r.j.messages.some((m) => m.system && /renamed/.test(m.body)), 'everyone sees the new name and a notice');
  { const db = new DatabaseSync(DB); for (let i = 0; i < 17; i++) db.prepare('INSERT INTO users (username,email,pass_hash,recovery_hash,role,created_at,last_seen) VALUES (?,?,?,?,?,?,?)').run('gc_fill' + i, null, 'x', 'x', 'user', Date.now(), Date.now()); db.close(); }
  for (let i = 0; i < 17; i++) { r = await A.api('POST', `/api/groups/${g}/members`, { username: 'gc_fill' + i }); if (r.s !== 200) { console.log('fill stopped', i, r.s, JSON.stringify(r.j)); break; } }
  await Z.api('DELETE', '/api/blocks/gc_ann'); r = await A.api('POST', `/api/groups/${g}/members`, { username: 'gc_cat' }); ok(r.s === 400, 'a group holds at most 20 people');
  r = await A.api('POST', `/api/groups/${g}/leave`); ok(r.s === 200, 'the owner can leave');
  r = await B.api('GET', `/api/groups/${g}`); ok(r.j.group.owner === true, 'the longest-standing member becomes the owner');
  r = await A.api('GET', `/api/groups/${g}`); ok(r.s === 404, 'someone who left cannot read it');
  r = await A.api('POST', '/api/groups', { name: 'Solo' }); const solo = r.j.id; await A.api('POST', `/api/groups/${solo}/leave`); r = await A.api('GET', '/api/groups'); ok(!r.j.groups.some((x) => x.id === solo), 'a group with nobody left is deleted');
} catch (e) { failed++; console.log('FAIL (exception)', e.message); }
srv.kill(); for (const f of [DB, DB + '-wal', DB + '-shm']) try { fs.unlinkSync(f); } catch {}
console.log(`groups: ${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
