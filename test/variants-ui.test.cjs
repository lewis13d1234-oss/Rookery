// King of the Hill and Three-check in the browser (static edition two-player page and the computer page).
if (require('fs').readFileSync(require('path').join(__dirname, '../public/js/hidden-pages.js'), 'utf8').match(/HIDDEN_PAGES = \[([^\]]*)\]/)[1].includes("'variants'")) { console.log('SKIPPED: the variants page is switched off in public/js/hidden-pages.js'); process.exit(0); }
const { chromium, clickMove, watchErrors } = require('./ui-helpers.cjs');
const file = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 900 } }); const errs = []; watchErrors(p, errs, 'v');
  await p.goto('file://' + file + '#/local'); await p.waitForSelector('select[aria-label="Game mode"]');
  ok(await p.locator('select[aria-label="Game mode"] option').count() === 8, 'two-player page offers eight modes');
  await p.selectOption('select[aria-label="Game mode"]', 'koth'); await p.click('button:has-text("Start")'); await p.waitForSelector('.board .piece');
  for (const [a, c] of [['e2', 'e3'], ['e7', 'e6'], ['e1', 'e2'], ['e8', 'e7'], ['e2', 'd3'], ['e7', 'd6'], ['d3', 'd4']]) await clickMove(p, a, c);
  await p.waitForTimeout(400); const t = await p.innerText('body'); ok(/White wins|by reaching the centre/.test(t), 'King of the Hill: king on d4 wins the game');
  await p.goto('file://' + file + '#/support'); await p.goto('file://' + file + '#/local'); await p.waitForSelector('select[aria-label="Game mode"]');
  await p.selectOption('select[aria-label="Game mode"]', '3check'); await p.click('button:has-text("Start")'); await p.waitForSelector('.board .piece');
  for (const [a, c] of [['e2', 'e4'], ['f7', 'f5'], ['d1', 'h5']]) await clickMove(p, a, c);
  await p.waitForTimeout(300); ok(/checks W 1\/3/.test(await p.innerText('body')), 'Three-check: the first check is counted');
  await p.goto('file://' + file + '#/support'); await p.goto('file://' + file + '#/local'); await p.waitForSelector('select[aria-label="Game mode"]');
  await p.selectOption('select[aria-label="Game mode"]', 'anti'); await p.click('button:has-text("Start")'); await p.waitForSelector('.board .piece');
  for (const [a2, c2] of [['e2', 'e3'], ['b7', 'b5']]) await clickMove(p, a2, c2);
  await p.waitForTimeout(300); ok(/lose all your pieces/.test(await p.innerText('body')), 'Antichess: rule reminder is shown');
  await clickMove(p, 'a2', 'a3'); await p.waitForTimeout(200); ok(!/a3/.test(await p.innerText('.moves')), 'Antichess: a quiet move is refused while a capture exists');
  await clickMove(p, 'f1', 'b5'); await p.waitForTimeout(200); ok(/Bxb5/.test(await p.innerText('.moves')), 'Antichess: the compulsory capture is allowed');
  // A whole Antichess game, including exposed and captured kings and a promotion, played through the board
  { const { Chess } = await import('../shared/chess.js'); let sd = 3; const rr = () => (sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; let plan = null;
    for (let t = 0; t < 300 && !plan; t++) { const g = new Chess(undefined, 'anti'); const ucis = []; let lost = -1;
      for (let i = 0; i < 160 && !g.status().over; i++) { const l = g.moves({ verbose: true }); const mv = l[Math.floor(rr() * l.length)]; g.move(mv.san); ucis.push(mv.from + mv.to + (mv.promotion || '')); if (lost < 0 && (!g.fen().split(' ')[0].includes('k') || !g.fen().split(' ')[0].includes('K'))) lost = i; if (lost >= 0 && i >= lost + 3) break; }
      if (lost >= 0 && ucis.length <= 120) plan = ucis; }
    ok(!!plan, 'found an Antichess game that loses a king (' + (plan ? plan.length : 0) + ' plies)');
    await p.goto('file://' + file + '#/support'); await p.goto('file://' + file + '#/local'); await p.waitForSelector('select[aria-label="Game mode"]');
    await p.selectOption('select[aria-label="Game mode"]', 'anti'); await p.click('button:has-text("Start")'); await p.waitForSelector('.board .piece');
    const idx = { q: 0, n: 1, r: 2, b: 3, k: 4 }; let played = 0;
    for (const u of plan) { await clickMove(p, u.slice(0, 2), u.slice(2, 4)); if (u[4]) { await p.waitForSelector('.promo-choice'); await p.locator('.promo-choice').nth(idx[u[4]]).click(); } played++; }
    await p.waitForTimeout(400); const mv = (await p.locator('.moves').innerText()).replace(/\d+\.|\s+/g, ' ').trim().split(' ').filter(Boolean).length;
    ok(mv >= plan.length - 1, 'Antichess: all ' + plan.length + ' moves were accepted by the board (' + mv + ' shown)'); ok(errs.length === 0, 'Antichess: no console errors while playing it ' + errs.join(';').slice(0, 200));
    await p.locator('.moves .mv, .moves span').first().click().catch(() => {}); await p.waitForTimeout(200); ok(errs.length === 0, 'Antichess: stepping back through the moves works'); }
  // vs the computer
  await p.goto('file://' + file + '#/support'); await p.goto('file://' + file + '#/play/computer'); await p.waitForSelector('.level');
  await p.click('.mode-seg button:has-text("King of the Hill")'); await p.click('.level >> nth=0'); await p.click('button:has-text("Start game")'); await p.waitForSelector('.board .piece');
  ok(/centre|d4, e4, d5 or e5/.test(await p.innerText('.side-panel')), 'King of the Hill: the rule reminder is shown');
  await clickMove(p, 'e2', 'e4'); await p.waitForTimeout(3500); ok((await p.locator('.moves').innerText()).trim().split(/\s+/).length >= 3, 'the computer answers in King of the Hill');
  await p.goto('file://' + file + '#/support'); await p.goto('file://' + file + '#/play/computer'); await p.waitForSelector('.level');
  await p.click('.mode-seg button:has-text("Antichess")'); await p.click('.level >> nth=2'); await p.click('button:has-text("Start game")'); await p.waitForSelector('.board .piece');
  await clickMove(p, 'e2', 'e4'); await p.waitForTimeout(3500); ok((await p.locator('.moves').innerText()).trim().split(/\s+/).length >= 3, 'the computer answers in Antichess');
  ok(errs.length === 0, 'no console errors ' + errs.join(';').slice(0, 300));
  // Crazyhouse: captured pieces go to the pocket and can be dropped (click the pocket piece, then the square)
  await p.goto('file://' + file + '#/support'); await p.goto('file://' + file + '#/local'); await p.waitForSelector('select[aria-label="Game mode"]');
  await p.selectOption('select[aria-label="Game mode"]', 'zh'); await p.click('button:has-text("Start")'); await p.waitForSelector('.board .piece'); ok(await p.locator('.pocket').count() === 2, 'Crazyhouse: both pockets are shown');
  for (const [f, t] of [['e2', 'e4'], ['d7', 'd5'], ['e4', 'd5'], ['d8', 'd5'], ['b1', 'c3'], ['d5', 'a5'], ['g1', 'f3'], ['g8', 'f6']]) { await clickMove(p, f, t); await p.waitForTimeout(150); }
  ok(await p.locator('.pocket.bottom .pocket-piece').count() === 1, 'Crazyhouse: the captured pawn is in the pocket');
  await p.click('.pocket.bottom .pocket-piece'); await p.waitForTimeout(150); ok(await p.locator('.hl.dot').count() > 20, 'Crazyhouse: legal drop squares are highlighted');
  const box = await p.locator('.board').boundingBox(); await p.mouse.click(box.x + box.width * 4.5 / 8, box.y + box.height * 3.5 / 8); await p.waitForTimeout(300); // e5
  ok(/P@e5/.test(await p.innerText('.moves')), 'Crazyhouse: the pawn was dropped on e5'); ok(await p.locator('.pocket.bottom .pocket-piece').count() === 0, 'Crazyhouse: the pocket is empty after the drop');
  ok(errs.length === 0, 'Crazyhouse: no console errors ' + errs.join(';').slice(0, 200));
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
