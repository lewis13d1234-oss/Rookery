// Daily games in the browser: challenge a friend, accept, move on the board, see "your move" and the sidebar badge.  (server edition, fresh database)
const { chromium, watchErrors, clickMove } = require('./ui-helpers.cjs');
const base = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
const H = (ip) => ({ 'X-Rookery': '1', 'Content-Type': 'application/json', 'x-forwarded-for': ip });
const reg = (u, ip) => fetch(base + 'api/auth/register', { method: 'POST', headers: H(ip), body: JSON.stringify({ username: u, password: 'correct horse battery' }) });
(async () => {
  await reg('dui_ann', '4.4.4.1'); await reg('dui_ben', '4.4.4.2'); const b = await chromium.launch(); const errs = [];
  const login = async (u) => { const c = await b.newContext({ viewport: { width: 1300, height: 900 } }); const p = await c.newPage(); watchErrors(p, errs, u); await p.goto(base + '#/login'); await p.fill('input[name="username"], input[autocomplete="username"]', u); await p.fill('input[type="password"]', 'correct horse battery'); await p.click('form button[type="submit"], form .btn.primary'); await p.waitForSelector('.user-btn'); return p; };
  const ann = await login('dui_ann'), ben = await login('dui_ben');
  await ann.goto(base + '#/daily'); await ann.waitForSelector('.setup'); ok(/Daily games/.test(await ann.innerText('h1')), 'the Daily games page opens');
  await ann.click('.setup .seg button:has-text("2 days")'); await ann.click('.setup .seg button:has-text("White")'); await ann.fill('.setup input[type="text"]', 'dui_ben'); await ann.click('button:has-text("Create challenge")');
  await ann.waitForSelector('text=Your open challenges'); ok(true, 'the challenge is listed as open');
  await ben.goto(base + '#/daily'); await ben.waitForSelector('.daily-open'); ok(/dui_ann/.test(await ben.innerText('.daily-open')) && /challenged you/.test(await ben.innerText('.daily-open')), 'the friend sees the challenge');
  await ben.click('.daily-open button:has-text("Accept")'); await ben.waitForSelector('.board .piece'); ok(/daily\/\d+/.test(ben.url()), 'accepting opens the game');
  ok(/Waiting for dui_ann/.test(await ben.innerText('.side-panel')), 'Black waits for White to move');
  await ann.goto(base + '#/daily'); await ann.reload(); await ann.waitForSelector('.daily-card.turn'); ok(/Your move/.test(await ann.innerText('.daily-card.turn')), 'White has the game under "Your move"');
  await ann.click('.daily-card.turn'); await ann.waitForSelector('.board .piece'); const sv = ann.waitForResponse((r) => r.url().includes('/move') && r.status() === 200); await clickMove(ann, 'e2', 'e4'); await sv; await ann.waitForFunction(() => /Waiting for/.test(document.querySelector('.side-panel')?.innerText || ''), null, { timeout: 8000 }); ok(true, 'the move is played and saved');
  await ben.waitForTimeout(300); await ben.goto(base + '#/daily'); await ben.reload(); await ben.waitForSelector('.daily-card.turn'); ok(true, 'Black now has a game waiting');
  await ben.waitForFunction(() => document.querySelector('[data-nav="/daily"]')?.getAttribute('data-badge') === '1', null, { timeout: 8000 }); ok(true, 'the Daily link in the sidebar shows a 1');
  await ben.click('.daily-card.turn'); await ben.waitForSelector('.board .piece'); await clickMove(ben, 'e7', 'e5', 'b'); await ben.waitForResponse((r) => r.url().includes('/move'), { timeout: 8000 }).catch(() => {}); await ben.waitForFunction(() => /Waiting for/.test(document.querySelector('.side-panel')?.innerText || ''), null, { timeout: 8000 });
  await ben.click('button:has-text("Resign")'); await ben.click('.modal .btn.danger, .modal .btn.primary, dialog .btn.primary'); await ben.waitForSelector('.result-banner'); ok(/won|lost/i.test(await ben.innerText('.result-banner')), 'resigning ends the game with a result');
  ok(errs.length === 0, 'no console errors ' + errs.join('|')); await b.close(); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
