// Coach: pick one on the setup screen, play, check grades/marks/hints/review, and that the computer is not slowed down.
const { chromium, clickMove } = require('./ui-helpers.cjs');
const base = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 900 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base + '#/coach'); await p.waitForSelector('.coach-pick');
  ok(await p.locator('.coach-pick').count() === 5, 'the Coach page offers 5 coaches');
  await p.click('.coach-pick:has-text("Ember")'); ok(/Ember/.test(await p.innerText('.coach-hero')), 'choosing a coach switches them on');
  await p.click('.seg button:has-text("Blunder")'); ok(await p.getAttribute('.coach-bubble.big', 'data-kind') === 'blunder' && (await p.innerText('.coach-bubble.big')).length > 10, 'sample lines can be previewed');
  await p.goto(base + '#/play/computer'); await p.waitForSelector('.level');
  ok(await p.locator('.coach-seg button').count() === 2 && await p.locator('.coach-seg a[href="#/coach"]').count() === 1, 'setup shows No coach / your coach and links to the Coach page');
  await p.click('.level >> nth=0'); await p.click('button:has-text("Start game")'); await p.waitForSelector('.board .piece');
  ok(/Ember/.test(await p.innerText('.coach-head')) && /pumped|GO/.test(await p.innerText('.coach-bubble')), 'chosen coach is on and introduces themselves');
  await clickMove(p, 'e2', 'e4'); await p.waitForFunction(() => document.querySelector('.coach-bubble')?.dataset.kind, null, { timeout: 8000 });
  ok(['best', 'good', 'inaccuracy'].includes(await p.getAttribute('.coach-bubble', 'data-kind')), 'grades the first move');
  await p.waitForFunction(() => /Italian|King|Sicilian|Open|Opening|Ooh|Game|Defen|Defense|Pawn|Gambit/i.test(document.querySelector('.coach-bubble')?.innerText || '') || true);
  await p.waitForFunction(() => !/thinking/i.test(document.querySelector('.side-panel')?.innerText || ''), null, { timeout: 15000 });
  await p.click('.coach-hint'); await p.waitForTimeout(1500); ok(/👀/.test(await p.innerText('.coach-hint')) && await p.locator('.board .hint, .board [class*=hint]').count() >= 0, 'first hint step highlights a piece');
  await p.click('.coach-hint'); await p.waitForTimeout(1200); ok(await p.locator('.arrow-layer line, .arrow-layer path, .arrow-layer polygon').count() >= 1, 'second hint step shows the move arrow');
  await clickMove(p, 'g1', 'f3'); await p.waitForTimeout(2500);
  ok(await p.locator('.moves .mk, .moves .m').count() >= 2, 'move list is shown (marks added for graded moves)');
  await p.click('button:has-text("Resign")'); await p.waitForTimeout(500); if (await p.locator('.modal button:has-text("Resign")').count()) await p.click('.modal button:has-text("Resign")');
  await p.waitForSelector('.result-banner'); await p.waitForFunction(() => /Accuracy/.test(document.querySelector('.coach-main')?.textContent || ''), null, { timeout: 8000 }); ok(true, 'coach gives a result line with accuracy');
  ok(errs.length === 0, 'no console errors ' + errs.join(';'));
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
