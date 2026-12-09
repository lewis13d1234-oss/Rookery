import { h, toast } from '../util.js';
import { RB } from '../learn-common.js';
import { OPENINGS } from '/shared/openings.js';
import { START_FEN } from '/shared/chess.js';
import { play } from '../sound.js';

const clean = (san) => String(san).replace(/[+#!?]/g, '');
const store = { get: () => { try { return JSON.parse(localStorage.getItem('rk_train') || '{}'); } catch { return {}; } }, bump: (k) => { const d = store.get(); d[k] = (d[k] || 0) + 1; try { localStorage.setItem('rk_train', JSON.stringify(d)); } catch {} } };
const trainable = () => OPENINGS.filter((o) => o.moves.length >= 4);

export default async function train(root, ctx) {
  ctx.setTitle('Opening trainer');
  const done = store.get(), fams = new Map();
  for (const o of trainable()) { if (!fams.has(o.family)) fams.set(o.family, []); fams.get(o.family).push(o); }
  root.append(h('h1', null, 'Opening trainer'), h('p', { class: 'muted' }, 'Play the main line from memory. The computer answers with the book moves; a wrong move shows you the right one.'),
    ...[...fams].map(([fam, list]) => h('section', { class: 'card', style: { marginBottom: '14px' } }, h('h2', null, fam),
      h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '8px' } }, list.map((o) => h('a', { class: 'btn' + (done[o.eco + 'w'] || done[o.eco + 'b'] ? ' done' : ''), href: '#/train/' + o.eco }, (done[o.eco + 'w'] || done[o.eco + 'b'] ? '✓ ' : '') + o.name.replace(fam + ': ', '').replace(fam, 'Main line'), h('span', { class: 'muted small' }, ' ' + o.eco)))))));
}

export async function line(root, ctx) {
  const o = OPENINGS.find((x) => x.eco === ctx.params.eco); if (!o) { root.append(h('div', { class: 'notfound' }, h('h1', null, 'Opening not found'), h('a', { class: 'btn primary', href: '#/train' }, 'All openings'))); return; }
  ctx.setTitle(o.name); ctx.wide();
  let color = 'w', rb, i, misses, finished;
  const host = h('div'), msg = h('p', { class: 'lesson-fb' }), prog = h('p', { class: 'muted' }), note = h('p', { class: 'small' }), panel = h('div', { class: 'card lesson-panel' });
  const mine = (idx) => (idx % 2 === 0) === (color === 'w');
  const showNote = (idx) => { note.textContent = o.notes[idx] || ''; };
  const finish = () => { finished = true; msg.className = 'lesson-fb ok'; msg.textContent = 'Line complete — ' + o.name + '. ' + o.idea; store.bump(o.eco + color); play('win'); };
  const progress = () => { prog.textContent = `Move ${Math.min(Math.floor(i / 2) + 1, Math.ceil(o.moves.length / 2))} of ${Math.ceil(o.moves.length / 2)}`; };
  async function bookReply() {
    while (i < o.moves.length && !mine(i)) { await new Promise((r) => setTimeout(r, 380)); if (!rb.apply(o.moves[i])) break; showNote(i); i++; }
    if (i >= o.moves.length) finish(); progress();
  }
  function start() {
    i = 0; misses = 0; finished = false; msg.className = 'lesson-fb'; msg.textContent = 'Your move.'; note.textContent = '';
    if (rb) rb.load(START_FEN, color); else rb = new RB(host, { fen: START_FEN, orientation: color, movable: color, onUserMove: (f, t, p) => {
      if (finished || !mine(i)) return false;
      const cand = rb.g.moves({ verbose: true }).find((m) => m.from === f && m.to === t && (!m.promotion || m.promotion === (p || 'q'))); if (!cand) return false;
      if (clean(cand.san) !== clean(o.moves[i])) { misses++; play('wrong'); msg.className = 'lesson-fb bad';
        if (misses >= 2) { msg.textContent = `The book move is ${o.moves[i]}. Play it to continue.`; rb.board.setArrows?.([]); } else msg.textContent = 'Not the main line — try again.'; return false; }
      rb.apply(o.moves[i]); showNote(i); i++; misses = 0; msg.className = 'lesson-fb'; msg.textContent = 'Good.'; progress();
      if (i >= o.moves.length) finish(); else bookReply(); return true; } });
    if (rb && rb.board.setOrientation) rb.board.setOrientation(color);
    progress(); bookReply();
  }
  const side = (c, label) => h('button', { class: 'btn', onclick: () => { color = c; start(); } }, label);
  panel.append(h('h2', null, o.name), h('p', { class: 'muted' }, o.eco + ' · ' + o.moves.join(' ')), h('div', { class: 'row' }, side('w', 'Play White'), side('b', 'Play Black')), prog, msg, note,
    h('div', { class: 'row', style: { marginTop: '12px' } }, h('button', { class: 'btn primary', onclick: start }, 'Restart'), h('a', { class: 'btn', href: '#/train' }, 'All openings')));
  root.append(h('a', { href: '#/train' }, '← Opening trainer'), h('div', { class: 'game-layout lesson-layout' }, h('div', { class: 'board-col fill' }, host), h('div', { class: 'side-panel' }, panel)));
  start();
}
