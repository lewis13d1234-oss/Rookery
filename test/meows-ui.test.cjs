// Every cat piece has its own meow: play a move with each piece type with a stubbed WebAudio and compare the voices.
const { chromium, clickMove, watchErrors } = require('./ui-helpers.cjs');
const url = process.argv[2];
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); if (c) console.log('PASS', m); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  async function session(pieces, meows) {
    const p = await b.newPage(); watchErrors(p, errs, pieces);
    await p.addInitScript(([pc, mw]) => {
      localStorage.setItem('rk_prefs', JSON.stringify({ pieces: pc, meows: mw, sound: true, volume: 1 })); window.__v = [];
      const param = (o) => new Proxy({ value: 0 }, { get: (t, k) => (k === 'value' ? t.value : (k === 'setValueAtTime' ? (v) => { if (o && o.__f == null) o.__f = v; } : () => {})), set: (t, k, v) => { t[k] = v; return true; } });
      const node = (o) => new Proxy(o || {}, { get: (t, k) => (k in t ? t[k] : (k === 'connect' ? (x) => x : (k === 'frequency' || k === 'gain' || k === 'Q' || k === 'threshold' || k === 'ratio' ? (t[k] = param(t.type === 'sawtooth' ? t : null)) : () => {}))), set: (t, k, v) => { t[k] = v; return true; } });
      window.AudioContext = function () { return { state: 'running', currentTime: 0, sampleRate: 44100, destination: {}, resume() {},
        createOscillator() { const o = { type: '', setPeriodicWave() { o.type = 'sawtooth'; }, start() { if (o.type === 'sawtooth' && (window.__n = (window.__n || 0) + 1) % 2 === 1) window.__v.push(Math.round(o.__f)); }, stop() {} }; return node(o); },
        createPeriodicWave: () => ({}),
        createBuffer() { return { getChannelData: () => new Float32Array(8) }; }, createBufferSource() { return node({}); },
        createGain: () => node({}), createBiquadFilter: () => node({}), createDynamicsCompressor: () => node({}) }; };
    }, [pieces, meows]);
    await p.goto('file://' + url + '#/local'); await p.waitForTimeout(600);
    const start = p.locator('button', { hasText: /^Start|Play/ }).first(); if (await start.count()) await start.click().catch(() => {});
    await p.waitForTimeout(500); return p;
  }
  let p = await session('cat', true);
  const seq = [['e2', 'e4', 'p'], ['e7', 'e5'], ['g1', 'f3', 'n'], ['b8', 'c6'], ['f1', 'c4', 'b'], ['g8', 'f6'], ['e1', 'g1', 'castle'], ['f6', 'e4'], ['d1', 'e2', 'q'], ['d7', 'd5']];
  const voices = {};
  for (const [f, t, tag] of seq) { await p.evaluate(() => { window.__v = []; }); await clickMove(p, f, t); await p.waitForTimeout(250); if (tag) voices[tag] = await p.evaluate(() => window.__v.slice()); }
  console.log(JSON.stringify(voices));
  ok(voices.p?.length === 1 && voices.n?.length === 1 && voices.b?.length === 1 && voices.q?.length === 1, 'each piece plays one meow');
  ok(voices.castle?.length === 2, 'castling meows king then rook');
  ok(new Set([voices.p[0], voices.n[0], voices.b[0], voices.q[0]]).size === 4, 'pawn, knight, bishop and queen sound different');
  await p.close();
  // against the computer: your move and the computer's reply both meow, with a cat-set board
  { const c = await session('cat', true); await c.goto('file://' + url + '#/play/computer'); await c.waitForTimeout(700);
    await c.locator('button', { hasText: 'Start game' }).click(); await c.waitForTimeout(900); await c.evaluate(() => { window.__v = []; });
    await clickMove(c, 'e2', 'e4'); await c.waitForTimeout(3500);
    const v = await c.evaluate(() => window.__v.slice()); ok(v.length >= 2, 'against the computer both sides meow (' + v.length + ' meows: ' + v.join(',') + ')'); ok(v[0] === Math.round(470 * 0.92), 'your pawn move is the pawn mew'); await c.close(); }
  // settings has buttons to hear each meow
  { const c = await session('rook', true); await c.goto('file://' + url + '#/settings'); await c.waitForTimeout(700); await c.evaluate(() => { window.__v = []; });
    const btns = c.locator('.meow-test button'); ok(await btns.count() === 7, 'settings has seven meow preview buttons');
    for (let i = 0; i < 6; i++) await btns.nth(i).click(); const v = await c.evaluate(() => window.__v.slice()); ok(v.length === 6 && new Set(v).size === 6, 'each preview button plays a different meow: ' + v.join(',')); await c.close(); }
  p = await session('rook', true); await p.evaluate(() => { window.__v = []; }); await clickMove(p, 'e2', 'e4'); await p.waitForTimeout(250);
  ok((await p.evaluate(() => window.__v.length)) === 0, 'no meows with other piece sets'); await p.close();
  p = await session('cat', false); await p.evaluate(() => { window.__v = []; }); await clickMove(p, 'e2', 'e4'); await p.waitForTimeout(250);
  ok((await p.evaluate(() => window.__v.length)) === 0, 'meows can be switched off'); await p.close();
  ok(errs.length === 0, 'no console errors ' + errs.join(';'));
  console.log(`${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
