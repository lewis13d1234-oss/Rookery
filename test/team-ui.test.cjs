// 2v2 team chess in real browsers: four players, one board, teammates alternate.
const { chromium, clickMove, watchErrors } = require('./ui-helpers.cjs');
const base = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
async function user(b, name) {
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } }); const p = await ctx.newPage(); const errs = []; watchErrors(p, errs, name); await p.goto(base + '#/register'); await p.waitForSelector('input[autocomplete="username"], input[name="username"]');
  await p.fill('input[autocomplete="username"], input[name="username"]', name); const pw = p.locator('input[type="password"]'); for (let i = 0; i < await pw.count(); i++) await pw.nth(i).fill('correct horse battery');
  const em = p.locator('input[type="email"]'); if (await em.count()) await em.first().fill(name + '@example.com');
  await p.click('form button[type="submit"], form .btn.primary'); await p.waitForTimeout(900); if (await p.locator('.modal-back').count()) { await p.locator('.modal-back .icon-btn').first().click(); await p.waitForTimeout(200); } return { p, errs };
}
(async () => {
  const b = await chromium.launch(); const U = []; for (const n of ['wanda', 'bert', 'wilma', 'bart']) U.push(await user(b, n)); const [W1, B1, W2, B2] = U.map((u) => u.p);
  await W1.goto(base + '#/play'); ok(await W1.locator('a[href="#/team"]').count() > 0, 'the Play page links to 2v2');
  await W1.goto(base + '#/team'); await W1.waitForSelector('button:has-text("Create table")'); await W1.click('button:has-text("Create table")'); await W1.waitForSelector('.team-seats'); const url = W1.url(); ok(/#\/team\/\w+/.test(url), 'creating a table opens it');
  await B1.goto(base + '#/team'); await B1.waitForSelector('button:has-text("Join Black")'); ok(/wanda/.test(await B1.innerText('.team-list')), 'the open table shows in the lobby'); await B1.click('button:has-text("Join Black")'); await B1.waitForSelector('.team-seats');
  await W2.goto(url); await W2.waitForSelector('.team-seats button:has-text("Sit here")'); await W2.locator('.team-seats button:has-text("Sit here")').first().click(); await W2.waitForTimeout(400);
  await B2.goto(url); await B2.waitForSelector('.team-seats'); await B2.waitForSelector('.team-seats button:has-text("Sit here")'); await B2.locator('.team-seats button:has-text("Sit here")').first().click();
  for (const p of [W1, B1, W2, B2]) await p.waitForSelector('.board .piece', { timeout: 8000 });
  const seats = await W1.innerText('.team-seats'); ok(/wanda/.test(seats) && /wilma/.test(seats) && /bert/.test(seats) && /bart/.test(seats), 'all four players are seated');
  ok(/Your move/.test(await W1.innerText('.status')), 'White 1 is told it is their move'); ok(/wanda to move/.test(await W2.innerText('.status')), 'White 2 sees that wanda is to move');
  await clickMove(W2, 'e2', 'e4'); await W2.waitForTimeout(300); ok(!/e4/.test(await W2.innerText('.moves')), 'White 2 cannot move on White 1 turn');
  const step = async (p, a, c) => { await clickMove(p, a, c, (p === B1 || p === B2) ? 'b' : 'w'); await p.waitForTimeout(350); };
  await step(W1, 'e2', 'e4'); await step(B1, 'e7', 'e5'); await step(W2, 'd1', 'h5'); await step(B2, 'b8', 'c6'); await step(W1, 'f1', 'c4'); await step(B1, 'g8', 'f6'); await step(W2, 'h5', 'f7'); await W1.waitForTimeout(600);
  for (const [n, p] of [['White 1', W1], ['Black 2', B2]]) ok(/checkmate/.test(await p.innerText('.result-banner')), n + ' sees the checkmate result');
  ok(/Your team won/.test(await W2.innerText('.result-banner')) && /Your team lost/.test(await B1.innerText('.result-banner')), 'winners and losers are told correctly');
  await W1.fill('input[aria-label="Chat message"]', 'gg team'); await W1.press('input[aria-label="Chat message"]', 'Enter'); await W2.waitForFunction(() => /gg team/.test(document.querySelector('.chat-log')?.innerText || ''), null, { timeout: 4000 }).then(() => ok(true, 'team chat arrives'), () => ok(false, 'team chat arrives'));
  { const card = await W1.locator('.team-chatbox').boundingBox(), inp = await W1.locator('.team-chatbox input').boundingBox(); ok(inp.y >= card.y && inp.y + inp.height <= card.y + card.height + 1, 'the chat box and its input sit inside the card'); }
  const all = U.flatMap((u) => u.errs); ok(all.length === 0, 'no console errors ' + all.join(';').slice(0, 300));
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
