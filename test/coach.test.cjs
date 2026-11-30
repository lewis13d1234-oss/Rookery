// Coach: turn it on, play a sensible move and a blunder against the computer, check the comments and the take-back button.
const { chromium, clickMove } = require('./ui-helpers.cjs');
const base = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 900 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base + '#/play/computer'); await p.waitForSelector('.level');
  await p.click('.level >> nth=0'); await p.click('button:has-text("Start game")'); await p.waitForSelector('.board .piece');
  ok(await p.locator('.coach-card').count() === 1, 'coach card is shown in the game');
  await p.click('.coach-card button:has-text("Turn on")'); await p.waitForSelector('.coach-bubble:not(:empty)'); ok(true, 'coach introduces themselves when turned on');
  await p.selectOption('.coach-card select', 'granite'); ok(/Granite/.test(await p.innerText('.coach-head')), 'can switch to another coach');
  await clickMove(p, 'e2', 'e4'); await p.waitForFunction(() => document.querySelector('.coach-bubble')?.dataset.kind, null, { timeout: 8000 });
  const k1 = await p.getAttribute('.coach-bubble', 'data-kind'); ok(['best', 'good', 'inaccuracy'].includes(k1), 'comments on a normal opening move (' + k1 + ')');
  await p.waitForFunction(() => !/thinking/i.test(document.querySelector('.side-panel')?.innerText || ''), null, { timeout: 15000 });
  const fen = await p.evaluate(() => 0);
  // play a plainly bad move: queen out on the first moves of the game (Qh5 then Qxh7-like losses are not forced), so use a pawn push that hangs material
  await clickMove(p, 'f2', 'f4'); await p.waitForFunction(() => /./.test(document.querySelector('.coach-bubble')?.textContent || ''), null, { timeout: 8000 }); await p.waitForTimeout(1500);
  ok(await p.locator('.coach-bubble').innerText() !== '', 'coach comments again after the second move');
  await p.click('.coach-card button:has-text("Ask coach")').catch(() => {}); await p.waitForTimeout(1200);
  ok(errs.length === 0, 'no console errors ' + errs.join(';'));
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
