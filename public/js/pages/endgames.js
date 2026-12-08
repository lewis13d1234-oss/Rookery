import { h, clear, toast } from '../util.js';
import { RB } from '../learn-common.js';
import { engineMove } from '../engine-client.js';
import { play } from '../sound.js';

/** Practice positions. You always play the side to move, and the engine plays the other. */
export const DRILLS = [
  { id: 'kqk', name: 'King and queen vs king', level: 'Essential', fen: '8/8/8/4k3/8/8/3Q4/4K3 w - - 0 1', goal: 'win', limit: 15, tip: 'Cut the king off with the queen a knight\'s move away, then bring your own king up. Watch for stalemate.' },
  { id: 'krk', name: 'King and rook vs king', level: 'Essential', fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', goal: 'win', limit: 30, tip: 'Shrink the box with the rook, keep your king close and use the opposition to force the last check.' },
  { id: 'kbbk', name: 'Two bishops vs king', level: 'Intermediate', fen: '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1', goal: 'win', limit: 40, tip: 'Keep the bishops side by side on neighbouring diagonals and walk the king to a corner.' },
  { id: 'lucena', name: 'Lucena position', level: 'Intermediate', fen: '1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1', goal: 'win', limit: 25, tip: 'Build a bridge: play Rd1+, then Rd4 and shelter your king behind the rook.' },
  { id: 'philidor', name: 'Philidor defence', level: 'Intermediate', fen: '4k3/8/r7/3KP3/8/8/8/R7 b - - 0 1', goal: 'draw', limit: 30, tip: 'Keep the rook on the sixth rank until the pawn advances, then check from behind.' },
];
const store = { get: () => { try { return JSON.parse(localStorage.getItem('rk_endgames') || '{}'); } catch { return {}; } }, set: (id) => { const d = store.get(); d[id] = (d[id] || 0) + 1; try { localStorage.setItem('rk_endgames', JSON.stringify(d)); } catch {} } };

export default async function endgames(root, ctx) {
  ctx.setTitle('Endgame gym');
  const done = store.get();
  root.append(h('h1', null, 'Endgame gym'), h('p', { class: 'muted' }, 'Short practice positions against the computer. Convert the win, or hold the draw, before the move limit runs out.'),
    h('div', { class: 'grid-3' }, DRILLS.map((d) => h('a', { class: 'card lesson-card ' + (done[d.id] ? 'done' : ''), href: '#/endgames/' + d.id },
      h('strong', null, (done[d.id] ? '✓ ' : '') + d.name), h('p', { class: 'muted small' }, `${d.goal === 'win' ? 'Win' : 'Draw'} within ${d.limit} moves · ${d.level}`)))));
}

export async function drill(root, ctx) {
  const d = DRILLS.find((x) => x.id === ctx.params.id); if (!d) { root.append(h('div', { class: 'notfound' }, h('h1', null, 'Drill not found'), h('a', { class: 'btn primary', href: '#/endgames' }, 'All drills'))); return; }
  ctx.setTitle(d.name); ctx.wide();
  const color = d.fen.split(' ')[1]; let rb, over, moves, busy;
  const host = h('div'), status = h('p', { class: 'lesson-fb' }), count = h('p', { class: 'muted' }), panel = h('div', { class: 'card lesson-panel' });
  const update = () => { count.textContent = `Move ${Math.min(moves + 1, d.limit)} of ${d.limit}`; };
  const finish = (ok, msg) => { over = true; status.className = 'lesson-fb ' + (ok ? 'ok' : 'bad'); status.textContent = msg; if (ok) { store.set(d.id); play?.('win'); } };
  const check = () => {
    const st = rb.g.status();
    if (st.over) { const mine = st.result === (color === 'w' ? '1-0' : '0-1'); const draw = st.result === '1/2-1/2'; return finish(d.goal === 'win' ? mine : (draw || mine), mine ? 'Checkmate — well converted!' : draw ? (d.goal === 'draw' ? 'Draw secured — that is the defence.' : `Drawn (${st.reason}). Look for a way to avoid it.`) : 'You lost this one. Try again.'), true; }
    if (moves >= d.limit) return finish(d.goal === 'draw', d.goal === 'draw' ? 'You held on past the move limit — good defence.' : 'Out of moves. Try a quicker plan.'), true;
    return false;
  };
  async function reply() {
    busy = true; await new Promise((r) => setTimeout(r, 350));
    try { const r = await engineMove(rb.g.fen(), 4); if (r?.move) rb.apply(r.move); } catch {}
    busy = false; if (!over) check(); update();
  }
  function start() {
    over = false; busy = false; moves = 0; status.className = 'lesson-fb'; status.textContent = d.goal === 'win' ? 'Your move — find the win.' : 'Your move — hold the draw.';
    if (rb) rb.load(d.fen, color); else rb = new RB(host, { fen: d.fen, orientation: color, movable: color, onUserMove: async (f, t, p) => {
      if (over || busy) return false; const arg = { from: f, to: t, promotion: p || undefined }; if (!rb.apply(arg)) return false; moves++;
      if (!check()) reply(); update(); return true; } });
    update();
  }
  panel.append(h('h2', null, d.name), h('p', { class: 'muted' }, d.goal === 'win' ? `Goal: checkmate within ${d.limit} moves.` : `Goal: draw — survive ${d.limit} moves without losing.`), count, status,
    h('div', { class: 'card', style: { background: 'var(--card2)' } }, h('strong', null, 'Tip'), h('p', { class: 'small', style: { margin: '4px 0 0' } }, d.tip)),
    h('div', { class: 'row', style: { marginTop: '12px' } }, h('button', { class: 'btn primary', onclick: start }, 'Restart'), h('a', { class: 'btn', href: '#/endgames' }, 'All drills')));
  root.append(h('a', { href: '#/endgames' }, '← Endgame gym'), h('div', { class: 'game-layout lesson-layout' }, h('div', { class: 'board-col fill' }, host), h('div', { class: 'side-panel' }, panel)));
  start();
}
