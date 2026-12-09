// A short burst of confetti for wins. Skipped when animations are off or the system asks for reduced motion.
import { state } from './api.js';
let last = 0;
export function celebrate() {
  try {
    if (state.prefs && state.prefs.animations === false) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const now = Date.now(); if (now - last < 4000) return; last = now;
    const c = document.createElement('canvas'); c.className = 'confetti'; c.setAttribute('aria-hidden', 'true');
    const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; c.width = W * dpr; c.height = H * dpr;
    c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:200';
    document.body.append(c); const g = c.getContext('2d'); g.scale(dpr, dpr);
    const cols = ['#fbd98a', '#d8932a', '#f4efe3', '#e8654a', '#6bbf8a', '#7aa7e8'];
    const ps = Array.from({ length: 140 }, (_, i) => { const a = (-0.5 + (i % 2 ? 0.25 : -0.25) * Math.random()) * Math.PI + (Math.random() - 0.5) * 1.4; const v = 9 + Math.random() * 10;
      return { x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.62, vx: Math.cos(a - Math.PI / 2) * v * (Math.random() * 1.2), vy: Math.sin(a - Math.PI / 2) * v - 4, w: 6 + Math.random() * 6, h: 4 + Math.random() * 5, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: cols[i % cols.length] }; });
    const t0 = performance.now();
    (function frame(t) { const k = (t - t0) / 2600; g.clearRect(0, 0, W, H);
      for (const p of ps) { p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; g.save(); g.globalAlpha = Math.max(0, 1 - k * k); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore(); }
      if (k < 1) requestAnimationFrame(frame); else c.remove(); })(t0);
  } catch {}
}
