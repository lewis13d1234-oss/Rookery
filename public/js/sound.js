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

// Cat voices. A sawtooth "throat" with a pitch contour, run through three moving vowel filters (formants), plus a little breath noise.
// The vowel slides from "ee" towards "ow", which is what makes it a meow rather than a beep. Every piece has its own meow.
// Fields: f0/fp/f1 pitch start/peak/end (Hz), dur seconds, vib/vibD vibrato rate (Hz) and depth (Hz), growl amplitude trill rate (Hz),
// F1/F2 [start, end] formant frequencies (Hz), breath noise level, gain overall level.
export const MEOWS = {
  p: { f0: 620, fp: 960, f1: 700, dur: 0.22, vib: 0, vibD: 0, growl: 0, F1: [450, 800], F2: [2500, 1500], breath: 0.05, gain: 0.71 },   // pawn: a quick little mew
  n: { f0: 480, fp: 880, f1: 460, dur: 0.36, vib: 7, vibD: 14, growl: 26, F1: [420, 900], F2: [2300, 1200], breath: 0.08, gain: 0.40 },   // knight: a trilling "mrrow"
  b: { f0: 430, fp: 780, f1: 420, dur: 0.50, vib: 5, vibD: 10, growl: 0, F1: [380, 850], F2: [2700, 1350], breath: 0.05, gain: 0.36 },  // bishop: a smooth, drawn-out "meee-ow"
  r: { f0: 280, fp: 400, f1: 230, dur: 0.42, vib: 0, vibD: 0, growl: 18, F1: [500, 700], F2: [1500, 900], breath: 0.12, gain: 0.43 },   // rook: a low grumpy "mrow"
  q: { f0: 700, fp: 1320, f1: 740, dur: 0.66, vib: 6, vibD: 22, growl: 0, F1: [400, 950], F2: [2900, 1400], breath: 0.04, gain: 0.585 },  // queen: a long regal "meeeow"
  k: { f0: 210, fp: 320, f1: 160, dur: 0.72, vib: 4, vibD: 6, growl: 14, F1: [450, 650], F2: [1300, 800], breath: 0.14, gain: 0.34 },    // king: a deep rumbling "mrooow"
};
/** Build one meow on any (offline or live) audio context. Returns the end time. Exported so tests can render it offline. */
export function buildMeow(c, dest, type, t, { sharp = false, vol = 0.5 } = {}) {
  const m = MEOWS[type] || MEOWS.p, d = sharp ? m.dur * 0.78 : m.dur, up = sharp ? 1.12 : 1;
  const throat = c.createOscillator(); throat.type = 'sawtooth';
  throat.frequency.setValueAtTime(m.f0, t); throat.frequency.linearRampToValueAtTime(m.fp * up, t + d * 0.32); throat.frequency.exponentialRampToValueAtTime(m.f1, t + d);
  if (m.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = m.vib; lg.gain.value = m.vibD; l.connect(lg); lg.connect(throat.frequency); l.start(t); l.stop(t + d + 0.05); }
  // amplitude: quick attack, a held middle, a soft tail; "growl" wobbles it for the trilling pieces
  const env = c.createGain(); env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(1, t + 0.035); env.gain.setValueAtTime(1, t + d * 0.55); env.gain.exponentialRampToValueAtTime(0.0001, t + d);
  const trill = c.createGain(); trill.gain.value = 1;
  if (m.growl) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = m.growl; lg.gain.value = 0.45; l.connect(lg); lg.connect(trill.gain); l.start(t); l.stop(t + d + 0.05); trill.gain.value = 0.62; }
  // three formant filters in parallel whose centres slide ("ee" -> "ow")
  const mix = c.createGain(); mix.gain.value = 1;
  const fmt = (f0, f1b, q, g) => { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.linearRampToValueAtTime(f1b, t + d * 0.85);
    const gg = c.createGain(); gg.gain.value = g; throat.connect(f); f.connect(gg); gg.connect(mix); };
  fmt(m.F1[0], m.F1[1], 3.2, 1.0); fmt(m.F2[0], m.F2[1], 4.0, 0.75); fmt(3300, 3000, 5, 0.3);
  // breath: filtered noise riding the same envelope
  if (m.breath) { const n = Math.max(1, Math.floor(c.sampleRate * (d + 0.05))), buf = c.createBuffer(1, n, c.sampleRate), ch = buf.getChannelData(0); let seed = 12345; for (let i = 0; i < n; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; ch[i] = (seed / 4294967296) * 2 - 1; }
    const src = c.createBufferSource(); src.buffer = buf; const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = sharp ? 5200 : 3600; nf.Q.value = 0.8; const ng = c.createGain(); ng.gain.value = m.breath * (sharp ? 3.2 : 1) * 3; src.connect(nf); nf.connect(ng); ng.connect(mix); src.start(t); src.stop(t + d + 0.05); }
  const out = c.createGain(); out.gain.value = 5.5 * m.gain * vol; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 6;
  mix.connect(trill); trill.connect(env); env.connect(out); out.connect(lp); lp.connect(comp); comp.connect(dest);
  throat.start(t); throat.stop(t + d + 0.05); return t + d;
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
