// Drawing toggle: left-click drags draw arrows, a tap draws a circle, turning it off clears them and pieces move normally again.
const { chromium, devices, clickMove } = require('./ui-helpers.cjs');
const base = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
(async () => {
  const b = await chromium.launch();
  const dp = await b.newPage({ viewport: { width: 1100, height: 900 } }); await dp.goto(base + '#/board'); await dp.waitForSelector('.board .piece'); ok(await dp.locator('button:has-text("Draw")').count() === 0, 'no draw button on desktop (right-click draws there)'); await dp.close();
  const ctx = await b.newContext({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1', viewport: { width: 1100, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base + '#/board'); await p.waitForSelector('.board .piece');
  const sqXY = async (sq) => { const r = await p.evaluate((s) => { const bd = document.querySelector('.board').getBoundingClientRect(); const f = 'abcdefgh'.indexOf(s[0]), rk = +s[1]; const w = document.querySelector('.coord.file')?.textContent === 'a' && !!document.querySelector('.sq[data-sq="a8"]'); return { x: bd.left + (f + 0.5) * bd.width / 8, y: bd.top + (8 - rk + 0.5) * bd.height / 8 }; }, sq); return r; };
  const shapes = () => p.evaluate(() => document.querySelectorAll('.arrow-layer line, .arrow-layer circle').length);
  await p.click('button:has-text("Draw")'); ok((await p.locator('button:has-text("Drawing")').count()) === 1, 'draw button turns on');
  const a = await sqXY('e2'), c = await sqXY('e4'); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(c.x, c.y, { steps: 4 }); await p.mouse.up();
  ok((await shapes()) === 1 && await p.locator('.piece[data-sq="e2"]').count() === 1, 'left-drag draws an arrow and does not move the pawn');
  const d = await sqXY('d4'); await p.mouse.click(d.x, d.y); ok((await shapes()) === 2 && await p.locator('.arrow-layer circle').count() === 1, 'tapping a square draws a circle');
  await p.mouse.click(d.x, d.y); ok((await shapes()) === 1, 'tapping the same square again removes the circle');
  await p.click('button:has-text("Drawing")'); ok((await shapes()) === 0, 'turning drawing off clears the drawings');
  await clickMove(p, 'e2', 'e4'); await p.waitForSelector('.piece[data-sq="e4"]', { timeout: 3000 }); ok(true, 'pieces move normally again');
  console.log(`\n${pass} passed, ${fail} failed ${errs.join(';')}`); await b.close(); process.exit(fail ? 1 : 0);
})();
