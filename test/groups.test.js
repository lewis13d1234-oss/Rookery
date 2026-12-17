// Group chats: creating, membership rules, messages, unread counts, owner powers, leaving.
import { spawn } from 'node:child_process'; import { DatabaseSync } from 'node:sqlite'; import os from 'node:os'; import path from 'node:path'; import fs from 'node:fs';
const PORT = 3800 + Math.floor(Math.random() * 90), DB = path.join(os.tmpdir(), `rk-groups-${process.pid}.db`), base = `http://127.0.0.1:${PORT}`;
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.js'], { env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', ROOKERY_DB: DB, ROOKERY_ADMIN_USERNAME: 'nobody' }, stdio: 'ignore' });
let passed = 0, failed = 0; const ok = (c, n) => { c ? passed++ : failed++; console.log(c ? 'PASS' : 'FAIL', n); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
class C { constructor(ip) { this.ip = ip; this.ck = ''; } async api(m, p, b) { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-rookery': '1', 'x-forwarded-for': this.ip, cookie: this.ck }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) this.ck = sc.split(';')[0]; return { s: r.status, j: await r.json().catch(() => ({})) }; } async raw(p) { const r = await fetch(base + p, { headers: { 'x-forwarded-for': this.ip, cookie: this.ck } }); return { s: r.status, type: r.headers.get('content-type'), disp: r.headers.get('content-disposition'), len: (await r.arrayBuffer()).byteLength }; } }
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
  // ---- files, images and GIFs
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)]).toString('base64'), GIF = Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(40, 2)]).toString('base64');
  r = await A.api('POST', '/api/groups', { name: 'Pics', members: ['gc_ben'] }); const pg = r.j.id;
  r = await A.api('POST', '/api/attachments', { group: pg, name: 'board.png', data: PNG }); ok(r.s === 200 && r.j.file.image && r.j.file.mime === 'image/png', 'an image uploads and is recognised from its contents'); const f1 = r.j.file.id;
  r = await A.api('POST', `/api/groups/${pg}/messages`, { body: '', file: f1 }); ok(r.s === 200 && r.j.file.name === 'board.png', 'a message can be just a file');
  r = await A.api('POST', `/api/groups/${pg}/messages`, { body: '', file: f1 }); ok(r.s === 400, 'an uploaded file can only be sent once');
  r = await B.api('GET', `/api/groups/${pg}`); const fm = r.j.messages.find((m) => m.file); ok(fm && fm.file.id === f1 && fm.body === '', 'members see the file in the conversation');
  r = await B.raw('/api/files/' + f1); ok(r.s === 200 && r.type === 'image/png' && r.disp === 'inline', 'a member can open the image');
  r = await D.raw('/api/files/' + f1); ok(r.s === 404, 'outsiders cannot open it');
  r = await N.raw('/api/files/' + f1); ok(r.s === 401, 'logged-out visitors cannot open it');
  r = await B.api('GET', '/api/groups'); ok(r.j.groups.find((x) => x.id === pg).last === '📎 board.png', 'the group list shows the file name as the latest message');
  r = await A.api('POST', '/api/attachments', { to: 'gc_ben', name: 'fun.gif', data: GIF }); const f2 = r.j.file.id; ok(r.j.file.mime === 'image/gif', 'a GIF is accepted');
  r = await A.api('POST', '/api/messages', { to: 'gc_ben', body: 'look', file: f2 }); ok(r.s === 200, 'a direct message can carry a file with text');
  r = await B.api('GET', '/api/messages/with/gc_ann'); ok(r.j.messages.at(-1).file?.mime === 'image/gif' && r.j.messages.at(-1).body === 'look', 'the other person receives it');
  r = await B.raw('/api/files/' + f2); ok(r.s === 200 && r.type === 'image/gif', 'and can open it');
  r = await D.raw('/api/files/' + f2); ok(r.s === 404, 'a third person cannot open a direct-message file');
  r = await A.api('POST', '/api/attachments', { to: 'gc_ben', name: 'notes.txt', data: Buffer.from('hello').toString('base64') }); const f3 = r.j.file.id; ok(r.j.file.image === false, 'other files upload too');
  await A.api('POST', '/api/messages', { to: 'gc_ben', body: '', file: f3 }); r = await B.raw('/api/files/' + f3); ok(r.type === 'application/octet-stream' && /attachment; filename="notes.txt"/.test(r.disp), 'non-images always download, never display');
  r = await A.api('POST', '/api/attachments', { to: 'gc_ben', name: 'evil.png', data: Buffer.from('<script>alert(1)</script>').toString('base64') }); const f4 = r.j.file.id; ok(r.j.file.mime === 'application/octet-stream', 'a page disguised as a picture is not treated as one');
  r = await A.api('POST', '/api/attachments', { to: 'gc_ben', name: 'setup.exe', data: Buffer.from('MZ').toString('base64') }); ok(r.s === 400, 'programs are refused');
  r = await A.api('POST', '/api/attachments', { to: 'gc_ben', name: 'big.bin', data: Buffer.alloc(5 * 1024 * 1024 + 10, 3).toString('base64') }); ok(r.s === 400 || r.s === 413, 'files over 5 MB are refused');
  r = await A.api('POST', '/api/attachments', { to: 'gc_ben', name: '../../etc/passwd', data: Buffer.from('x').toString('base64') }); ok(r.j.file.name === 'passwd', 'folder tricks in names are removed');
  r = await B.api('POST', '/api/messages', { to: 'gc_ben', body: '', file: f4 }); ok(r.s === 400, 'you cannot send someone else\'s upload');
  r = await A.api('POST', '/api/messages', { to: 'gc_dan', body: '', file: f4 }); ok(r.s === 400, 'an upload only goes to the person it was prepared for');
  r = await A.api('POST', `/api/groups/${pg}/messages`, { gif: 'gg' }); ok(r.s === 200 && r.j.file.mime === 'image/gif' && r.j.file.name === 'gg.gif', 'a built-in GIF can be sent to a group');
  const gid = r.j.file.id; r = await B.raw('/api/files/' + gid); ok(r.s === 200 && r.type === 'image/gif', 'members can open it');
  r = await D.raw('/api/files/' + gid); ok(r.s === 404, 'outsiders cannot');
  r = await A.api('POST', '/api/messages', { to: 'gc_ben', gif: 'mate' }); ok(r.s === 200, 'a built-in GIF can be sent in a direct message');
  r = await A.api('POST', '/api/messages', { to: 'gc_ben', gif: '../../package' }); ok(r.s === 400, 'only listed GIFs are accepted');
  r = await N.api('POST', '/api/attachments', { to: 'gc_ben', name: 'a.txt', data: 'eA==' }); ok(r.s === 401, 'uploading needs an account');
} catch (e) { failed++; console.log('FAIL (exception)', e.message); }
srv.kill(); for (const f of [DB, DB + '-wal', DB + '-shm']) try { fs.unlinkSync(f); } catch {}
console.log(`groups: ${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
