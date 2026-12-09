// Blindfold mode hides the pieces in games, a peek button reveals them, and it stays off by default.
const { chromium, clickMove, watchErrors } = require('./ui-helpers.cjs');
const url = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); if (c) console.log('PASS', m); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const open = async (blind) => { const p = await b.newPage({ viewport: { width: 1100, height: 900 } }); watchErrors(p, errs, 'bf');
    await p.addInitScript((v) => localStorage.setItem('rk_prefs', JSON.stringify({ blindfold: v })), blind);
    await p.goto('file://' + url + '#/local'); await p.waitForTimeout(600);
    const st = p.locator('button', { hasText: /^Start|Play/ }).first(); if (await st.count()) await st.click().catch(() => {}); await p.waitForTimeout(500); return p; };
  const vis = (p) => p.evaluate(() => getComputedStyle(document.querySelector('.pc-layer')).opacity);
  let p = await open(false); ok((await vis(p)) === '1', 'pieces visible by default'); ok(!(await p.locator('.peek-btn').isVisible()), 'no peek button when off'); await p.close();
  p = await open(true); ok((await vis(p)) === '0', 'pieces hidden in blindfold mode');
  await clickMove(p, 'e2', 'e4'); await p.waitForTimeout(300); ok(await p.evaluate(() => document.querySelector('.sq-layer') !== null) && (await p.locator('.piece').count()) > 0, 'moves still work while hidden');
  const btn = p.locator('.peek-btn'); ok(await btn.isVisible(), 'peek button shown');
  const bb = await btn.boundingBox(); await p.mouse.move(bb.x + 5, bb.y + 5); await p.mouse.down(); await p.waitForTimeout(100); ok((await vis(p)) === '1', 'holding peek shows the pieces');
  await p.mouse.up(); await p.waitForTimeout(100); ok((await vis(p)) === '0', 'releasing hides them again');
  await p.screenshot({ path: '/tmp/aud/blind.png' }); await p.close();
  ok(errs.length === 0, 'no console errors ' + errs.join(';')); console.log(`${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
