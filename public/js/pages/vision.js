import { h, toast } from '../util.js';
import { play } from '../sound.js';

const FILES = 'abcdefgh';
const best = { get: () => { try { return +localStorage.getItem('rk_vision_best') || 0; } catch { return 0; } }, set: (n) => { try { localStorage.setItem('rk_vision_best', String(n)); } catch {} } };

export default async function vision(root, ctx) {
  ctx.setTitle('Board vision');
  let side = 'w', coords = true, running = false, score = 0, misses = 0, target = '', left = 30, timer = null;
  const target$ = h('div', { class: 'vis-target', 'aria-live': 'polite' }, 'Ready?'), clock = h('div', { class: 'vis-stat' }), scoreEl = h('div', { class: 'vis-stat' }), bestEl = h('div', { class: 'vis-stat' });
  const grid = h('div', { class: 'vis-board', role: 'group', 'aria-label': 'Board' });
  const flash = (el, cls) => { el.classList.add(cls); setTimeout(() => el.classList.remove(cls), 280); };
  const sqName = (x, y) => FILES[x] + (side === 'w' ? 8 - y : y + 1);
  function draw() {
    grid.replaceChildren(); grid.classList.toggle('vis-hide', !coords);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const n = sqName(side === 'w' ? x : 7 - x, y), el = h('button', { type: 'button', class: 'vis-sq ' + ((x + y) % 2 ? 'dk' : 'lt'), 'aria-label': n, dataset: { sq: n }, onclick: () => pick(n, el) });
      if (coords && (x === 0 || y === 7)) el.append(h('span', { class: 'vis-co' }, x === 0 && y === 7 ? n : x === 0 ? n[1] : n[0]));
      grid.append(el);
    }
  }
  const next = () => { let n; do { n = FILES[Math.floor(Math.random() * 8)] + (1 + Math.floor(Math.random() * 8)); } while (n === target); target = n; target$.textContent = n; };
  function updateStats() { clock.textContent = `Time ${left}s`; scoreEl.textContent = `Score ${score}`; bestEl.textContent = `Best ${best.get()}`; }
  function pick(n, el) {
    if (!running) return;
    if (n === target) { score++; flash(el, 'good'); play('right'); next(); } else { misses++; flash(el, 'bad'); play('wrong'); }
    updateStats();
  }
  function stop() {
    running = false; clearInterval(timer); const prev = best.get(); const isBest = score > prev; if (isBest) best.set(score);
    target$.textContent = `${score} correct`; msg.textContent = isBest ? 'New personal best!' : `Best is ${best.get()}. ${misses} wrong click${misses === 1 ? '' : 's'}.`; msg.className = 'lesson-fb ' + (isBest ? 'ok' : ''); play('end'); updateStats(); startBtn.textContent = 'Play again';
  }
  function start() { score = 0; misses = 0; left = 30; running = true; msg.textContent = ''; startBtn.textContent = 'Restart'; draw(); next(); updateStats(); clearInterval(timer); timer = setInterval(() => { if (!grid.isConnected) { clearInterval(timer); running = false; return; } left--; updateStats(); if (left <= 0) stop(); }, 1000); }
  const msg = h('p', { class: 'lesson-fb' }), startBtn = h('button', { class: 'btn primary large', onclick: start }, 'Start');
  const sideBtn = (c, label) => h('button', { class: 'btn small', 'aria-pressed': String(side === c), onclick: (e) => { side = c; [...e.target.parentElement.children].forEach((b) => b.setAttribute('aria-pressed', String(b === e.target))); draw(); } }, label);
  const coordBtn = h('button', { class: 'btn small', 'aria-pressed': 'true', onclick: () => { coords = !coords; coordBtn.setAttribute('aria-pressed', String(coords)); coordBtn.textContent = coords ? 'Coordinates on' : 'Coordinates off'; draw(); } }, 'Coordinates on');
  root.append(h('h1', null, 'Board vision'), h('p', { class: 'muted' }, 'Find the named square as fast as you can. Thirty seconds, no pieces. Turn coordinates off once the board feels familiar.'),
    h('div', { class: 'vis-wrap' }, h('div', { class: 'vis-main' }, grid), h('div', { class: 'card vis-side' }, target$, h('div', { class: 'vis-stats' }, clock, scoreEl, bestEl), startBtn, msg,
      h('div', { class: 'row', style: { marginTop: '12px', flexWrap: 'wrap' } }, sideBtn('w', 'As White'), sideBtn('b', 'As Black'), coordBtn))));
  draw(); updateStats();
}
