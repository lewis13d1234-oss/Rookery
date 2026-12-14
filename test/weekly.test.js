// Weekly daily-puzzle table: counts distinct solved days this week, ranks by days then who got there first, ignores unsolved and old attempts.
import { spawn } from 'node:child_process'; import { DatabaseSync } from 'node:sqlite'; import os from 'node:os'; import path from 'node:path'; import fs from 'node:fs';
const PORT = 3950 + Math.floor(Math.random() * 40), DB = path.join(os.tmpdir(), `rk-weekly-${process.pid}.db`), base = `http://127.0.0.1:${PORT}`;
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.js'], { env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', ROOKERY_DB: DB, ROOKERY_ADMIN_USERNAME: 'nobody' }, stdio: 'ignore' });
let passed = 0, failed = 0; const ok = (c, n) => { c ? passed++ : failed++; console.log(c ? 'PASS' : 'FAIL', n); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const api = async (m, p, b, ck = '', ip = '9.9.9.9') => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-rookery': '1', 'x-forwarded-for': ip, cookie: ck }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); return { s: r.status, j: await r.json().catch(() => ({})), ck: sc ? sc.split(';')[0] : ck }; };
try {
  for (let i = 0; i < 40 && !(await fetch(base + '/api/config').then((r) => r.ok).catch(() => false)); i++) await sleep(150);
  const ids = {}; let me;
  for (const [i, n] of ['wk_ann', 'wk_ben', 'wk_cat'].entries()) { const r = await api('POST', '/api/auth/register', { username: n, password: 'correct horse battery' }, '', `7.7.7.${i + 1}`); ids[n] = r.j.user.id; if (n === 'wk_cat') me = r.ck; }
  let r = await api('GET', '/api/puzzles/weekly'); ok(r.s === 200 && r.j.top.length === 0 && r.j.me === null, 'an empty week has an empty table');
  const now = new Date(), dow = (now.getUTCDay() + 6) % 7, weekStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - dow), D = 864e5;
  const db = new DatabaseSync(DB); const ins = db.prepare("INSERT INTO puzzle_attempts (user_id,puzzle_id,mode,solved,ts) VALUES (?,?,?,?,?)");
  ins.run(ids.wk_ann, 'p', 'daily', 1, weekStart + 1000); ins.run(ids.wk_ann, 'p', 'daily', 1, weekStart + 3000); ins.run(ids.wk_ann, 'p', 'daily', 1, weekStart + D + 1000); // ann: 2 distinct days (two on one day count once)
  ins.run(ids.wk_ben, 'p', 'daily', 1, weekStart + 2000); ins.run(ids.wk_ben, 'p', 'daily', 1, weekStart + D + 5000); // ben: 2 days, got there later than ann
  ins.run(ids.wk_cat, 'p', 'daily', 0, weekStart + 4000); ins.run(ids.wk_cat, 'p', 'daily', 1, weekStart - D); ins.run(ids.wk_cat, 'p', 'rated', 1, weekStart + 100); // cat: unsolved, last week, wrong mode
  db.close();
  r = await api('GET', '/api/puzzles/weekly', null, me); ok(r.j.top.map((x) => x.username).join() === 'wk_ann,wk_ben', 'only solved daily puzzles from this week are listed');
  ok(r.j.top[0].days === 2 && r.j.top[1].days === 2, 'several solves on one day count once');
  ok(r.j.top[0].rank === 1 && r.j.top[0].username === 'wk_ann', 'ties go to whoever got there first');
  ok(r.j.me === null, 'a player with no solves this week has no rank');
  r = await api('GET', '/api/puzzles/weekly', null, (await api('POST', '/api/auth/login', { username: 'wk_ben', password: 'correct horse battery' }, '', '7.7.7.9')).ck); ok(r.j.me?.rank === 2 && r.j.me.days === 2, 'a player sees their own rank');
  ok(r.j.endsAt - r.j.weekStart === 7 * D && r.j.weekStart === weekStart, 'the week runs Monday to Sunday UTC');
} catch (e) { failed++; console.log('FAIL (exception)', e.message); }
srv.kill(); for (const f of [DB, DB + '-wal', DB + '-shm']) try { fs.unlinkSync(f); } catch {}
console.log(`weekly: ${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
