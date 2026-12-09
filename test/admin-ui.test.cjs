// Admin dashboard: Badges tab lists holders by category, Audit log can be searched and filtered.
const { chromium, watchErrors } = require('./ui-helpers.cjs');
const base = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 900 } }); const errs = []; watchErrors(p, errs, 'a');
  await p.goto(base + '#/login'); await p.fill('input[autocomplete="username"], input[name="username"]', 'boss'); await p.fill('input[type="password"]', 'correct horse battery'); await p.click('form button[type="submit"], form .btn.primary'); await p.waitForTimeout(1200);
  await p.goto(base + '#/admin'); await p.waitForTimeout(900);
  await p.locator('[role="tab"], .tabs button', { hasText: 'Badges' }).first().click(); await p.waitForTimeout(900);
  const t = await p.innerText('main, .page, body'); ok(/Game modes/.test(t) && /Board Visionary/.test(t) && /Bug Hunter/.test(t), 'Badges tab lists every category and badge');
  await p.screenshot({ path: '/tmp/aud/admin-badges.png' });
  await p.locator('[role="tab"], .tabs button', { hasText: 'Audit log' }).first().click(); await p.waitForTimeout(900);
  ok(await p.locator('select[aria-label="Action type"] option').count() > 1, 'audit log has an action filter');
  await p.fill('input[aria-label="Search the audit log"]', 'zzzz-nothing'); await p.waitForTimeout(900); ok(/0 entries/.test(await p.innerText('.table caption')), 'searching narrows the audit log');
  ok(errs.length === 0, 'no console errors ' + errs.join(';').slice(0, 200)); console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
