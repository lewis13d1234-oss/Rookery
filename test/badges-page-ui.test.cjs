// The Badges page groups every badge by category.
const { chromium, watchErrors } = require('./ui-helpers.cjs');
const url = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); if (c) console.log('PASS', m); };
(async () => {
  const b = await chromium.launch(); const errs = []; const p = await b.newPage({ viewport: { width: 1100, height: 900 } }); watchErrors(p, errs, 'bp');
  await p.goto('file://' + url + '#/badges'); await p.waitForTimeout(800);
  const groups = await p.locator('.badge-group').count(), tiles = await p.locator('.badge-tile').count();
  ok(groups === 9, 'nine categories (' + groups + ')'); ok(tiles === 55, 'all 55 badges shown once (' + tiles + ')');
  ok(await p.locator('.badge-group h2', { hasText: 'Game modes' }).count() === 1, 'Game modes category present');
  await p.screenshot({ path: '/tmp/aud/badges.png' }); ok(errs.length === 0, 'no console errors ' + errs.join(';'));
  console.log(`${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
