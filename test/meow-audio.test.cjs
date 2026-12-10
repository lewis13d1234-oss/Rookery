// Renders every cat meow offline and measures the audio: it is audible, has the right pitch for each piece, and the pieces really sound different.
const { chromium, watchErrors } = require('./ui-helpers.cjs');
const url = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); if (c) console.log('PASS', m); };
(async () => {
  const b = await chromium.launch(); const errs = []; const p = await b.newPage(); watchErrors(p, errs, 'audio'); await p.goto(url); await p.waitForTimeout(700);
  const res = await p.evaluate(async () => {
    const { buildMeow, MEOWS } = await import('/js/sound.js'); const out = {}; const SR = 44100;
    const render = async (type, sharp) => { const c = new OfflineAudioContext(1, SR, SR); buildMeow(c, c.destination, type, 0, { sharp, vol: 0.5 }); return (await c.startRendering()).getChannelData(0); };
    const f0at = (d, at) => { // autocorrelation pitch estimate around time `at` (seconds)
      const s = Math.floor(at * SR), n = 2048; let best = 0, bl = 0; for (let lag = Math.floor(SR / 1500); lag < Math.floor(SR / 120); lag++) { let r = 0; for (let i = 0; i < n; i++) r += d[s + i] * d[s + i + lag]; if (r > best) { best = r; bl = lag; } } return SR / bl; };
    for (const t of Object.keys(MEOWS)) {
      const d = await render(t, false); let peak = 0, sum = 0, last = 0; for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; sum += d[i] * d[i]; if (a > 0.02) last = i; }
      const dur = MEOWS[t].dur, mid = f0at(d, dur * 0.34);
      const cap = await render(t, true); let capLast = 0; for (let i = 0; i < cap.length; i++) if (Math.abs(cap[i]) > 0.02) capLast = i;
      out[t] = { peak, rms: Math.sqrt(sum / d.length), tail: last / SR, mid, capTail: capLast / SR, dur, nan: d.some((x) => Number.isNaN(x)) };
    }
    return out;
  });
  console.log(JSON.stringify(Object.fromEntries(Object.entries(res).map(([k, v]) => [k, { peak: +v.peak.toFixed(2), rms: +v.rms.toFixed(3), f0: Math.round(v.mid), tail: +v.tail.toFixed(2) }]))));
  for (const [t, v] of Object.entries(res)) { ok(!v.nan, t + ': no NaN samples'); ok(v.peak > 0.2 && v.peak <= 0.98, `${t}: audible without clipping (peak ${v.peak.toFixed(2)})`); ok(v.rms > 0.03, `${t}: has real energy (rms ${v.rms.toFixed(3)})`); ok(v.tail > v.dur * 0.6 && v.tail < v.dur + 0.1, `${t}: lasts about ${v.dur}s (${v.tail.toFixed(2)}s audible)`); ok(v.capTail < v.tail, `${t}: capture version is snappier`); }
  const f = Object.fromEntries(Object.entries(res).map(([k, v]) => [k, v.mid]));
  ok(f.q > f.p && f.p > f.n && f.n > f.b && f.b > f.r && f.r > f.k, `pitch order queen > pawn > knight > bishop > rook > king (${Object.entries(f).map(([k, v]) => k + Math.round(v)).join(' ')})`);
  const vals = Object.values(f).sort((a, c) => a - c); let distinct = true; for (let i = 1; i < vals.length; i++) if (vals[i] / vals[i - 1] < 1.06) distinct = false; ok(distinct, 'every piece has a clearly different pitch (at least 6% apart)');
  ok(res.k.tail > res.p.tail * 2.5, 'the king meow is much longer than the pawn mew');
  ok(errs.length === 0, 'no console errors ' + errs.join(';')); console.log(`${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
