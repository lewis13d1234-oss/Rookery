// Synthesised sound effects (WebAudio) — no audio files, nothing to download.
let ctx = null; let enabled = true; let volume = 0.5; let pack = 'wood'; let meows = false;
export function configureSound(o) { if ('enabled' in o) enabled = o.enabled; if ('volume' in o) volume = o.volume; if ('pack' in o) pack = o.pack; if ('meows' in o) meows = !!o.meows; }
function tone(freq, dur, { type = 'sine', gain = 0.3, slide = 0, delay = 0 } = {}) {
  if (!enabled || pack === 'none') return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * volume, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch {}
}

// Cat voices. A real meow is "mm-ee-ow": it starts closed and nasal ("m"), opens into a bright "ee", then slides down to an open "aa" and
// closes to "oo" while the pitch rises and falls. The throat is a pulse-train (many harmonics, a little raspy jitter), run through
// three narrow moving vowel filters (formants). Every piece has its own meow.
// Fields: f0/fp/f1 pitch start/peak/end (Hz), dur seconds, vib/vibD vibrato rate (Hz) and depth (Hz), growl amplitude trill rate (Hz),
// fs formant scale (smaller cat = higher), rasp pitch jitter (cents), breath noise level, gain overall level.
export const MEOWS = {
  p: { f0: 470, fp: 700, f1: 520, dur: 0.34, vib: 0, vibD: 0, growl: 0, fs: 1.12, rasp: 35, breath: 0.04, gain: 0.7 },   // pawn: a quick kitten "mew"
  n: { f0: 400, fp: 600, f1: 380, dur: 0.55, vib: 0, vibD: 0, growl: 24, fs: 1.0, rasp: 45, breath: 0.06, gain: 0.7 },   // knight: a trilling "mrrow"
  b: { f0: 340, fp: 520, f1: 330, dur: 0.72, vib: 5, vibD: 8, growl: 0, fs: 0.97, rasp: 25, breath: 0.04, gain: 0.7 },   // bishop: a smooth, drawn-out "meee-ow"
  r: { f0: 250, fp: 340, f1: 200, dur: 0.55, vib: 0, vibD: 0, growl: 16, fs: 0.88, rasp: 70, breath: 0.1, gain: 0.7 },   // rook: a low grumpy "mrow"
  q: { f0: 540, fp: 860, f1: 560, dur: 0.92, vib: 6, vibD: 16, growl: 0, fs: 1.06, rasp: 25, breath: 0.03, gain: 0.3 },  // queen: a long regal "meeeow"
  k: { f0: 190, fp: 270, f1: 140, dur: 0.98, vib: 0, vibD: 0, growl: 12, fs: 0.8, rasp: 80, breath: 0.12, gain: 0.6 },    // king: a deep rumbling "mrooow"
};
let _wave = null;
function pulseWave(c) { if (_wave && _wave.c === c) return _wave.w; const N = 48, re = new Float32Array(N), im = new Float32Array(N); for (let n = 1; n < N; n++) im[n] = 1 / Math.pow(n, 1.15); const w = c.createPeriodicWave(re, im); _wave = { c, w }; return w; }
function noiseBuf(c, secs, seed0) { const n = Math.max(1, Math.floor(c.sampleRate * secs)), b = c.createBuffer(1, n, c.sampleRate), ch = b.getChannelData(0); let s = seed0; for (let i = 0; i < n; i++) { s = (s * 1664525 + 1013904223) >>> 0; ch[i] = (s / 4294967296) * 2 - 1; } return b; }
/** Build one meow on any (offline or live) audio context. Returns the end time. Exported so tests can render it offline. */
export function buildMeow(c, dest, type, t, { sharp = false, vol = 0.5 } = {}) {
  const m = MEOWS[type] || MEOWS.p, d = sharp ? m.dur * 0.78 : m.dur, up = sharp ? 1.12 : 1, S = d + 0.06;
  const mix = c.createGain(); mix.gain.value = 1;
  // pitch contour: a short dip into the "m", a quick rise to the peak, then a long fall
  const contour = (o, k) => { const f = o.frequency; f.setValueAtTime(m.f0 * k * 0.92, t); f.linearRampToValueAtTime(m.f0 * k, t + d * 0.1); f.linearRampToValueAtTime(m.fp * up * k, t + d * 0.36); f.exponentialRampToValueAtTime(m.f1 * k, t + d); };
  // two slightly detuned throats + slow random pitch wobble = the rough edge of a real cat voice
  const jit = c.createBufferSource(); jit.buffer = noiseBuf(c, S, 777); const jf = c.createBiquadFilter(); jf.type = 'lowpass'; jf.frequency.value = 55; const jg = c.createGain(); jg.gain.value = m.rasp * (sharp ? 1.6 : 1) * 3; jit.connect(jf); jf.connect(jg);
  const throats = [1, 1.007].map(k => { const o = c.createOscillator(); o.setPeriodicWave(pulseWave(c)); contour(o, k); jg.connect(o.detune);
    if (m.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = m.vib; lg.gain.value = m.vibD; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + S); }
    const g = c.createGain(); g.gain.value = k === 1 ? 0.6 : 0.4; o.connect(g); return { o, g }; });
  jit.start(t); jit.stop(t + S);
  // formants: "mm" (closed, nasal) -> "ee" -> "aa" -> "oo", as [time fraction, F1, F2, F3]
  const V = [[0, 270, 1150, 2500], [0.1, 300, 1500, 2800], [0.24, 400, 2700, 3300], [0.55, 880, 1700, 2900], [0.86, 560, 1050, 2700], [1, 450, 950, 2600]];
  const bank = c.createGain(); bank.gain.value = 1;
  [[1, 8, 1.0], [2, 10, 0.8], [3, 9, 0.35]].forEach(([i, q, gn]) => { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
    V.forEach(([fr, ...F], j) => { const v = F[i - 1] * m.fs, at = t + d * fr * 0.97; j ? f.frequency.linearRampToValueAtTime(v, at) : f.frequency.setValueAtTime(v, at); });
    const g = c.createGain(); g.gain.value = gn; throats.forEach(x => x.g.connect(f)); f.connect(g); g.connect(bank); });
  // a touch of the raw throat so the voice is not only narrow bands, muffled at the start for the nasal "m"
  const raw = c.createGain(); raw.gain.value = 0.09; throats.forEach(x => x.g.connect(raw)); raw.connect(bank);
  const nas = c.createBiquadFilter(); nas.type = 'lowpass'; nas.Q.value = 0.7; nas.frequency.setValueAtTime(700, t); nas.frequency.linearRampToValueAtTime(6000, t + d * 0.2);
  bank.connect(nas); nas.connect(mix);
  // amplitude: soft nasal onset, swell into the vowel, long fall; "growl" wobbles it for the trilling pieces
  const env = c.createGain(); env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(0.3, t + 0.04); env.gain.linearRampToValueAtTime(0.4, t + d * 0.12); env.gain.linearRampToValueAtTime(1, t + d * 0.3); env.gain.setValueAtTime(1, t + d * 0.58); env.gain.exponentialRampToValueAtTime(0.0001, t + d);
  const trill = c.createGain(); trill.gain.value = 1;
  if (m.growl) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = m.growl; lg.gain.value = 0.45; l.connect(lg); lg.connect(trill.gain); l.start(t); l.stop(t + S); trill.gain.value = 0.62; }
  // breath: filtered noise riding the same envelope
  if (m.breath) { const src = c.createBufferSource(); src.buffer = noiseBuf(c, S, 12345); const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = sharp ? 5200 : 3400; nf.Q.value = 0.8; const ng = c.createGain(); ng.gain.value = m.breath * (sharp ? 3.2 : 1) * 3; src.connect(nf); nf.connect(ng); ng.connect(mix); src.start(t); src.stop(t + S); }
  const out = c.createGain(); out.gain.value = 5.5 * m.gain * vol; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7500;
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 6;
  mix.connect(trill); trill.connect(env); env.connect(out); out.connect(lp); lp.connect(comp); comp.connect(dest);
  throats.forEach(x => { x.o.start(t); x.o.stop(t + S); }); return t + d;
}
export function meow(type, { sharp = false, delay = 0 } = {}) {
  if (!enabled || pack === 'none') return;
  try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); volume > 0 && buildMeow(ctx, ctx.destination, type, ctx.currentTime + delay, { sharp, vol: volume }); } catch {}
}
const P = {
  wood: { move: () => { tone(220, 0.07, { type: 'triangle', gain: 0.5, slide: -80 }); }, capture: () => { tone(160, 0.12, { type: 'triangle', gain: 0.7, slide: -90 }); tone(900, 0.03, { type: 'square', gain: 0.1 }); } },
  soft: { move: () => tone(440, 0.08, { gain: 0.25 }), capture: () => { tone(330, 0.12, { gain: 0.35 }); tone(220, 0.12, { gain: 0.25, delay: 0.04 }); } },
  arcade: { move: () => tone(660, 0.06, { type: 'square', gain: 0.12 }), capture: () => { tone(880, 0.05, { type: 'square', gain: 0.15 }); tone(440, 0.09, { type: 'square', gain: 0.15, delay: 0.05 }); } },
};
export function play(kind) {
  const set = P[pack] || P.wood;
  switch (kind) {
    case 'move': return set.move();
    case 'capture': return set.capture();
    case 'check': tone(520, 0.1, { type: 'sawtooth', gain: 0.2 }); return tone(390, 0.18, { type: 'sawtooth', gain: 0.2, delay: 0.09 });
    case 'castle': set.move(); return setTimeout(set.move, 90);
    case 'end': tone(392, 0.2, { gain: 0.3 }); tone(330, 0.25, { gain: 0.3, delay: 0.18 }); return tone(262, 0.4, { gain: 0.3, delay: 0.38 });
    case 'win': [523, 659, 784].forEach((f, i) => tone(f, 0.22, { gain: 0.3, delay: i * 0.12 })); return;
    case 'notify': return tone(880, 0.12, { gain: 0.2 });
    case 'low': return tone(1000, 0.05, { type: 'square', gain: 0.1 });
    case 'wrong': return tone(180, 0.25, { type: 'sawtooth', gain: 0.25, slide: -60 });
    case 'right': tone(600, 0.08, { gain: 0.25 }); return tone(900, 0.12, { gain: 0.25, delay: 0.07 });
  }
}
let liveEl = null;
export function announce(text) { if (typeof document === 'undefined') return; if (!liveEl) { liveEl = document.createElement('div'); liveEl.className = 'sr-only'; liveEl.setAttribute('aria-live', 'assertive'); liveEl.setAttribute('role', 'status'); document.body.append(liveEl); } liveEl.textContent = ''; setTimeout(() => { liveEl.textContent = text; }, 30); }
export function soundForMove(mv, inCheck) { try { announce((mv.color === 'w' ? 'White' : 'Black') + ' plays ' + mv.san + (inCheck && !/[+#]/.test(mv.san) ? ', check' : '')); } catch {} if (meows && mv.piece && !inCheck) { if (mv.flags?.includes('k') || mv.flags?.includes('q')) { meow('k'); return meow('r', { delay: 0.35 }); } return meow(mv.piece, { sharp: !!mv.captured }); } play(inCheck ? 'check' : mv.flags?.includes('k') || mv.flags?.includes('q') ? 'castle' : mv.captured ? 'capture' : 'move'); }
