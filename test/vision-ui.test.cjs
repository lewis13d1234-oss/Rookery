// Board vision trainer: clicking the named square scores, a wrong square does not, the round ends and saves the best.
if (require('fs').readFileSync(require('path').join(__dirname, '../public/js/hidden-pages.js'), 'utf8').match(/HIDDEN_PAGES = \[([^\]]*)\]/)[1].includes("'vision'")) { console.log('SKIPPED: the vision page is switched off in public/js/hidden-pages.js'); process.exit(0); }
const { chromium, watchErrors } = require('./ui-helpers.cjs');
const url = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); if (c) console.log('PASS', m); };
(async () => {
  const b = await chromium.launch(); const errs = []; const p = await b.newPage({ viewport: { width: 1100, height: 900 } }); watchErrors(p, errs, 'vi');
  await p.goto('file://' + url + '#/vision'); await p.waitForTimeout(700);
  ok(await p.locator('.vis-sq').count() === 64, '64 squares');
  await p.locator('button', { hasText: 'Start' }).click();
  const tgt = async () => (await p.locator('.vis-target').innerText()).trim();
  for (let i = 0; i < 3; i++) { const t = await tgt(); await p.locator(`.vis-sq[data-sq="${t}"]`).click(); }
  ok(/Score 3/.test(await p.locator('.vis-stat').nth(1).innerText()), 'three correct clicks score 3');
  const t = await tgt(); const wrong = t === 'a1' ? 'h8' : 'a1'; await p.locator(`.vis-sq[data-sq="${wrong}"]`).click(); ok(/Score 3/.test(await p.locator('.vis-stat').nth(1).innerText()), 'a wrong square does not score');
  await p.locator('button', { hasText: 'As Black' }).click(); ok(await p.locator('.vis-sq').first().getAttribute('data-sq') === 'h1', 'board flips for Black');
  await p.locator('button', { hasText: /Coordinates on/ }).click(); ok(await p.locator('.vis-co').count() === 0, 'coordinates can be hidden');
  await p.waitForTimeout(31500); ok(/correct/.test(await tgt()), 'round ends after 30 seconds');
  ok(await p.evaluate(() => localStorage.getItem('rk_vision_best')) === '3', 'best score saved');
  ok(errs.length === 0, 'no console errors ' + errs.join(';')); console.log(`${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
