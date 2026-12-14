// Co-owner rank in the browser: the owner appoints someone, who then gets the tools panel (without owner-only exports) and a badge.
// node test/coowner-ui.test.cjs http://127.0.0.1:3987/   (server started with ROOKERY_ADMIN_USERNAME=boss and an empty database)
const { chromium, watchErrors } = require('./ui-helpers.cjs');
const base = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
const H = { 'X-Rookery': '1', 'Content-Type': 'application/json' };
(async () => {
  const api = async (jar, method, path, body) => { const r = await fetch(base + 'api' + path, { method, headers: { ...H, cookie: jar.c || '' }, body: body ? JSON.stringify(body) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) jar.c = sc.split(';')[0]; return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
  const boss = {}, cora = {};
  await api(boss, 'POST', '/auth/register', { username: 'boss', password: 'correct horse battery', email: 'boss@example.com' });
  const reg = await api(cora, 'POST', '/auth/register', { username: 'cora', password: 'correct horse battery' });
  const r = await api(boss, 'POST', `/admin/users/${reg.user.id}/role`, { role: 'coowner' }); ok(r.status === 200, 'the owner appoints cora as co-owner');
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 900 } }); const errs = []; watchErrors(p, errs, 'c');
  await p.goto(base + '#/login'); await p.fill('input[name="username"], input[autocomplete="username"]', 'cora'); await p.fill('input[type="password"]', 'correct horse battery'); await p.click('form button[type="submit"], form .btn.primary');
  await p.waitForSelector('.owner-panel', { timeout: 8000 }); ok(/Co-owner tools/.test(await p.innerText('.owner-panel .op-head')), 'a co-owner gets the tools panel');
  if ((await p.getAttribute('.op-head', 'aria-expanded')) !== 'true') await p.click('.op-head'); await p.waitForSelector('.op-stats');
  const t = await p.innerText('.owner-panel'); ok(!/Exports/.test(t) && !/Back up now/.test(t), 'exports and backups are hidden from a co-owner');
  await p.goto(base + '#/u/cora'); await p.waitForSelector('.rbadge.coowner'); ok(/co-owner/i.test(await p.innerText('.rbadge.coowner')), 'the co-owner badge shows on their profile');
  await p.goto(base + '#/admin'); await p.waitForSelector('.stat'); ok(/co-owner/.test(await p.innerText('#view')), 'the admin dashboard recognises a co-owner');
  await p.goto(base + '#/u/boss'); await p.waitForSelector('.rbadge.owner'); ok(true, 'the owner keeps their own badge');
  ok(errs.length === 0, 'no console errors ' + errs.join('|')); await b.close(); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
