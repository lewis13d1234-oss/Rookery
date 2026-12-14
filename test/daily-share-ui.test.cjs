// Daily puzzle share card: after the daily puzzle ends there is a copyable, spoiler-free result.  node test/daily-share-ui.test.cjs file:///.../index.html
const { chromium, watchErrors, clickMove } = require('./ui-helpers.cjs');
const base = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1200, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] }); const p = await c.newPage(); const errs = []; watchErrors(p, errs, 'd');
  await p.goto(base + '#/puzzles/daily'); await p.waitForSelector('.board .piece');
  const sans = await p.evaluate(() => [...document.querySelectorAll('.board .sq, .board [data-sq]')].length);
  // the side to move is shown in the prompt; try every first move of the first piece we can legally move until the result card appears
  const turnWhite = /White to move/.test(await p.innerText('.pz-turn'));
  const squares = await p.evaluate(() => [...document.querySelectorAll('.board .piece')].map((e) => ({ sq: e.dataset.sq || e.closest('[data-sq]')?.dataset.sq, cls: e.className })));
  ok(squares.length > 2, 'the daily puzzle board is shown');
  let shown = false;
  const { Chess } = await import('../shared/chess.js'); const fen = await p.evaluate(() => document.querySelector('[data-fen]')?.dataset.fen || '');
  const g = fen ? new Chess(fen) : null; const moves = g ? g.moves({ verbose: true }) : [];
  for (const mv of moves.slice(0, 12)) { await clickMove(p, mv.from, mv.to); await p.waitForTimeout(700); if (await p.locator('.share-card').count()) { shown = true; break; } if (await p.locator('.pz-msg .pz-ok, .pz-msg .pz-bad').count()) break; }
  if (!moves.length) { console.log('SKIP could not read the puzzle position'); }
  else { ok(shown, 'the result card appears when the daily puzzle ends'); if (shown) { const t = await p.innerText('.share-text'); ok(/Rookery Daily Puzzle \d{4}-\d\d-\d\d/.test(t) && /(Solved|Missed)/.test(t) && /#\/puzzles\/daily/.test(t), 'the result names the day and outcome and links back'); ok(!/[a-h][1-8][a-h][1-8]/.test(t), 'the result never contains the solution'); await p.click('.share-card button:has-text("Copy result")'); await p.waitForTimeout(300); ok((await p.evaluate(() => navigator.clipboard.readText())) === t, 'Copy result puts the text on the clipboard'); } }
  ok(errs.length === 0, 'no console errors ' + errs.join('|')); await b.close(); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
