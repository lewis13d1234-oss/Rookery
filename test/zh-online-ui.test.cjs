// Crazyhouse online in two real browsers: capture, pocket, click-to-drop, and the opponent sees it.
const { chromium, clickMove, watchErrors } = require('./ui-helpers.cjs');
const base = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
async function user(b, name) {
  const ctx = await b.newContext({ viewport: { width: 1200, height: 950 } }); const p = await ctx.newPage(); const errs = []; watchErrors(p, errs, name); await p.goto(base + '#/register'); await p.waitForSelector('input[autocomplete="username"], input[name="username"]');
  await p.fill('input[autocomplete="username"], input[name="username"]', name); const pw = p.locator('input[type="password"]'); for (let i = 0; i < await pw.count(); i++) await pw.nth(i).fill('correct horse battery');
  const em = p.locator('input[type="email"]'); if (await em.count()) await em.first().fill(name + '@example.com');
  await p.click('form button[type="submit"], form .btn.primary'); await p.waitForTimeout(900); if (await p.locator('.modal-back').count()) { await p.locator('.modal-back .icon-btn').first().click(); await p.waitForTimeout(200); } return { p, errs };
}
(async () => {
  const b = await chromium.launch(); const A = await user(b, 'zhwhite'), B = await user(b, 'zhblack'); const [a, c] = [A.p, B.p];
  for (const p of [a, c]) { await p.goto(base + '#/play'); await p.waitForSelector('button:has-text("Crazyhouse")'); await p.click('button:has-text("Crazyhouse")'); await p.locator('.tc-groups button').first().click(); }
  for (const p of [a, c]) await p.waitForSelector('.board .piece', { timeout: 10000 });
  ok(await a.locator('.pocket').count() === 2 && await c.locator('.pocket').count() === 2, 'both players see pockets');
  const isWhite = (p) => p.locator('.piece[data-sq="e1"]').first().evaluate((el) => /, 700%/.test(el.style.transform));
  const wp = (await isWhite(a)) ? a : c; const bp = wp === a ? c : a;
  const step = async (p, f, t) => { await clickMove(p, f, t, p === wp ? 'w' : 'b'); await p.waitForTimeout(350); };
  await step(wp, 'e2', 'e4'); await step(bp, 'd7', 'd5'); await step(wp, 'e4', 'd5'); await step(bp, 'd8', 'd5'); await step(wp, 'b1', 'c3'); await step(bp, 'd5', 'a5'); await step(wp, 'g1', 'f3'); await step(bp, 'g8', 'f6');
  ok(await wp.locator('.pocket.bottom .pocket-piece').count() === 1, 'White has the captured pawn in their pocket'); ok(await bp.locator('.pocket.top .pocket-piece').count() === 1, 'Black sees White\'s pocket too');
  await wp.click('.pocket.bottom .pocket-piece'); await wp.waitForTimeout(150); const box = await wp.locator('.board').boundingBox(); await wp.mouse.click(box.x + box.width * 4.5 / 8, box.y + box.height * 3.5 / 8); await wp.waitForTimeout(600);
  ok(/P@e5/.test(await wp.innerText('.moves')) && /P@e5/.test(await bp.innerText('.moves')), 'the drop shows on both screens'); ok(await wp.locator('.pocket.bottom .pocket-piece').count() === 0, 'the pocket is empty after dropping');
  const errs = [...A.errs, ...B.errs]; ok(errs.length === 0, 'no console errors ' + errs.join(';').slice(0, 300));
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
