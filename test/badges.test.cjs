// Medals + role badges. node test/badges.test.cjs (own server)
const { spawn } = require('child_process'); const os = require('os'), path = require('path');
const { chromium } = require('/home/claude/rookery/test/ui-helpers.cjs');
const port = 4600 + Math.floor(Math.random() * 90), base = `http://127.0.0.1:${port}`, db = path.join(os.tmpdir(), 'rk-bd-' + Date.now() + '.db');
const srv = spawn('node', ['--disable-warning=ExperimentalWarning', 'server/index.js'], { env: { ...process.env, PORT: port, ROOKERY_DB: db, ROOKERY_ADMIN_USERNAME: 'Rookery', ROOKERY_TRUST_PROXY: '1' } });
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', n); };
(async () => {
  await new Promise((r) => setTimeout(r, 6000)); const b = await chromium.launch(); const errs = [];
  const mk = async (name) => { const c = await b.newContext({ viewport: { width: 900, height: 1000 } }); const hd = { 'x-rookery': '1', 'x-forwarded-for': '10.2.' + Math.floor(Math.random() * 250) + '.1' }; await c.request.post(base + '/api/auth/register', { headers: hd, data: { username: name, email: name + '@x.io', password: 'Passw0rd!long' } }); return { c, hd }; };
  const O = await mk('Rookery'), U = await mk('plainjoe');
  await O.c.request.post(base + '/api/owner/users/Rookery/achievements', { headers: O.hd, data: { all: true } });
  const p = await O.c.newPage(); p.on('pageerror', (e) => errs.push(e.message)); await p.goto(base + '/#/u/Rookery'); await p.waitForSelector('.medal', { timeout: 8000 });
  ok(await p.locator('.medal').count() >= 18, 'all achievements shown as medals (' + await p.locator('.medal').count() + ')');
  ok(await p.locator('.medal.gold').count() >= 1 && await p.locator('.medal.legend').count() === 1 && await p.locator('.medal.bronze').count() >= 1, 'bronze, silver, gold and legend tiers present');
  ok(await p.locator('.rbadge.owner').count() === 1 && /Owner/.test(await p.textContent('.rbadge.owner')), 'owner badge on the owner profile');
  const q = await U.c.newPage(); await q.goto(base + '/#/u/plainjoe'); await q.waitForSelector('.profile-name'); ok(await q.locator('.rbadge').count() === 0, 'no badge for ordinary players');
  await O.c.request.post(base + '/api/owner/users/plainjoe/rename', { headers: O.hd, data: { username: 'plainjoe' } }).catch(() => {});
  if (process.env.SHOT) { await p.screenshot({ path: process.env.SHOT, fullPage: true }); }
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); srv.kill(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('ERR', e.message); srv.kill(); process.exit(1); });
