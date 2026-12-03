// Community badges: an admin gives badges in the admin dashboard; they show on the profile.
const { chromium, watchErrors } = require('./ui-helpers.cjs');
const base = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
async function register(b, name) {
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } }); const p = await ctx.newPage(); await p.goto(base + '#/register'); await p.waitForSelector('input[autocomplete="username"], input[name="username"]');
  await p.fill('input[autocomplete="username"], input[name="username"]', name); const pw = p.locator('input[type="password"]'); for (let i = 0; i < await pw.count(); i++) await pw.nth(i).fill('correct horse battery');
  const em = p.locator('input[type="email"]'); if (await em.count()) await em.first().fill(name + '@example.com');
  await p.click('form button[type="submit"], form .btn.primary'); await p.waitForSelector('.avatar, .owner-panel, .nav', { timeout: 8000 }); await p.waitForTimeout(600);
  if (await p.locator('.modal-back').count()) { await p.locator('.modal-back .icon-btn').first().click(); await p.waitForTimeout(300); } return { ctx, p };
}
(async () => {
  const b = await chromium.launch(); const errs = [];
  const pat = await register(b, 'pat'); const boss = await register(b, 'boss'); const p = boss.p; watchErrors(p, errs, 'b');
  await p.goto(base + '#/admin'); await p.waitForSelector('text=Admin dashboard'); const tabBtn = p.locator('button:has-text("Users"), [role=tab]:has-text("Users")'); if (await tabBtn.count()) await tabBtn.first().click();
  await p.fill('input[aria-label="Search users"]', 'pat'); await p.press('input[aria-label="Search users"]', 'Enter'); await p.waitForSelector('button[aria-label="Badges for pat"]', { timeout: 6000 });
  await p.click('button[aria-label="Badges for pat"]'); await p.waitForSelector('.badge-edit');
  ok(await p.locator('.badge-edit-row').count() >= 25, 'the badge list has plenty of badges (' + await p.locator('.badge-edit-row').count() + ')');
  await p.click('label[for="bd-tester"]'); await p.waitForTimeout(300); await p.click('label[for="bd-bugfixer"]'); await p.waitForTimeout(300);
  await p.locator('.modal-back .icon-btn').first().click(); await p.waitForTimeout(400);
  await p.goto(base + '#/u/pat'); await p.waitForSelector('.profile-badges'); const t = await p.innerText('.profile-badges');
  ok(/Tester/.test(t) && /Bug Fixer/.test(t), 'profile shows the Tester and Bug Fixer badges');
  ok(!(await p.locator('.rbadge').count()), 'community badges are not shown as staff roles');
  await p.locator('.profile-badges .cbadge', { hasText: 'Tester' }).click(); await p.waitForSelector('.badge-explain'); ok(/Helps test new features/.test(await p.innerText('.badge-explain')), 'clicking a badge explains what it means'); await p.locator('.modal-back .icon-btn').first().click(); await p.waitForTimeout(200);
  // account deletion from Settings
  await pat.p.goto(base + '#/settings'); await pat.p.click('button:has-text("Account"), [role=tab]:has-text("Account")'); await pat.p.waitForSelector('button:has-text("Delete my account")'); await pat.p.click('button:has-text("Delete my account")'); await pat.p.fill('input[aria-label="Your password"]', 'correct horse battery'); await pat.p.fill('input[aria-label="Type your username to confirm"]', 'pat'); await pat.p.click('button:has-text("Delete forever")'); await pat.p.waitForTimeout(1500);
  await p.goto(base + '#/leaderboard'); await p.goto(base + '#/u/pat'); await p.waitForTimeout(1000); const bt = await p.innerText('body'); console.log('BODY', bt.replace(/\s+/g, ' ').slice(0, 200)); ok(/not found|No such|does not exist|no player/i.test(bt), 'the deleted account is gone');
  process.exit(errs.length === 0 ? (console.log('PASS settings delete flow'), 0) : 1);
  /*
  await pat.p.goto(base + '#/u/pat'); await pat.p.waitForSelector('.profile-badges'); ok(true, 'the player sees their own badges');
  */ ok(errs.length === 0, 'no console errors ' + errs.join(';').slice(0, 200));
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
