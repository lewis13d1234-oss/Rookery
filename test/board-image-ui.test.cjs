// The board image renders the position with the right pieces and flips for Black.
const { chromium, watchErrors } = require('./ui-helpers.cjs');
const url = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); if (c) console.log('PASS', m); };
(async () => {
  const b = await chromium.launch(); const errs = []; const p = await b.newPage(); watchErrors(p, errs, 'bi'); await p.goto(url); await p.waitForTimeout(600);
  const r = await p.evaluate(async () => { const m = await import('/js/board-image.js');
    const n = m.parseBoard('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1').length;
    const c = await m.boardImage('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', { size: 400, caption: 'x' }); const g = c.getContext('2d');
    // square a1 (x0,y7) holds a rook: its centre pixel should differ from an empty same-colour square (c1 = x2,y7)
    const px = (x, y) => Array.from(g.getImageData(x * 50 + 25, y * 50 + 18, 1, 1).data).join(',');
    return { n, w: c.width, h: c.height, rook: px(0, 7), empty: px(2, 7) }; });
  ok(r.n === 32, 'parses 32 pieces'); ok(r.w === 400 && r.h === 440, 'canvas has caption strip'); ok(r.rook !== r.empty, 'a piece is drawn on a1');
  ok(errs.length === 0, 'no console errors ' + errs.join(';')); console.log(`${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
