// Shortcuts help, profile insights, FEN/share buttons, install support. node test/features.test.cjs (own server)
const { spawn } = require('child_process'); const os = require('os'), path = require('path'); const WebSocket = require('ws');
const { chromium } = require('/home/claude/rookery/test/ui-helpers.cjs');
const port = 4700 + Math.floor(Math.random() * 90), base = `http://127.0.0.1:${port}`, db = path.join(os.tmpdir(), 'rk-ft-' + Date.now() + '.db');
const srv = spawn('node', ['--disable-warning=ExperimentalWarning', 'server/index.js'], { env: { ...process.env, PORT: port, ROOKERY_DB: db, ROOKERY_TRUST_PROXY: '1' } });
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', n); }; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await sleep(6000); const b = await chromium.launch(); const errs = [];
  const mk = async (name) => { const c = await b.newContext({ viewport: { width: 1100, height: 1000 } }); const hd = { 'x-rookery': '1', 'x-forwarded-for': '10.3.' + Math.floor(Math.random() * 250) + '.1' }; await c.request.post(base + '/api/auth/register', { headers: hd, data: { username: name, email: name + '@x.io', password: 'Passw0rd!long' } }); return { c, ck: (await c.cookies()).map((k) => `${k.name}=${k.value}`).join('; ') }; };
  const A = await mk('alpha1'), B = await mk('beta22');
  const mf = await fetch(base + '/manifest.webmanifest'); ok(mf.ok && /manifest\+json/.test(mf.headers.get('content-type')) && (await mf.json()).icons.length === 2, 'web app manifest served');
  for (const f of ['/img/icon-192.png', '/img/icon-512.png', '/img/apple-touch-icon.png', '/sw.js']) ok((await fetch(base + f)).ok, f + ' served');
  const open = (ck) => new Promise((res) => { const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: { cookie: ck, origin: base } }); ws.msgs = []; ws.on('message', (d) => ws.msgs.push(JSON.parse(d))); ws.on('open', () => res(ws)); });
  const wa = await open(A.ck), wb = await open(B.ck); const q = { t: 'quick', initial: 300, inc: 0, rated: false }; wa.send(JSON.stringify(q)); wb.send(JSON.stringify(q));
  let gm; for (let i = 0; i < 100 && !gm; i++) { gm = wa.msgs.find((m) => m.t === 'game'); await sleep(50); } const g = gm.game; const white = g.white.name === 'alpha1' ? wa : wb, black = white === wa ? wb : wa;
  // black's tab is in the background when white moves -> the tab title should flash
  const bp = await (g.black.name === 'alpha1' ? A : B).c.newPage(); bp.on('pageerror', (e) => errs.push(e.message)); await bp.goto(`${base}/#/game/${g.id}`); await bp.waitForSelector('.board', { timeout: 8000 });
  await bp.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); }); await sleep(300);
  white.send(JSON.stringify({ t: 'move', id: g.id, uci: 'e2e4' })); await sleep(1500);
  ok(/Your move|moved/.test(await bp.title()), 'background tab title flashes when it is your move (' + (await bp.title()) + ')');
  await bp.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await sleep(300); ok(!/Your move|moved/.test(await bp.title()), 'and goes back to normal when you return');
  await sleep(200);
  // (e2e4 already played above)
 await sleep(300); black.send(JSON.stringify({ t: 'move', id: g.id, uci: 'e7e5' })); await sleep(300); black.send(JSON.stringify({ t: 'resign', id: g.id })); await sleep(800);
  const w = g.white.name; const ins = await (await fetch(`${base}/api/users/${w}/insights`)).json(); ok(ins.total === 1 && ins.wins === 1 && ins.winRate === 100 && ins.bestStreak === 1, 'insights count the finished game');
  ok(ins.firstMove === 'e4', 'insights know the favourite first move (' + ins.firstMove + ')');
  const p = await (w === 'alpha1' ? A : B).c.newPage(); p.on('pageerror', (e) => errs.push(e.message)); await p.goto(`${base}/#/u/${w}`); await p.waitForSelector('.insights', { timeout: 8000 }); ok(/best win streak/.test(await p.textContent('.insights')), 'profile shows the Insights card');
  await p.keyboard.press('?'); await p.waitForSelector('.shortcuts', { timeout: 3000 }); ok(/Move the square cursor/.test(await p.textContent('.shortcuts')), '? opens the keyboard shortcuts help'); await p.keyboard.press('Escape'); await sleep(200); ok(await p.locator('.shortcuts').count() === 0, 'Escape closes it');
  await p.goto(`${base}/#/game/${g.id}`); await p.waitForSelector('button:has-text("FEN")', { timeout: 8000 }); ok(await p.locator('button:has-text("Share")').count() === 1, 'finished game has Copy FEN and Share buttons');
  await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.getRegistration().then((r) => !!r), null, { timeout: 8000 }).catch(() => {}); ok(await p.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())), 'service worker registered (installable)');
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); srv.kill(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('ERR', e.message); srv.kill(); process.exit(1); });
