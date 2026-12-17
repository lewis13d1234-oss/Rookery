// Titles and name styles in the browser: the owner styles a player from their profile; it shows on the profile and persists.  (server edition, fresh database, owner account "boss")
const { chromium, watchErrors } = require('./ui-helpers.cjs');
const base = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
const H = (ip) => ({ 'X-Rookery': '1', 'Content-Type': 'application/json', 'x-forwarded-for': ip });
const reg = (u, ip) => fetch(base + 'api/auth/register', { method: 'POST', headers: H(ip), body: JSON.stringify({ username: u, password: 'correct horse battery' }) });
(async () => {
  await reg('boss', '9.9.9.1'); await reg('fl_pat', '9.9.9.2'); const b = await chromium.launch(); const errs = [];
  const login = async (u) => { const c = await b.newContext({ viewport: { width: 1300, height: 900 } }); const p = await c.newPage(); watchErrors(p, errs, u); await p.goto(base + '#/login'); await p.fill('input[autocomplete="username"]', u); await p.fill('input[type="password"]', 'correct horse battery'); await p.click('form button[type="submit"], form .btn.primary'); await p.waitForSelector('.user-btn'); return p; };
  const boss = await login('boss'), pat = await login('fl_pat');
  await pat.goto(base + '#/u/fl_pat'); await pat.waitForSelector('.profile-name'); ok(await pat.locator('text=Title & name style').count() === 0, 'a normal player does not get the style button');
  await boss.goto(base + '#/u/fl_pat'); await boss.waitForSelector('.profile-name'); await boss.click('button:has-text("Title & name style")'); await boss.waitForSelector('.modal .flair-prev');
  ok(await boss.locator('.role-chip').count() >= 15, 'the editor offers a set of ready-made roles');
  await boss.click('.role-chip:has-text("Foundation Team")'); await boss.waitForSelector('.flair-prev .utag:has-text("Foundation Team")'); ok(await boss.inputValue('input[aria-label="Title"]') === 'Foundation Team' && await boss.locator('.flair-prev .fx-shimmer').count() === 1, 'one click on Foundation Team fills the title, colours and animations');
  ok(await boss.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.flair-prev .utag')).fontSize) <= 12.5), 'titles are small');
  await boss.fill('input[aria-label="Title"]', 'Legend'); await boss.selectOption('select[aria-label="Name animation"]', 'shimmer'); await boss.selectOption('select[aria-label="Title animation"]', 'shine');
  await boss.waitForSelector('.flair-prev .utag:has-text("Legend")'); ok(await boss.locator('.flair-prev .fx-shimmer').count() === 1, 'the preview shows the title and animation as you edit');
  await boss.click('.modal button:has-text("Save")'); await boss.waitForSelector('.profile-name .utag:has-text("Legend")', { timeout: 8000 }); ok(true, 'after saving, the title sits next to the name on the profile');
  ok(await boss.locator('.profile-name .fx-shimmer').count() === 1 && await boss.locator('.profile-name .tfx-shine').count() === 1, 'with the name and title animations');
  await pat.reload(); await pat.waitForSelector('.profile-name .utag:has-text("Legend")', { timeout: 8000 }); ok(true, 'the player sees it too, after a reload');
  await boss.click('button:has-text("Title & name style")'); await boss.waitForSelector('.modal .flair-prev'); await boss.click('.modal button:has-text("Remove")'); await boss.waitForFunction(() => !document.querySelector('.profile-name .utag'), null, { timeout: 8000 }); ok(true, 'the owner can remove it again');
  ok(errs.length === 0, 'no console errors ' + errs.join('|')); await b.close(); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
