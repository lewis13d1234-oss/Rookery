// Titles and name styles: only the owner sets them, validation, public listing, removal.
import { spawn } from 'node:child_process'; import { DatabaseSync } from 'node:sqlite'; import os from 'node:os'; import path from 'node:path'; import fs from 'node:fs';
const PORT = 3800 + Math.floor(Math.random() * 90), DB = path.join(os.tmpdir(), `rk-flair-${process.pid}.db`), base = `http://127.0.0.1:${PORT}`;
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.js'], { env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', ROOKERY_DB: DB, ROOKERY_ADMIN_USERNAME: 'fl_boss' }, stdio: 'ignore' });
let passed = 0, failed = 0; const ok = (c, n) => { c ? passed++ : failed++; console.log(c ? 'PASS' : 'FAIL', n); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
class C { constructor(ip) { this.ip = ip; this.ck = ''; } async api(m, p, b) { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-rookery': '1', 'x-forwarded-for': this.ip, cookie: this.ck }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) this.ck = sc.split(';')[0]; return { s: r.status, j: await r.json().catch(() => ({})) }; } async raw(p) { const r = await fetch(base + p, { headers: { 'x-forwarded-for': this.ip, cookie: this.ck } }); return { s: r.status, type: r.headers.get('content-type'), disp: r.headers.get('content-disposition'), len: (await r.arrayBuffer()).byteLength }; } }
try {

  for (let i = 0; i < 40 && !(await fetch(base + '/api/config').then((r) => r.ok).catch(() => false)); i++) await sleep(150);
  const O = new C('7.7.7.1'), P = new C('7.7.7.2'), Q = new C('7.7.7.3'), N = new C('7.7.7.4');
  for (const [c, n] of [[O, 'fl_boss'], [P, 'fl_pat'], [Q, 'fl_quin']]) await c.api('POST', '/api/auth/register', { username: n, password: 'correct horse battery' });
  let r = await N.api('GET', '/api/flair'); ok(r.s === 200 && Object.keys(r.j.flair).length === 0, 'the list is public and starts empty');
  r = await P.api('PUT', '/api/admin/flair/fl_pat', { tag: 'Self', nameColor: '#ff0000' }); ok(r.s === 403, 'players cannot style themselves');
  r = await N.api('PUT', '/api/admin/flair/fl_pat', { tag: 'x' }); ok(r.s === 401, 'logged-out visitors cannot set one');
  r = await O.api('PUT', '/api/admin/flair/fl_pat', { tag: 'Founder', tagColor: '#ffd24a', nameColor: '#ff8a3d', nameFx: 'shimmer', tagFx: 'shine' }); ok(r.s === 200 && r.j.flair.tag === 'Founder', 'the owner sets a title, colours and animations');
  r = await N.api('GET', '/api/flair'); ok(r.j.flair.fl_pat?.nameFx === 'shimmer' && r.j.flair.fl_pat.tagColor === '#ffd24a' && r.j.flair.fl_pat.nameColor === '#ff8a3d', 'everyone can see it');
  r = await O.api('PUT', '/api/admin/flair/fl_quin', { tag: 'X', nameColor: 'red' }); ok(r.s === 400, 'colours must be hex');
  r = await O.api('PUT', '/api/admin/flair/fl_quin', { tag: 'X', nameFx: 'explode' }); ok(r.s === 400, 'unknown animations are refused');
  r = await O.api('PUT', '/api/admin/flair/fl_quin', { tag: '  A very long title that keeps going  \u202e\u200b', nameFx: 'wave' }); ok(r.s === 200 && r.j.flair.tag.length === 16 && !/[\u202e\u200b]/.test(r.j.flair.tag), 'titles are trimmed to 16 characters with hidden text-direction characters removed');
  r = await O.api('PUT', '/api/admin/flair/fl_quin', { tag: '', nameColor: '', nameFx: 'none' }); ok(r.s === 200 && r.j.flair === null, 'emptying everything removes the style');
  r = await N.api('GET', '/api/flair'); ok(!r.j.flair.fl_quin && r.j.flair.fl_pat, 'only the remaining style is listed');
  r = await O.api('PUT', '/api/admin/flair/nobody_here', { tag: 'x' }); ok(r.s === 404, 'unknown players are refused');
  r = await O.api('GET', '/api/admin/audit?limit=20'); ok(JSON.stringify(r.j).includes('flair.set'), 'changes are written to the audit log');
} catch (e) { failed++; console.log('FAIL (exception)', e.message); }
srv.kill(); for (const f of [DB, DB + '-wal', DB + '-shm']) try { fs.unlinkSync(f); } catch {}
console.log(`flair: ${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
