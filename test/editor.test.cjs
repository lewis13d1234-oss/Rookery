// Position editor, both editions. node test/editor.test.cjs <index.html>  (static)  |  SERVER=http://127.0.0.1:PORT node test/editor.test.cjs
const { chromium } = require('/home/claude/rookery/test/ui-helpers.cjs');
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', n); };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1100, height: 900 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const url = process.env.SERVER || 'file://' + require('path').resolve(process.argv[2]); await p.goto(url + '#/editor'); await p.waitForSelector('.ed-sq');
  ok(await p.locator('.ed-sq').count() === 64, 'board has 64 squares');
  ok((await p.inputValue('input[aria-label="FEN"]')).startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq'), 'starts from the start position');
  await p.click('button:has-text("Clear board")'); ok(/exactly one king/.test(await p.textContent('[role=status]')), 'empty board is flagged');
  await p.click('button[aria-label="White king"]'); await p.click('.ed-sq[aria-label^="e1"]'); await p.click('button[aria-label="Black king"]'); await p.click('.ed-sq[aria-label^="e8"]');
  await p.click('button[aria-label="White rook"]'); await p.click('.ed-sq[aria-label^="a1"]'); await p.click('button[aria-label="Black pawn"]'); await p.click('.ed-sq[aria-label^="a7"]');
  ok(/valid/.test(await p.textContent('[role=status]')), 'two kings makes it valid');
  const f = await p.inputValue('input[aria-label="FEN"]'); ok(f.startsWith('4k3/p7/8/8/8/8/8/R3K3 w Q'), 'FEN reflects the placed pieces and castling right (' + f + ')');
  await p.selectOption('select[aria-label="Side to move"]', 'b'); ok((await p.inputValue('input[aria-label="FEN"]')).includes(' b '), 'side to move changes');
  await p.click('button[aria-label="Erase pieces"]'); await p.click('.ed-sq[aria-label^="a7"]'); ok((await p.inputValue('input[aria-label="FEN"]')).startsWith('4k3/8/'), 'eraser removes a piece');
  await p.click('button[aria-label="Move pieces"]'); await p.click('.ed-sq[aria-label^="a1"]'); await p.click('.ed-sq[aria-label^="a2"]'); ok((await p.inputValue('input[aria-label="FEN"]')).startsWith('4k3/8/8/8/8/8/R7/4K3'), 'move tool relocates a piece');
  await p.fill('input[aria-label="FEN"]', '8/5k2/8/8/8/8/2K5/7Q w - - 0 1'); await p.click('button:has-text("Load FEN")'); ok(await p.locator('.ed-sq[aria-label^="h1 white queen"]').count() === 1, 'Load FEN fills the board');
  await p.click('button:has-text("Analyse this position")'); await p.waitForTimeout(1500);
  await p.waitForSelector('.piece', { timeout: 8000 }); ok(/#\/(analysis|board)/.test(p.url()) && await p.locator('.piece').count() === 3, 'Analyse opens the analysis board with the 3 pieces from the editor (' + p.url().split('#')[1] + ')');
  ok(errs.length === 0, 'no page errors ' + errs.join('|'));
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
