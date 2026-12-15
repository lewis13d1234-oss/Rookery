// On touch screens the promotion choices must stay open until a piece is chosen (the tap that moves the pawn must not pick the queen).
const { chromium } = require('./ui-helpers.cjs');
const base = process.argv[2] || 'http://127.0.0.1:3987/';
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
  const posts = []; p.on('request', (r) => r.method() === 'POST' && posts.push(r.postData()));
  await p.route('**/api/puzzles/next*', (r) => r.fulfill({ json: { puzzle: { id: 'x', fen: '8/4P1k1/8/8/8/8/8/6K1 w - - 0 1', turn: 'w', kind: 'endgame', mate: null, rating: 1200, themes: [] }, attempt: 'zzz' } }));
  await p.goto(base + '#/puzzles/rated'); await p.waitForSelector('.board .piece'); await p.waitForTimeout(400);
  const bb = await p.locator('.board').first().boundingBox(); const at = (f, r) => [bb.x + (f + .5) * bb.width / 8, bb.y + (8 - r + .5) * bb.height / 8];
  await p.touchscreen.tap(...at(4, 7)); await p.waitForTimeout(150); await p.touchscreen.tap(...at(4, 8)); await p.waitForTimeout(700);
  ok(await p.locator('.promo-choice').count() === 4, 'the four promotion choices stay open after the tap'); ok(posts.length === 0, 'no move was sent yet');
  await p.locator('.promo-choice[aria-label="Promote to knight"]').tap(); await p.waitForTimeout(400);
  ok(posts.some((x) => /e7e8n/.test(x)), 'choosing the knight sends an under-promotion');
  await b.close(); process.exit(fail ? 1 : 0);
})();
