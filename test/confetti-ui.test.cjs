// Confetti appears on celebrate(), cleans itself up, and respects reduced motion.
const { chromium, watchErrors } = require('./ui-helpers.cjs');
const url = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); if (c) console.log('PASS', m); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  let p = await b.newPage(); watchErrors(p, errs, 'cf'); await p.goto(url); await p.waitForTimeout(600);
  await p.evaluate(async () => { (await import('/js/confetti.js')).celebrate(); }); await p.waitForTimeout(300);
  ok(await p.locator('canvas.confetti').count() === 1, 'confetti canvas appears');
  await p.waitForTimeout(3200); ok(await p.locator('canvas.confetti').count() === 0, 'confetti removes itself'); await p.close();
  const ctx = await b.newContext({ reducedMotion: 'reduce' }); p = await ctx.newPage(); await p.goto(url); await p.waitForTimeout(600);
  await p.evaluate(async () => { (await import('/js/confetti.js')).celebrate(); }); await p.waitForTimeout(300);
  ok(await p.locator('canvas.confetti').count() === 0, 'no confetti with reduced motion');
  ok(errs.length === 0, 'no console errors ' + errs.join(';')); console.log(`${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
