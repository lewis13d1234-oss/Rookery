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

// Cat voices: a sawtooth "voice" run through two band-pass formants, with a pitch contour and optional vibrato.
// Every piece has its own meow: [start Hz, peak Hz, end Hz, seconds, vibrato Hz, formant1, formant2, gain].
export const MEOWS = {
  p: [640, 980, 720, 0.20, 0, 900, 2300, 0.32],   // pawn: a quick little mew
  n: [520, 900, 480, 0.34, 28, 700, 1700, 0.34],  // knight: a trilling "mrrow"
  b: [560, 1040, 560, 0.46, 0, 800, 2600, 0.30],  // bishop: a smooth, drawn-out "meee-ow"
  r: [300, 420, 260, 0.38, 0, 600, 1200, 0.38],   // rook: a low grumpy "mrow"
  q: [720, 1320, 780, 0.58, 6, 1000, 2900, 0.30], // queen: a long regal "meeeow"
  k: [230, 340, 180, 0.62, 4, 500, 1000, 0.42],   // king: a deep rumbling "mrooow"
};
export function meow(type, { sharp = false, delay = 0 } = {}) {
  if (!enabled || pack === 'none') return;
  const m = MEOWS[type] || MEOWS.p;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const [f0, fp, f1, dur, vib, a, b, gain] = m, t = ctx.currentTime + delay, d = sharp ? dur * 0.8 : dur;
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(fp * (sharp ? 1.15 : 1), t + d * 0.35); o.frequency.exponentialRampToValueAtTime(f1, t + d);
    if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = vib; lg.gain.value = fp * 0.05; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + d + 0.05); }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * volume, t + 0.04); g.gain.setValueAtTime(gain * volume, t + d * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    const f1n = ctx.createBiquadFilter(), f2n = ctx.createBiquadFilter(); f1n.type = f2n.type = 'bandpass'; f1n.frequency.value = a; f2n.frequency.value = b; f1n.Q.value = f2n.Q.value = 4;
    const mix = ctx.createGain(); mix.gain.value = 1.4;
    o.connect(f1n); o.connect(f2n); f1n.connect(g); f2n.connect(g); g.connect(mix).connect(ctx.destination);
    o.start(t); o.stop(t + d + 0.05);
    if (sharp) tone(5200, 0.12, { type: 'square', gain: 0.03, delay }); // a little hiss on captures
  } catch {}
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
