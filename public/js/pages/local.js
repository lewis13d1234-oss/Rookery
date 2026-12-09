// Two players, one device (server edition). Full rules, all game modes, optional clock and board auto-flip, takebacks, PGN export and analysis hand-off.
// Generated from the offline edition's page; keep the two in step.
import { h, clear, toast, confirmBox, download, fmtClock, drawToggle } from '../util.js';
import { state } from '../api.js';
import { Board } from '../board.js';
import { makePockets } from '../pockets.js';
import { Chess, START_FEN } from '/shared/chess.js';
import { chess960Fen, RACE_FEN, HORDE_FEN } from '/shared/modes.js';
import { toPgn } from '/shared/pgn.js';
import { soundForMove, play } from '../sound.js';
import { moveList, captured, resultText, clockEl, paintClock } from '../game-ui.js';

// Server edition: only the unfinished game is kept on this device (localStorage); finished games are not saved.
const saveGame = () => {};
const LK = 'rk_local_game';
const saveLocal = (v) => { try { v ? localStorage.setItem(LK, JSON.stringify(v)) : localStorage.removeItem(LK); } catch { /* storage unavailable */ } };
function resumeCard(_k, title, detail, onResume) {
  let r = null; try { r = JSON.parse(localStorage.getItem(LK) || 'null'); } catch { /* ignore */ }
  if (!r || !r.moves?.length) return document.createDocumentFragment();
  const el = h('div', { class: 'card resume-card' }, h('div', { class: 'row' }, h('div', { class: 'grow' }, h('strong', null, title), h('div', { class: 'muted small' }, detail(r))),
    h('button', { class: 'btn primary', onclick: () => onResume(r) }, 'Continue'), h('button', { class: 'btn ghost', onclick: () => { saveLocal(null); el.remove(); } }, 'Discard')));
  return el;
}
const profiles = () => (state.user ? [{ name: state.user.username }] : []);
const activeProfile = () => ({ name: state.user ? state.user.username : 'White' });
const TCS = [['No clock', 0, 0], ['1+0', 60, 0], ['3+2', 180, 2], ['5+0', 300, 0], ['10+0', 600, 0], ['15+10', 900, 10]];
export default async function local(root, ctx) {
  ctx.setTitle('Two players'); ctx.wide();
  let tcIdx = 0, flip = localStorage.getItem('rk_autoflip') === '1'; let cleanup = () => {};
  const names = profiles().map((p) => p.name); const act = activeProfile().name; const other = names.find((n) => n !== act) || 'Guest';
  const sel = (def) => { const el = h('select', { 'aria-label': 'Player name' }, [...new Set([...names, 'Guest', 'Guest 2'])].map((n) => h('option', { value: n }, n))); el.value = def; return el; };
  const wsel = sel(act), bsel = sel(other === act ? 'Guest' : other);
  const setup = h('div', { class: 'card setup' }); const tcBox = h('div', { class: 'seg' });
  const draw = () => { clear(tcBox); TCS.forEach(([t], i) => tcBox.append(h('button', { class: tcIdx === i ? 'active' : '', onclick: () => { tcIdx = i; draw(); } }, t))); };
  draw();
  const modeSel = h('select', { 'aria-label': 'Game mode' }, [['standard', 'Standard'], ['chess960', 'Chess960 (shuffled back rank)'], ['koth', 'King of the Hill'], ['3check', 'Three-check'], ['anti', 'Antichess (captures are compulsory)'], ['zh', 'Crazyhouse (drop captured pieces)'], ['race', 'Racing Kings (no checks, race to rank 8)'], ['horde', 'Horde (36 pawns vs a normal army)']].map(([v, t]) => h('option', { value: v }, t)));
  if (ctx.query?.mode && [...modeSel.options].some((o) => o.value === ctx.query.mode)) modeSel.value = ctx.query.mode;
  const fl = h('input', { type: 'checkbox', checked: flip, onchange: () => { flip = fl.checked; try { localStorage.setItem('rk_autoflip', flip ? '1' : '0'); } catch {} } });
  setup.append(h('h1', null, 'Two players, one device'), h('p', { class: 'muted' }, 'Pass the device back and forth, or sit side by side. Full rules, with an optional clock.'), h('div', { class: 'row' }, h('label', { class: 'field' }, h('span', null, 'White'), wsel), h('label', { class: 'field' }, h('span', null, 'Black'), bsel)), h('h3', null, 'Clock'), tcBox,
    h('label', { class: 'check', style: { marginTop: '14px' } }, fl, ' Turn the board after every move'), h('label', { class: 'field', style: { marginTop: '14px' } }, h('span', null, 'Game mode'), modeSel), h('div', { style: { marginTop: '20px' } }, h('button', { class: 'btn primary large', onclick: start }, 'Start game')));
  const rc = resumeCard('local', 'Unfinished two-player game', (r) => `${r.o.white} vs ${r.o.black} \u00b7 ${Math.ceil(r.moves.length / 2)} moves`, (r) => { clear(root); cleanup = game(root, { ...r.o, resume: r, again: () => { cleanup(); clear(root); root.append(setup); } }); });
  root.append(rc, setup);
  function start() { clear(root); window.scrollTo(0, 0); const [, initial, inc] = TCS[tcIdx]; cleanup = game(root, { startFen: modeSel.value === 'chess960' ? chess960Fen() : modeSel.value === 'race' ? RACE_FEN : modeSel.value === 'horde' ? HORDE_FEN : START_FEN, variant: ['koth', '3check', 'anti', 'zh', 'race', 'horde'].includes(modeSel.value) ? modeSel.value : null, initial, inc, flip, white: wsel.value, black: bsel.value, again: () => { cleanup(); clear(root); root.append(setup); } }); }
  return () => cleanup();
}
function game(root, o) {
  const chess = new Chess(o.startFen || START_FEN, o.variant || null); if (o.resume) for (const m of o.resume.moves) chess.move(m); let over = null, viewPly = null, clocks = o.resume ? o.resume.clocks : [o.initial * 1000, o.initial * 1000], last = Date.now(), timer, board;
  const topClock = clockEl(), botClock = clockEl(), host = h('div'), movesEl = h('div', { class: 'moves' }), banner = h('div'), actions = h('div', { class: 'controls' }), turnEl = h('strong');
  const nm = (c) => (c === 'w' ? 'White' : 'Black');
  const strip = (c, clk) => h('div', { class: 'pstrip row', style: { justifyContent: 'space-between', padding: '6px 0' } }, h('strong', null, c === 'w' ? '\u2654 ' + o.white : '\u265a ' + o.black), clk);
  const top = h('div'), bot = h('div');
  root.append(h('div', { class: 'game-layout' }, h('div', { class: 'board-col' }, top, host, bot), h('div', { class: 'side-panel' }, h('div', { class: 'card' }, turnEl, h('div', { class: 'muted small' }, o.initial ? `Clock ${o.initial / 60}+${o.inc}` : 'No clock')), banner, h('div', { class: 'card' }, h('div', { class: 'panel-title' }, 'Moves'), movesEl), h('div', { class: 'card' }, actions))));
  const strips = () => { clear(top); clear(bot); const bottom = board.o.orientation, topc = bottom === 'w' ? 'b' : 'w'; top.append(strip(topc, topClock)); if (pockets) top.append(pockets.top); if (pockets) bot.append(pockets.bottom); bot.append(strip(bottom, botClock)); pockets?.update(chess, bottom, !over && viewPly == null ? chess.turnColor() : null); };
  board = new Board(host, { blindable: true, kingPromo: chess.variant === 'anti', orientation: 'w', set: state.prefs.pieces, coords: state.prefs.coords !== false, animate: state.prefs.animations !== false, interactive: true, movableColor: 'w', legalTargets: (sq) => chess.targets(sq), onMove: onUser, onDrop: (type, sq) => onUser(sq, sq, null, type.toUpperCase() + '@' + sq) });
  const pockets = chess.variant === 'zh' ? makePockets(board, { set: state.prefs.pieces, onDrop: (type, sq) => onUser(sq, sq, null, type.toUpperCase() + '@' + sq) }) : null;
  strips();
  const fenAt = (n) => { const g = new Chess(o.startFen || START_FEN, chess.variant); chess.history().slice(0, n).forEach((s) => g.move(s)); return g.fen(); };
  const goto = (n) => { viewPly = n == null || n >= chess.ply ? null : Math.max(0, n); refresh(false); };
  function refresh(animate = true) {
    const fen = viewPly == null ? chess.fen() : fenAt(viewPly); const hist = chess.history(), uci = chess.historyUci(), li = (viewPly ?? hist.length) - 1; const g = new Chess(fen, chess.variant);
    board.setPosition(fen, { lastMove: li >= 0 ? (uci[li].includes('@') ? [uci[li].slice(2)] : [uci[li].slice(0, 2), uci[li].slice(2, 4)]) : null, check: g.inCheck() ? board.kingSquare(g.turnColor()) : null, animate });
    board.setInteractive(!over && viewPly == null, chess.turnColor()); pockets?.update(g, board.o.orientation, !over && viewPly == null ? chess.turnColor() : null); moveList(movesEl, hist, viewPly ?? hist.length, goto);
    turnEl.textContent = over ? 'Game over' : `${nm(chess.turnColor())} to move`; if (chess.variant === '3check') turnEl.textContent += ` \u00b7 checks W ${chess.checks[0]}/3, B ${chess.checks[1]}/3`; else if (chess.variant === 'koth') turnEl.textContent += ' \u00b7 king to the centre wins'; else if (chess.variant === 'anti') turnEl.textContent += ' \u00b7 lose all your pieces to win'; drawActions();
  }
  function paint() {
    const c = [...clocks], now = Date.now();
    if (o.initial && !over && chess.ply >= 2) { const i = chess.turn; c[i] = Math.max(0, c[i] - (now - last)); if (c[i] <= 0) return end(i === 0 ? '0-1' : '1-0', 'timeout'); }
    const b = board.o.orientation; for (const [el, col] of [[topClock, b === 'w' ? 'b' : 'w'], [botClock, b]]) { if (!o.initial) { el.textContent = '∞'; continue; } paintClock(el, c[col === 'w' ? 0 : 1], !over && chess.turnColor() === col && chess.ply >= 2); }
  }
  function end(result, reason) { if (over) return; over = { result, reason }; saveLocal(null); clearInterval(timer); if (chess.ply > 0) saveGame({ mode: 'local', variant: o.variant || undefined, fen: o.startFen, result, reason, moves: chess.history(), white: o.white, black: o.black }); const r = resultText(result, reason, null); clear(banner); banner.append(h('div', { class: 'card result-banner' }, h('h3', null, r.title), h('div', { class: 'muted' }, `${result} · ${r.sub}`))); play('end'); refresh(false); }
  const pgn = () => toPgn({ headers: { Event: 'Rookery two-player game', White: o.white, Black: o.black }, moves: chess.history(), result: over?.result || '*', fen: o.startFen, ...(o.variant ? { headers: { Event: 'Rookery two-player game', White: o.white, Black: o.black, Variant: ({ koth: 'King of the Hill', '3check': 'Three-check', anti: 'Antichess', zh: 'Crazyhouse', race: 'Racing Kings' })[o.variant] } } : {}) }) ;
  function drawActions() {
    clear(actions);
    if (!over) {
      actions.append(h('button', { class: 'btn', disabled: !chess.ply, onclick: () => { const n = chess.history().length; chess.undo(); if (o.initial && n) last = Date.now(); saveLocal({ o: { variant: o.variant, startFen: o.startFen, initial: o.initial, inc: o.inc, flip: o.flip, white: o.white, black: o.black }, moves: chess.history(), clocks }); viewPly = null; refresh(false); } }, '↶ Take back'));
      const cl = chess.claimableDraw(); if (cl) actions.append(h('button', { class: 'btn', onclick: () => end('1/2-1/2', cl === 'threefold' ? 'threefold' : 'fifty') }, 'Claim draw'));
      actions.append(h('button', { class: 'btn', onclick: async () => { if (await confirmBox('Draw by agreement?', 'Both players agree to a draw.', 'Agree draw')) end('1/2-1/2', 'agreement'); } }, '½ Agree draw'),
        h('button', { class: 'btn danger', onclick: async () => { const c = chess.turnColor(); if (await confirmBox(nm(c) + ' resigns?', nm(c) + ' will lose the game.', 'Resign')) end(c === 'w' ? '0-1' : '1-0', 'resignation'); } }, '⚑ Resign'));
    } else actions.append(h('button', { class: 'btn primary', onclick: o.again }, '↻ New game'), h('button', { class: 'btn', onclick: () => { try { sessionStorage.setItem('rk_analyse_pgn', pgn()); } catch {} location.hash = '/analysis'; } }, '🔍 Analyse game'), h('button', { class: 'btn', onclick: () => download('rookery-game.pgn', pgn()) }, '⬇ PGN'));
    actions.append(drawToggle(() => board), h('button', { class: 'btn ghost small', onclick: () => { board.flip(); strips(); paint(); } }, '⇅ Flip'));
  }
  function onUser(from, to, promo, drop) {
    if (over || viewPly != null) return false; const mv = drop ? chess.move(drop) : chess.move({ from, to, promotion: promo }); if (!mv) return false;
    const now = Date.now(); if (o.initial && chess.ply >= 3) clocks[1 - chess.turn] = Math.max(0, clocks[1 - chess.turn] - (now - last)) + o.inc * 1000; last = now;
    soundForMove(mv, chess.inCheck()); saveLocal({ o: { variant: o.variant, startFen: o.startFen, initial: o.initial, inc: o.inc, flip: o.flip, white: o.white, black: o.black }, moves: chess.history(), clocks }); const st = chess.status(); if (o.flip && !st.over) { board.setOrientation(chess.turnColor()); strips(); }
    if (st.over) { refresh(); end(st.result, st.reason); } else refresh(); return true;
  }
  timer = setInterval(paint, 100); refresh(false);
  const kh = (e) => { if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return; if (e.key === 'ArrowLeft') goto((viewPly ?? chess.ply) - 1); else if (e.key === 'ArrowRight') goto((viewPly ?? chess.ply) + 1); };
  window.addEventListener('keydown', kh);
  return () => { clearInterval(timer); window.removeEventListener('keydown', kh); board.destroy(); };
}
