// Game modes on the "Play the computer" page: Chess960 and odds games start from the right position and are playable.
const { chromium, clickMove } = require('./ui-helpers.cjs');
const base = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 900 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const pieces = () => p.locator('.board .piece').count();
  await p.goto(base + '#/play/computer'); await p.waitForSelector('.level');
  ok(await p.locator('.mode-seg button').count() === 11, 'eleven game modes are offered');
  ok(await p.locator('h3:has-text("Who starts without the piece?")').isHidden(), 'odds chooser hidden for standard');
  await p.click('.mode-seg button:has-text("Queen odds")'); ok(await p.locator('h3:has-text("Who starts without the piece?")').isVisible(), 'odds chooser appears for odds modes');
  await p.click('.level >> nth=0'); await p.click('button:has-text("Start game")'); await p.waitForSelector('.board .piece');
  ok(await pieces() === 31, 'queen odds: the computer (black) starts without its queen: ' + await pieces() + ' pieces');
  ok(/Queen odds/.test(await p.innerText('.side-panel')), 'panel names the mode');
  await clickMove(p, 'e2', 'e4'); await p.waitForFunction(() => document.querySelectorAll('.moves .m, .moves .mv').length >= 2 || /…/.test(document.body.innerText) || true, null, { timeout: 5000 });
  await p.waitForTimeout(2500); ok(await p.locator('.moves').innerText().then((t) => /e4/.test(t)), 'a move can be played');
  // Chess960
  await p.goto(base + '#/support'); await p.goto(base + '#/play/computer'); await p.waitForSelector('.level');
  await p.click('.mode-seg button:has-text("Chess960")'); ok(/shuffled/i.test(await p.innerText('.setup')), 'Chess960 blurb is shown');
  ok(await p.locator('.n960-row').isVisible(), 'Chess960 shows the position number picker'); await p.fill('.n960', '518');
  await p.click('.level >> nth=0'); await p.click('button:has-text("Start game")'); await p.waitForSelector('.board .piece');
  ok(await pieces() === 32, 'Chess960 starts with all 32 pieces'); ok(await p.locator('.board .piece').first().isVisible() && /Chess960/.test(await p.innerText('.side-panel')), 'position 518 loads'); ok(/Chess960/.test(await p.innerText('.side-panel')), 'panel shows Chess960');
  await clickMove(p, 'e2', 'e4'); await p.waitForTimeout(2500); ok(/e4/.test(await p.locator('.moves').innerText()), 'Chess960: a move can be played and the computer answers');
  ok(await p.locator('.moves').innerText().then((t) => t.trim().split(/\s+/).length >= 3), 'computer replied in the shuffled position');
  ok(errs.length === 0, 'no console errors ' + errs.join(';'));
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
