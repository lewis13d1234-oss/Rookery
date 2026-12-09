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
  // new owner tools
  const open = async (name) => { const d = p.locator('.owner-panel details', { hasText: name }).first(); if (!(await d.evaluate((e) => e.open))) await d.locator('summary').click(); return d; };
  ok(await p.locator('.owner-panel summary', { hasText: 'Maintenance' }).count() === 1 && await p.locator('.owner-panel summary', { hasText: 'Online now' }).count() === 1 && await p.locator('.owner-panel summary', { hasText: 'New players' }).count() === 1 && await p.locator('.owner-panel summary', { hasText: 'Exports' }).count() === 1, 'panel has Maintenance, Online now, New players and Exports');
  const m = await open('Maintenance'); await m.locator('input').fill('Back soon'); await m.locator('button:has-text("Pause new games")').click(); await p.waitForTimeout(300);
  await p.locator('.modal button.danger, .modal button.primary').last().click(); await p.waitForTimeout(900);
  ok(/New games are paused/.test(await p.innerText('.owner-panel')), 'pausing new games shows the paused state');
  await (await open('Maintenance')).locator('button:has-text("Resume games")').click(); await p.waitForTimeout(900);
  ok(!/New games are paused/.test(await p.innerText('.owner-panel')), 'resuming clears the paused state');
  const on = await open('Online now'); ok(await on.locator('.chip', { hasText: 'boss' }).count() === 1, 'online list shows the owner');
  const np = await open('New players'); ok(await np.locator('.chip', { hasText: 'boss' }).count() === 1, 'new players list shows the newest account');
  const pl = await open('Player'); await pl.locator('input[aria-label="Username"]').fill('boss'); await pl.locator('button:has-text("Look up")').click(); await p.waitForTimeout(700);
  ok(await p.locator('.owner-panel textarea[aria-label="Private note"]').count() === 0, 'no note box for the protected owner account');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }), (await open('Exports')).locator('button:has-text("Players")').click()]);
  ok(/rookery-users-.*\.csv$/.test(dl.suggestedFilename()), 'players export downloads a CSV');
  ok(errs.length === 0, 'no console errors ' + errs.join(';').slice(0, 200));
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
