// Crazyhouse pockets: the pieces each side can drop. Click a piece in your pocket and then a highlighted square, or drag it onto the board.
import { h, clear } from './util.js';
import { pieceSvg } from './pieces.js';

const ORDER = ['q', 'r', 'b', 'n', 'p'], NAMES = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };

export function makePockets(board, { set = 'rook', onDrop }) {
  const top = h('div', { class: 'pocket top', 'aria-label': 'Opponent pocket' }), bot = h('div', { class: 'pocket bottom', 'aria-label': 'Your pocket' });
  let st = null, picked = null, ghost = null;
  const stop = () => { picked = null; board.cancelDrop(); if (st) draw(); };
  function pointerSq(e) { return board.sqAt(e); }
  function begin(type, color, e) {
    if (picked === type) { stop(); return; }
    picked = type; board.startDrop(type, color, st.chess.dropTargets(type)); draw();
    const sx = e.clientX, sy = e.clientY; let moved = false;
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return; moved = true;
      if (!ghost) { ghost = h('div', { class: 'pocket-ghost' }); ghost.innerHTML = pieceSvg(color, type, set); document.body.append(ghost); }
      ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px';
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); ghost?.remove(); ghost = null;
      if (!moved) return; // a plain click keeps the piece selected so the next click on a square drops it
      const sq = pointerSq(ev); const ok = sq && board.dropTargets.includes(sq); picked = null; board.cancelDrop(); if (ok) onDrop(type, sq); else draw();
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  }
  function fill(el, color, mine) {
    clear(el); const pk = st.chess.pockets()[color];
    for (const t of ORDER) {
      const n = pk[t]; if (!n) continue; const can = st.drop === color;
      const b = h('button', { class: 'pocket-piece' + (picked === t && mine ? ' picked' : '') + (can ? '' : ' idle'), disabled: !can, 'aria-label': `${n} ${NAMES[t]}${n > 1 ? 's' : ''} in ${mine ? 'your' : 'the opponent\\u2019s'} pocket${can ? '. Press to drop one.' : ''}`, onpointerdown: (e) => { if (e.button !== 0 || !can) return; e.preventDefault(); begin(t, color, e); }, onkeydown: (e) => { if ((e.key === 'Enter' || e.key === ' ') && can) { e.preventDefault(); if (picked === t) stop(); else { picked = t; board.startDrop(t, color, st.chess.dropTargets(t)); draw(); } } } }, h('span', { class: 'pp', html: undefined }), n > 1 ? h('span', { class: 'pn' }, '\\u00d7' + n) : null);
      b.firstChild.innerHTML = pieceSvg(color, t, set); el.append(b);
    }
    if (!el.childNodes.length) el.append(h('span', { class: 'pocket-empty muted small' }, 'pocket empty'));
  }
  function draw() { const mine = st.mine, opp = mine === 'w' ? 'b' : 'w'; fill(top, opp, false); fill(bot, mine, true); }
  return {
    top, bottom: bot,
    /** chess: the game; mine: 'w' or 'b' (the colour shown at the bottom); drop: the colour that may drop right now ('w'/'b'), or null */
    update(chess, mine, drop) { if (picked && !drop) { picked = null; board.cancelDrop(); } st = { chess, mine, drop }; draw(); },
    cancel: stop,
  };
}
