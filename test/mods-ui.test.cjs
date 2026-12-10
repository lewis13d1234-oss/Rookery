// Mod workshop: build a piece from a template, see its moves, break and fix its rules, save it, import/export, then play modded games.
const { chromium, watchErrors } = require('./ui-helpers.cjs');
const url = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); if (c) console.log('PASS', m); };
(async () => {
  const b = await chromium.launch(); const errs = []; const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 } }); await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  const p = await ctx.newPage(); watchErrors(p, errs, 'mods');
  await p.goto('file://' + url + '#/mods'); await p.waitForTimeout(800);
  ok(await p.locator('h1', { hasText: 'Mod workshop' }).count() === 1, 'page opens');
  ok(await p.locator('.mm-preview .mm-sq').count() === 64, 'preview board has 64 squares');
  await p.selectOption('select[aria-label="Start from a template"]', { label: /Cannon/ }.test ? undefined : undefined).catch(() => {});
  await p.selectOption('select[aria-label="Start from a template"]', 'Cannon'); await p.waitForTimeout(300);
  ok((await p.inputValue('textarea[aria-label="Piece rules"]')).includes('cannon(orth)'), 'template fills in the rules');
  const cnt = async () => (await p.locator('.mm-preview .mm-sq.tgt, .mm-preview .mm-sq.cap').count());
  ok(await cnt() === 14, 'a cannon in the middle of an empty board reaches 14 squares (' + await cnt() + ')');
  await p.fill('textarea[aria-label="Piece rules"]', 'slide(all)'); await p.waitForTimeout(200); ok(await cnt() === 27, 'queen rules show 27 squares');
  await p.fill('textarea[aria-label="Piece rules"]', 'fly(all)'); await p.waitForTimeout(200);
  ok(/Unknown move/.test(await p.innerText('.mm-msg')), 'a typo gets a friendly error'); ok(await cnt() === 0, 'no moves shown while the rules are broken');
  await p.fill('textarea[aria-label="Piece rules"]', 'leap(1,2)\nstep(F)'); await p.fill('input[aria-label="Piece name"]', 'Sir Hops'); await p.waitForTimeout(200);
  await p.locator('.mm-preview .mm-sq[aria-label^="a1"]').click(); await p.waitForTimeout(200); ok(await cnt() === 3, 'moving the preview piece to a1 gives 3 moves (' + await cnt() + ')');
  await p.locator('.mm-preview label', { hasText: 'blockers' }).locator('input').check(); await p.waitForTimeout(200);
  ok(await p.locator('.mm-preview .mm-sq .mm-img').count() > 5, 'blockers add pieces to the preview');
  await p.locator('button', { hasText: 'Save piece' }).click(); await p.waitForTimeout(400);
  ok(await p.locator('.mm-item', { hasText: 'Sir Hops' }).count() === 1, 'saved piece appears in the list');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('rk_mod_pieces')).length) === 1, 'saved to local storage');
  // export, then import a clone
  await p.locator('button', { hasText: 'Export all' }).click(); await p.waitForTimeout(300);
  const exported = await p.inputValue('.modal textarea'); ok(/rookeryPieces/.test(exported) && /Sir Hops/.test(exported) && !/"id"/.test(exported), 'export has the piece and no internal id');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.locator('button', { hasText: /^Import$/ }).click(); await p.fill('.modal textarea', exported.replace('Sir Hops', 'Clone <b>x</b>')); await p.locator('.modal button', { hasText: 'Import' }).click(); await p.waitForTimeout(400);
  ok(await p.locator('.mm-item', { hasText: 'Clone' }).count() === 1 && !(await p.locator('.mm-item b').count()), 'import works and strips markup');
  await p.locator('button', { hasText: /^Import$/ }).click(); await p.fill('.modal textarea', '{"pieces":[{"name":"Bad","rules":"nope()"}]}'); await p.locator('.modal button', { hasText: 'Import' }).click(); await p.waitForTimeout(300);
  ok(await p.locator('.mm-item', { hasText: 'Bad' }).count() === 0, 'a piece with bad rules is refused on import'); await p.keyboard.press('Escape');
  // play tab
  await p.locator('.mm-tabs button', { hasText: 'Modded game' }).click(); await p.waitForTimeout(300);
  await p.locator('.mm-presets button', { hasText: 'Amazon queen' }).click(); await p.waitForTimeout(400);
  ok(await p.locator('.mm-slot select[aria-label="Queen"]').evaluate((e) => e.selectedOptions[0].text) === 'Amazon', 'preset puts the Amazon in the queen slot');
  await p.locator('button', { hasText: 'Friend on this device' }).click(); await p.waitForTimeout(200);
  await p.locator('button', { hasText: 'Start modded game' }).click(); await p.waitForTimeout(500);
  ok(await p.locator('.mm-gboard .mm-sq').count() === 64, 'game board shown');
  const sq = (n) => p.locator(`.mm-gboard .mm-sq[aria-label^="${n} "], .mm-gboard .mm-sq[aria-label="${n}"]`).first();
  await sq('e2').click(); ok(await p.locator('.mm-gboard .mm-sq.tgt').count() === 2, 'selecting e2 pawn shows 2 targets');
  await sq('e4').click(); await p.waitForTimeout(300); ok(/Black to move/.test(await p.innerText('.mm-status')), 'turn passes to Black');
  await sq('e7').click(); await sq('e5').click(); await p.waitForTimeout(300);
  await sq('d1').click(); ok(await p.locator('.mm-gboard .mm-sq.tgt, .mm-gboard .mm-sq.cap').count() > 4, 'the Amazon has many moves from d1 after the pawns moved');
  await sq('a3').click().catch(() => {}); await p.waitForTimeout(100);
  // fool's mate with friends ends the game
  await p.locator('button', { hasText: 'Rematch' }).click(); await p.waitForTimeout(300);
  for (const [a, c] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) { await sq(a).click(); await sq(c).click(); await p.waitForTimeout(150); }
  ok(/check/.test(await p.innerText('.mm-status')) && !/wins/.test(await p.innerText('.mm-status')), 'the Amazon can leap to f2 to block, so this is check, not mate (custom pieces change the rules): ' + (await p.innerText('.mm-status')));
  await sq('d1').click(); await sq('f2').click(); await p.waitForTimeout(200); ok(/Black to move/.test(await p.innerText('.mm-status')), 'the Amazon blocks the check by leaping to f2');
  await p.locator('button', { hasText: 'Undo' }).click(); await p.waitForTimeout(200); ok(/White to move/.test(await p.innerText('.mm-status')), 'undo takes the move back');
  await p.locator('button', { hasText: 'Change army' }).click(); await p.waitForTimeout(300);
  // computer game as Black: the computer opens
  await p.locator('.seg button', { hasText: 'Computer' }).click(); await p.locator('.seg button', { hasText: /^Black$/ }).click(); await p.locator('.seg button', { hasText: 'Easy' }).click();
  await p.locator('button', { hasText: 'Start modded game' }).click(); await p.waitForTimeout(1500);
  ok(await p.locator('.mm-moves li').count() === 1, 'the computer opened as White (' + await p.locator('.mm-moves li').count() + ' move)');
  ok(await p.locator('.mm-gboard .mm-sq').first().getAttribute('aria-label').then((s) => /^h1/.test(s)), 'board is flipped for Black');
  ok(errs.length === 0, 'no console errors ' + errs.join(';').slice(0, 300)); console.log(`${pass} passed, ${fail} failed`); await p.screenshot({ path: '/tmp/aud/mods-play.png' }); await b.close(); process.exit(fail ? 1 : 0);
})();
