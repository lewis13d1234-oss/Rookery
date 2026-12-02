// King of the Hill and Three-check in the browser (static edition two-player page and the computer page).
const { chromium, clickMove, watchErrors } = require('./ui-helpers.cjs');
const file = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 900 } }); const errs = []; watchErrors(p, errs, 'v');
  await p.goto('file://' + file + '#/local'); await p.waitForSelector('select[aria-label="Game mode"]');
  ok(await p.locator('select[aria-label="Game mode"] option').count() === 5, 'two-player page offers five modes');
  await p.selectOption('select[aria-label="Game mode"]', 'koth'); await p.click('button:has-text("Start")'); await p.waitForSelector('.board .piece');
  for (const [a, c] of [['e2', 'e3'], ['e7', 'e6'], ['e1', 'e2'], ['e8', 'e7'], ['e2', 'd3'], ['e7', 'd6'], ['d3', 'd4']]) await clickMove(p, a, c);
  await p.waitForTimeout(400); const t = await p.innerText('body'); ok(/White wins|by reaching the centre/.test(t), 'King of the Hill: king on d4 wins the game');
  await p.goto('file://' + file + '#/support'); await p.goto('file://' + file + '#/local'); await p.waitForSelector('select[aria-label="Game mode"]');
  await p.selectOption('select[aria-label="Game mode"]', '3check'); await p.click('button:has-text("Start")'); await p.waitForSelector('.board .piece');
  for (const [a, c] of [['e2', 'e4'], ['f7', 'f5'], ['d1', 'h5']]) await clickMove(p, a, c);
  await p.waitForTimeout(300); ok(/checks W 1\/3/.test(await p.innerText('body')), 'Three-check: the first check is counted');
  await p.goto('file://' + file + '#/support'); await p.goto('file://' + file + '#/local'); await p.waitForSelector('select[aria-label="Game mode"]');
  await p.selectOption('select[aria-label="Game mode"]', 'anti'); await p.click('button:has-text("Start")'); await p.waitForSelector('.board .piece');
  for (const [a2, c2] of [['e2', 'e3'], ['b7', 'b5']]) await clickMove(p, a2, c2);
  await p.waitForTimeout(300); ok(/lose all your pieces/.test(await p.innerText('body')), 'Antichess: rule reminder is shown');
  await clickMove(p, 'a2', 'a3'); await p.waitForTimeout(200); ok(!/a3/.test(await p.innerText('.moves')), 'Antichess: a quiet move is refused while a capture exists');
  await clickMove(p, 'f1', 'b5'); await p.waitForTimeout(200); ok(/Bxb5/.test(await p.innerText('.moves')), 'Antichess: the compulsory capture is allowed');
  // vs the computer
  await p.goto('file://' + file + '#/support'); await p.goto('file://' + file + '#/play/computer'); await p.waitForSelector('.level');
  await p.click('.mode-seg button:has-text("King of the Hill")'); await p.click('.level >> nth=0'); await p.click('button:has-text("Start game")'); await p.waitForSelector('.board .piece');
  ok(/centre|d4, e4, d5 or e5/.test(await p.innerText('.side-panel')), 'King of the Hill: the rule reminder is shown');
  await clickMove(p, 'e2', 'e4'); await p.waitForTimeout(3500); ok((await p.locator('.moves').innerText()).trim().split(/\s+/).length >= 3, 'the computer answers in King of the Hill');
  ok(errs.length === 0, 'no console errors ' + errs.join(';').slice(0, 300));
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
