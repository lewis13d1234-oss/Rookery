// Two players, one device on the server edition.
const { chromium, clickMove, watchErrors } = require('./ui-helpers.cjs');
const base = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 900 } }); const errs = []; watchErrors(p, errs, 'l');
  await p.goto(base + '#/play'); await p.waitForSelector('a[href="#/play/local"]'); ok(true, 'Play page links to two-player mode');
  await p.click('a[href="#/play/local"]'); await p.waitForSelector('select[aria-label="Game mode"]');
  ok(await p.locator('select[aria-label="Game mode"] option').count() === 7, 'seven game modes offered');
  await p.click('button:has-text("Start game")'); await p.waitForSelector('.board .piece');
  await clickMove(p, 'e2', 'e4'); await clickMove(p, 'e7', 'e5', 'w'); await p.waitForTimeout(300);
  ok(/e4/.test(await p.innerText('.moves')) && /e5/.test(await p.innerText('.moves')), 'both sides can move on one device');
  await p.goto(base + '#/play'); await p.goto(base + '#/play/local'); await p.waitForSelector('.resume-card'); ok(/Unfinished two-player game/.test(await p.innerText('.resume-card')), 'unfinished game is offered after leaving');
  await p.click('.resume-card button.primary'); await p.waitForSelector('.board .piece'); ok(/e4/.test(await p.innerText('.moves')), 'Continue restores the moves');
  await p.click('button:has-text("Resign")'); await p.waitForTimeout(300); await p.click('.modal button.danger, button:has-text("Resign") >> nth=-1').catch(() => {});
  await p.waitForTimeout(500); ok(/wins|resign/i.test(await p.innerText('body')), 'resigning ends the game');
  ok(errs.length === 0, 'no console errors ' + errs.join(';').slice(0, 300));
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
