// Opening trainer: the computer plays the book replies, a wrong move is rejected, the full line completes.
if (require('fs').readFileSync(require('path').join(__dirname, '../public/js/hidden-pages.js'), 'utf8').match(/HIDDEN_PAGES = \[([^\]]*)\]/)[1].includes("'train'")) { console.log('SKIPPED: the train page is switched off in public/js/hidden-pages.js'); process.exit(0); }
const { chromium, clickMove, watchErrors } = require('./ui-helpers.cjs');
const url = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); if (c) console.log('PASS', m); };
(async () => {
  const b = await chromium.launch(); const errs = []; const p = await b.newPage({ viewport: { width: 1200, height: 900 } }); watchErrors(p, errs, 'tr');
  await p.goto('file://' + url + '#/train'); await p.waitForTimeout(700);
  ok(await p.locator('a[href="#/train/C50"]').count() === 1, 'trainer lists the Italian Game');
  await p.goto('file://' + url + '#/train/C50'); await p.waitForTimeout(800);   // e4 e5 Nf3 Nc6 Bc4, playing White
  await clickMove(p, 'd2', 'd4'); await p.waitForTimeout(300); ok(/main line/i.test(await p.locator('.lesson-fb').innerText()), 'wrong first move is rejected');
  ok(await p.locator('.piece[data-sq="d2"]').count() === 1, 'the pawn snapped back');
  await clickMove(p, 'e2', 'e4'); await p.waitForTimeout(900); ok(await p.locator('.piece[data-sq="e5"]').count() === 1, 'computer replies with the book move e5');
  await clickMove(p, 'g1', 'f3'); await p.waitForTimeout(900); await clickMove(p, 'f1', 'c4'); await p.waitForTimeout(600);
  ok(/Line complete/.test(await p.locator('.lesson-fb').innerText()), 'line completes');
  await p.goto('file://' + url + '#/train/C50'); await p.waitForTimeout(500); await p.locator('button', { hasText: 'Play Black' }).click(); await p.waitForTimeout(1200);
  ok(await p.locator('.piece[data-sq="e4"]').count() === 1, 'as Black the computer opens e4');
  ok(errs.length === 0, 'no console errors ' + errs.join(';')); console.log(`${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
