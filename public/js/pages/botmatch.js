// Bot match: pick two computer strengths and watch them play each other. Works in both editions.
import { h, clear, drawToggle } from '../util.js';
import { state } from '../api.js';
import { Board } from '../board.js';
import { Chess, START_FEN } from '/shared/chess.js';
import { toPgn } from '/shared/pgn.js';
import { soundForMove } from '../sound.js';
import { persona } from '../personas.js';
import { engineMove, cancelEngine, LEVELS } from '../engine-client.js';
import { moveList, captured, resultText } from '../game-ui.js';

const SPEEDS = [['Fast', 120], ['Normal', 700], ['Slow', 1600]], MAX_PLY = 300;
export default async function botmatch(root, ctx) {
  ctx.setTitle('Computer vs computer'); ctx.wide();
  let white = 3, black = 3, speed = 1, chess = new Chess(START_FEN), running = false, token = 0, dead = false, over = null, board = null;
  const lv = (id) => LEVELS.find((l) => l.id === id);
  const boardHost = h('div'), movesEl = h('div', { class: 'moves' }), status = h('div', { class: 'muted small', role: 'status' }), banner = h('div'), caps = h('div', { class: 'muted small' }), controls = h('div', { class: 'controls' }), setup = h('div', { class: 'card' });
  const seg = (title, get, set, items) => h('div', { class: 'field' }, h('span', null, title), h('div', { class: 'seg' }, items.map(([id, label]) => h('button', { class: 'btn small' + (get() === id ? ' primary' : ''), type: 'button', 'aria-pressed': get() === id, onclick: () => { set(id); drawSetup(); } }, label))));
  function drawSetup() {
    clear(setup); const lvls = LEVELS.map((l) => [l.id, `${persona(l.id).icon} ${persona(l.id).name} (≈${l.approxElo})`]);
    setup.append(h('h3', null, 'Choose the players'), seg('White', () => white, (v) => { white = v; }, lvls), seg('Black', () => black, (v) => { black = v; }, lvls), seg('Speed', () => speed, (v) => { speed = v; }, SPEEDS.map(([n], i) => [i, n])));
  }
  function refresh() {
    const uci = chess.historyUci(), li = uci.length - 1;
    board.setPosition(chess.fen(), { lastMove: li >= 0 ? [uci[li].slice(0, 2), uci[li].slice(2, 4)] : null, check: chess.inCheck() ? board.kingSquare(chess.turnColor()) : null });
    moveList(movesEl, chess.history(), chess.ply, () => {});
    const cap = captured(chess.fen()); caps.textContent = `White took ${cap.w || '–'} · Black took ${cap.b || '–'}` + (cap.diff ? ` · ${cap.diff > 0 ? 'White' : 'Black'} +${Math.abs(cap.diff)}` : '');
    drawControls();
  }
  function drawControls() {
    clear(controls);
    if (over) controls.append(h('button', { class: 'btn primary', onclick: reset }, '↻ New match'), h('button', { class: 'btn', onclick: analyse }, '🔍 Analyse game'));
    else controls.append(h('button', { class: 'btn primary', onclick: () => (running ? pause() : go()) }, running ? '⏸ Pause' : chess.ply ? '▶ Resume' : '▶ Start'), chess.ply ? h('button', { class: 'btn', onclick: reset }, '↻ Restart') : '');
    controls.append(drawToggle(() => board), h('button', { class: 'btn ghost small', onclick: () => board.flip() }, '⇅ Flip'));
  }
  function analyse() { try { sessionStorage.setItem('rk_analyse_pgn', toPgn({ headers: { White: `Computer (${lv(white).name})`, Black: `Computer (${lv(black).name})` }, moves: chess.history(), result: over?.result || '*' })); } catch (e) { /* ignore */ } ctx.navigate('/analysis'); }
  function pause() { running = false; token++; cancelEngine(); status.textContent = 'Paused.'; drawControls(); }
  function reset() { running = false; token++; cancelEngine(); chess = new Chess(START_FEN); over = null; clear(banner); status.textContent = ''; refresh(); }
  function finish(result, reason) {
    over = { result, reason }; running = false; token++; cancelEngine(); status.textContent = '';
    const r = resultText(result, reason, 'w'); clear(banner); banner.append(h('div', { class: 'result-banner' }, h('h3', null, result === '1-0' ? `${persona(white).name} wins as White` : result === '0-1' ? `${persona(black).name} wins as Black` : 'Draw'), h('div', { class: 'muted' }, `${result} · ${r.sub || reason}`))); refresh();
  }
  async function go() {
    if (running) return; running = true; const my = ++token; drawControls();
    while (running && my === token && !dead) {
      const st = chess.status(); if (st.over) return finish(st.result, st.reason);
      if (chess.ply >= MAX_PLY) return finish('1/2-1/2', 'move limit');
      const cl = chess.claimableDraw(); if (cl) return finish('1/2-1/2', cl === 'threefold' ? 'threefold' : 'fifty');
      const side = chess.turnColor(), level = side === 'w' ? white : black; status.textContent = `${persona(level).name} (${side === 'w' ? 'White' : 'Black'}) is thinking…`;
      const t0 = Date.now();
      try {
        const r = await engineMove(chess.fen(), level, speed === 0 ? 150 : null); if (dead || my !== token) return;
        const wait = Math.max(0, SPEEDS[speed][1] - (Date.now() - t0)); await new Promise((s) => setTimeout(s, wait)); if (dead || my !== token) return;
        const mv = r?.move && chess.move(r.move); if (!mv) return finish('1/2-1/2', 'no move');
        soundForMove(mv, chess.inCheck()); refresh();
      } catch (e) { if (e.message !== 'cancelled') status.textContent = 'The engine stopped: ' + e.message; running = false; drawControls(); return; }
    }
  }
  board = new Board(boardHost, { fen: START_FEN, interactive: false, set: state.prefs?.pieces, coords: true });
  drawSetup(); root.append(h('div', { class: 'game-layout' }, h('div', { class: 'board-col' }, boardHost, caps), h('div', { class: 'side-panel' }, h('h1', null, 'Computer vs computer'), h('p', { class: 'muted' }, 'Pick two strengths and watch them play. Great for seeing how the levels differ.'), setup, controls, status, banner, h('div', { class: 'card flush' }, movesEl))));
  refresh();
  return () => { dead = true; running = false; token++; cancelEngine(); board.destroy(); };
}
