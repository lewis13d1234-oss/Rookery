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
      const param = (o) => ({ value: 0, setValueAtTime(v) { if (o && o.__f == null) o.__f = v; }, exponentialRampToValueAtTime() {} });
      window.AudioContext = function () { return { state: 'running', currentTime: 0, destination: {}, resume() {},
        createOscillator() { const o = { type: '', connect: (x) => x, start() { if (o.type === 'sawtooth') window.__v.push(Math.round(o.__f)); }, stop() {} }; o.frequency = param(o); return o; },
        createGain() { return { gain: param(), connect: (x) => x }; }, createBiquadFilter() { return { type: '', frequency: { value: 0 }, Q: { value: 0 }, connect: (x) => x }; } }; };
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
  p = await session('rook', true); await p.evaluate(() => { window.__v = []; }); await clickMove(p, 'e2', 'e4'); await p.waitForTimeout(250);
  ok((await p.evaluate(() => window.__v.length)) === 0, 'no meows with other piece sets'); await p.close();
  p = await session('cat', false); await p.evaluate(() => { window.__v = []; }); await clickMove(p, 'e2', 'e4'); await p.waitForTimeout(250);
  ok((await p.evaluate(() => window.__v.length)) === 0, 'meows can be switched off'); await p.close();
  ok(errs.length === 0, 'no console errors ' + errs.join(';'));
  console.log(`${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
