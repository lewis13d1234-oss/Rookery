// Owner panel: shows mail status, game-mode switches, test email button.
const { chromium, watchErrors } = require('./ui-helpers.cjs');
const base = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 900 } }); const errs = []; watchErrors(p, errs, 'o');
  await p.goto(base + '#/register'); await p.waitForSelector('input[autocomplete="username"], input[name="username"]');
  await p.fill('input[autocomplete="username"], input[name="username"]', 'boss'); const pw = p.locator('input[type="password"]'); for (let i = 0; i < await pw.count(); i++) await pw.nth(i).fill('correct horse battery');
  const em = p.locator('input[type="email"]'); if (await em.count()) await em.first().fill('boss@example.com');
  await p.click('form button[type="submit"], form .btn.primary'); await p.waitForSelector('.owner-panel', { timeout: 8000 }); if (await p.locator('.modal-back').count()) { await p.locator('.modal-back .icon-btn').first().click(); await p.waitForTimeout(300); }
  if ((await p.getAttribute('.op-head', 'aria-expanded')) !== 'true') await p.click('.op-head'); await p.waitForSelector('.op-stats');
  const t = await p.innerText('.owner-panel'); ok(/email NOT delivered/.test(t) && /ROOKERY_SMTP_USER/.test(t), 'panel warns that email is not being delivered');
  ok(/Online game modes/.test(t) && /Antichess/.test(t) && /King of the Hill/.test(t), 'panel lists the online game modes');
  ok(await p.locator('.owner-panel button:has-text("Send test email")').count() === 1, 'test email button present');
  await p.locator('.owner-panel input[aria-label$="Antichess available"]').click(); await p.waitForTimeout(900);
  ok(!(await p.locator('.owner-panel input[aria-label$="Antichess available"]').isChecked()), 'switching a mode off sticks after the panel reloads');
  await p.locator('.owner-panel button:has-text("Send test email")').click(); await p.waitForTimeout(600); ok(/Not sent|sent/.test(await p.innerText('body')), 'test email gives feedback');
  ok(errs.length === 0, 'no console errors ' + errs.join(';').slice(0, 200));
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
