import { h, clear, toast, confirmBox, avatar, fmtClock, drawToggle, flairName, flairTag } from '../util.js';
import { state, post } from '../api.js';
import { Board } from '../board.js';
import { celebrate } from '../confetti.js';
import { downloadBoardImage } from '../board-image.js';
import { Chess, START_FEN } from '/shared/chess.js';
import { MODES, ODDS, RULE_VARIANTS, modeInfo, modeFen } from '/shared/modes.js';
const GEN = new Set(['zh', 'race', 'horde']);
import { variantPick } from '/shared/variants.js';
import { toPgn } from '/shared/pgn.js';
import { soundForMove, play } from '../sound.js';
import { makeCoach, COACHES, coachPref, setCoachPref } from '../coach.js';
import { persona, quip, saying } from '../personas.js';
import { oppOf, oppLine } from '../coach-opp.js';
import { engineMove, antiMove, genMove, analyse, cancelEngine, coachScores, LEVELS } from '../engine-client.js';
import { moveList, captured, resultText, clockEl, paintClock, playerStrip, showOpening } from '../game-ui.js';

const TCS = [['No clock', 0, 0], ['1+0', 60, 0], ['3+2', 180, 2], ['5+0', 300, 0], ['10+0', 600, 0], ['15+10', 900, 10]];
export default async function computer(root, ctx) {
  ctx.setTitle('Play the computer'); ctx.wide();
  let level = +localStorage.getItem('rk_level') || 3, color = 'w', tcIdx = 0, mode = MODES.some((x) => x.id === ctx.query?.mode) ? ctx.query.mode : 'standard', oddsCpu = true, n960 = Math.floor(Math.random() * 960);
  const opp = oppOf(ctx.query?.coach); if (opp) { level = opp.level; color = ['w', 'b'].includes(ctx.query.color) ? ctx.query.color : 'r'; ctx.setTitle('Play ' + opp.name); }
  const setup = h('div', { class: 'card setup' });
  const modeBox = h('div', { class: 'seg mode-seg' }), modeNote = h('p', { class: 'muted small' }), oddsBox = h('div', { class: 'seg' }), coachBox = h('div', { class: 'seg coach-seg' }), levelBox = h('div', { class: 'levels' }), colorBox = h('div', { class: 'seg' }), tcBox = h('div', { class: 'seg' });
  const oddsLabel = h('h3', { style: { marginTop: '16px' } }, 'Who starts without the piece?');
  const nInput = h('input', { type: 'number', min: 0, max: 959, 'aria-label': 'Position number', class: 'n960', oninput: () => { const v = Math.round(+nInput.value); if (v >= 0 && v <= 959) n960 = v; } });
  const posRow = h('div', { class: 'row n960-row', style: { gap: '8px', alignItems: 'center', marginTop: '8px' } }, h('span', { class: 'muted small' }, 'Position number'), nInput,
    h('button', { class: 'btn', onclick: () => { n960 = Math.floor(Math.random() * 960); nInput.value = n960; } }, '🎲 Shuffle'), h('span', { class: 'muted small' }, '(518 is the normal start)'));
  const drawSetup = () => {
    clear(levelBox); for (const l of LEVELS) levelBox.append(h('button', { class: 'level' + (l.id === level ? ' active' : ''), onclick: () => { level = l.id; localStorage.setItem('rk_level', level); drawSetup(); } }, h('span', { 'aria-hidden': 'true' }, persona(l.id).icon + ' '), h('strong', null, l.name), h('span', { class: 'muted small' }, ' ' + persona(l.id).name + ' · ≈' + l.approxElo)));
    clear(modeBox); for (const m of MODES.filter((x) => !x.noComputer)) modeBox.append(h('button', { class: mode === m.id ? 'active' : '', onclick: () => { mode = m.id; drawSetup(); } }, `${m.icon} ${m.name}`));
    modeNote.textContent = modeInfo(mode).blurb; posRow.hidden = mode !== 'chess960'; nInput.value = n960;
    clear(oddsBox); oddsBox.hidden = !ODDS.has(mode); for (const [v, t] of [[true, 'The computer'], [false, 'Me']]) oddsBox.append(h('button', { class: oddsCpu === v ? 'active' : '', onclick: () => { oddsCpu = v; drawSetup(); } }, t));
    oddsLabel.hidden = !ODDS.has(mode);
    clear(coachBox); { const pref = coachPref(), c = COACHES.find((k) => k.id === pref.who) || COACHES[0]; coachBox.append(h('button', { class: !pref.on ? 'active' : '', onclick: () => { setCoachPref({ on: false }); drawSetup(); } }, 'No coach'), h('button', { class: pref.on ? 'active' : '', onclick: () => { setCoachPref({ on: true }); drawSetup(); } }, `${c.icon} ${c.name}`), h('a', { class: 'btn ghost small', href: '#/coach' }, 'Choose a helper')); }
    clear(colorBox); for (const [c, t] of [['w', '♔ White'], ['r', '🎲 Random'], ['b', '♚ Black']]) colorBox.append(h('button', { class: color === c ? 'active' : '', onclick: () => { color = c; drawSetup(); } }, t));
    clear(tcBox); TCS.forEach(([t], i) => tcBox.append(h('button', { class: tcIdx === i ? 'active' : '', onclick: () => { tcIdx = i; drawSetup(); } }, t)));
  };
  drawSetup();
  setup.append(h('h1', null, 'Play the computer'), h('p', { class: 'muted' }, 'Free, unlimited games against the Rookery engine, right in your browser. Strength labels are rough estimates, not measured ratings.'),
    h('h3', null, 'Game mode'), modeBox, modeNote, posRow, oddsLabel, oddsBox, h('h3', { style: { marginTop: '16px' } }, 'Strength'), levelBox, h('h3', { style: { marginTop: '16px' } }, 'You play'), colorBox, h('h3', { style: { marginTop: '16px' } }, 'Clock'), tcBox, h('h3', { style: { marginTop: '16px' } }, 'Coach'), coachBox, h('p', { class: 'muted small' }, 'A coach grades your moves, gives hints and reviews the game. Switch one on or off during the game any time.'),
    h('div', { style: { marginTop: '20px' } }, h('button', { class: 'btn primary large', onclick: () => start() }, 'Start game'), ' ', h('a', { class: 'btn large', href: '#/botmatch' }, '🤖 Watch two computers play')));
  root.append(setup);
  let cleanup = () => {};
  function start() {
    clear(root); window.scrollTo(0, 0); const c = color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : color; const [, tcI, tcInc] = TCS[tcIdx];
    const odds = ODDS.has(mode) ? (oddsCpu ? (c === 'w' ? 'b' : 'w') : c) : 'b';
    cleanup = playGame(root, ctx, { opp, mode, startFen: modeFen(mode, { oddsFor: odds, n: n960 }), level, human: c, initial: tcI, inc: tcInc, again: () => { cleanup(); if (opp) return start(); clear(root); root.append(setup); } });
  }
  if (opp) start();
  return () => cleanup();
}

function playGame(root, ctx, o) {
  const lvl = LEVELS.find((l) => l.id === o.level); const chess = new Chess(o.startFen, RULE_VARIANTS.has(o.mode) ? o.mode : null); const cpuColor = o.human === 'w' ? 'b' : 'w';
  let coach = null, over = null, thinking = false, viewPly = null, board, clocks = [o.initial * 1000, o.initial * 1000], last = Date.now(), timer = null, token = 0, hintArrow = false, dead = false, saved = false;
  const topClock = clockEl(), botClock = clockEl(), boardHost = h('div'), movesEl = h('div', { class: 'moves' }), banner = h('div'), status = h('div', { class: 'muted small' }), actions = h('div', { class: 'controls' });
  const cpuStrip = playerStrip(h('span', { class: 'avatar init bot', style: { width: '34px', height: '34px' } }, o.opp ? o.opp.icon : persona(o.level).icon), h('strong', null, o.opp ? `${o.opp.name} (coach)` : `${persona(o.level).name} (${lvl.name})`), `≈${o.opp ? o.opp.elo : lvl.approxElo}`, o.human === 'w' ? topClock : botClock);
  const meStrip = playerStrip(avatar(state.user || { username: 'You' }, 34), h('strong', null, state.user ? [flairName(state.user.username), flairTag(state.user.username)] : 'You'), '', o.human === 'w' ? botClock : topClock);
  const varNote = h('div', { class: 'muted small var-note' }), coachHost = h('div'), top = h('div'), bot = h('div'); top.append(cpuStrip); bot.append(meStrip);
  const navBtns = h('div', { class: 'nav-btns' }, [['⏮', () => goto(0)], ['◀', () => goto((viewPly ?? chess.ply) - 1)], ['▶', () => goto((viewPly ?? chess.ply) + 1)], ['⏭', () => goto(null)]].map(([t, f]) => h('button', { class: 'btn small', onclick: f }, t)));
  root.append(h('div', { class: 'game-layout' }, h('div', { class: 'board-col' }, top, boardHost, bot), h('div', { class: 'side-panel' }, h('div', { class: 'card' }, h('strong', null, `Playing: ${o.human === 'w' ? 'White' : 'Black'}${o.mode === 'standard' ? '' : ' · ' + modeInfo(o.mode).name}`), h('div', { class: 'muted small' }, o.initial ? `Clock ${o.initial / 60}+${o.inc}` : 'No clock'), varNote, status), banner, coachHost, h('div', { class: 'card' }, h('p', { class: 'panel-title' }, 'Moves'), movesEl, navBtns), h('div', { class: 'card' }, actions))));
  board = new Board(boardHost, { blindable: true, orientation: o.human, set: state.prefs.pieces, coords: state.prefs.coords !== false, animate: state.prefs.animations !== false, interactive: true, movableColor: o.human, legalTargets: (sq) => chess.targets(sq), onMove: onUser });
  coach = (o.opp || RULE_VARIANTS.has(o.mode)) ? null : makeCoach({ openings: o.mode === 'standard', showMove: (uci) => { board.setArrows([{ from: uci.slice(0, 2), to: uci.slice(2, 4), color: 'rgba(80,200,120,.9)' }]); board.o.keepArrows = true; hintArrow = true; }, hintSquare: (uci) => { board.setHints([uci.slice(0, 2)]); hintArrow = true; }, clearHints: () => { if (hintArrow) { board.setArrows([]); board.setHints([]); hintArrow = false; } }, goto: (ply) => goto(ply), takeback: () => { takeback(); coach?.forget(chess.ply); }, canTakeback: () => { if (thinking) { toast('Wait for the computer to move first.', 'info'); return false; } return true; }, decorate: () => coach?.decorate(movesEl) });
  if (coach) coachHost.append(coach.el);
  const oppText = h('div', { class: 'coach-bubble big', role: 'status', 'aria-live': 'polite' });
  const say = (kind) => { if (o.opp) oppText.textContent = oppLine(o.opp, kind); };
  const banter = (mv, mine) => { if (!o.opp) return; const chk = /[+#]/.test(mv.san), k = chk ? (mine ? 'check' : 'theyCheck') : mv.captured ? (mine ? 'youCapture' : 'theyCapture') : chess.ply % 10 === 0 ? 'idle' : null; if (k) say(k); };
  if (o.opp) coachHost.append(h('div', { class: 'card opp-card' }, h('div', { class: 'coach-head' }, h('span', { class: 'coach-icon', 'aria-hidden': 'true' }, o.opp.icon), h('div', { class: 'grow' }, h('strong', null, o.opp.name), h('div', { class: 'muted small' }, o.opp.style))), oppText));
  const fenAt = (n) => { const g = new Chess(o.startFen, chess.variant); chess.history().slice(0, n).forEach((s) => g.move(s)); return g.fen(); };
  function goto(n) { viewPly = n == null || n >= chess.ply ? null : Math.max(0, n); refresh(false); }
  function refresh(animate = true) {
    if (!over && viewPly == null && chess.turnColor() === o.human) coach?.prepare(chess.fen(), chess.history());
    const fen = viewPly == null ? chess.fen() : fenAt(viewPly); const hist = chess.history(); const uci = chess.historyUci(); const li = (viewPly ?? hist.length) - 1;
    const g = new Chess(fen, chess.variant); board.setPosition(fen, { lastMove: li >= 0 ? [uci[li].slice(0, 2), uci[li].slice(2, 4)] : null, check: g.inCheck() ? board.kingSquare(g.turnColor()) : null, animate });
    board.setInteractive(!over && !thinking && viewPly == null && chess.turnColor() === o.human, o.human);
    board.o.canPremove = !over && viewPly == null && chess.turnColor() !== o.human && state.prefs.premove !== false; if (!board.o.canPremove && chess.turnColor() !== o.human) board.clearPremove();
    moveList(movesEl, hist, viewPly ?? hist.length, goto); showOpening(movesEl, hist.slice(0, viewPly ?? hist.length), !chess.variant || chess.variant === 'standard'); coach?.decorate(movesEl);
    const cap = captured(fen); const hm = o.human, cm = cpuColor;
    meStrip.caps.textContent = cap[hm] + ((hm === 'w' ? cap.diff : -cap.diff) > 0 ? ' +' + Math.abs(cap.diff) : ''); cpuStrip.caps.textContent = cap[cm] + ((cm === 'w' ? cap.diff : -cap.diff) > 0 ? ' +' + Math.abs(cap.diff) : '');
    if (chess.variant === 'koth') varNote.textContent = 'Win by marching your king to d4, e4, d5 or e5.'; else if (chess.variant === '3check') varNote.textContent = `Checks given: You ${chess.checks[o.human === 'w' ? 0 : 1]}/3 · Computer ${chess.checks[o.human === 'w' ? 1 : 0]}/3`;
    drawActions();
  }
  function paintClocks() {
    const now = Date.now(); const c = [...clocks];
    if (o.initial && !over && chess.ply >= 2) { const i = chess.turn; c[i] = Math.max(0, c[i] - (now - last)); if (c[i] <= 0) return endGame(i === 0 ? '0-1' : '1-0', 'timeout'); }
    for (const [el, col] of [[topClock, o.human === 'w' ? 'b' : 'w'], [botClock, o.human]]) { if (!o.initial) { el.textContent = '∞'; continue; } paintClock(el, c[col === 'w' ? 0 : 1], !over && chess.turnColor() === col && chess.ply >= 2); }
  }
  function drawActions() {
    clear(actions);
    if (!over) {
      actions.append(h('button', { class: 'btn', onclick: hint, disabled: thinking || chess.turnColor() !== o.human }, '💡 Hint'), h('button', { class: 'btn', onclick: takeback, disabled: chess.ply < (o.human === 'w' ? 2 : 3) || thinking }, '↶ Takeback'), h('button', { class: 'btn', onclick: offerDraw }, '½ Offer draw'));
      const cl = chess.claimableDraw(); if (cl) actions.append(h('button', { class: 'btn', onclick: () => endGame('1/2-1/2', cl === 'threefold' ? 'threefold' : 'fifty') }, 'Claim draw'));
      actions.append(h('button', { class: 'btn danger', onclick: async () => { if (!state.prefs.confirmResign || await confirmBox('Resign?', 'The computer wins this game.', 'Resign')) endGame(o.human === 'w' ? '0-1' : '1-0', 'resignation'); } }, '⚑ Resign'));
    } else actions.append(h('button', { class: 'btn primary', onclick: o.again }, '↻ New game'), h('button', { class: 'btn', onclick: analyseGame }, '🔍 Analyse game'), h('button', { class: 'btn', onclick: async () => { const ok = await downloadBoardImage(chess.fen(), { orientation: o.human, set: state.prefs.pieces, caption: 'Rookery · ' + (chess.status().result || '') }, 'rookery-game.png'); toast(ok ? 'Board image saved' : 'Could not save the image'); } }, '🖼 Save image'), h('button', { class: 'btn', onclick: () => { const t = toPgn({ headers: { White: o.human === 'w' ? (state.user?.username || 'Human') : `Computer (${lvl.name})`, Black: o.human === 'b' ? (state.user?.username || 'Human') : `Computer (${lvl.name})` }, moves: chess.history(), result: over.result }); navigator.clipboard?.writeText(t); toast('PGN copied to clipboard', 'success'); } }, '📋 Copy PGN'));
    actions.append(drawToggle(() => board), h('button', { class: 'btn ghost small', onclick: () => board.flip() }, '⇅ Flip'));
  }
  function analyseGame() { try { sessionStorage.setItem('rk_analyse_pgn', toPgn({ headers: { White: o.human === 'w' ? (state.user?.username || 'You') : `Computer (${lvl.name})`, Black: o.human === 'b' ? (state.user?.username || 'You') : `Computer (${lvl.name})`, ...(o.mode === 'standard' ? {} : { Variant: o.mode === 'chess960' ? 'Chess960' : modeInfo(o.mode).name }) }, moves: chess.history(), result: over?.result || '*', fen: o.startFen })); } catch {} ctx.navigate('/analysis'); }
  function advanceClock() { const now = Date.now(); if (o.initial && chess.ply >= 2) { const i = 1 - chess.turn; clocks[i] = Math.max(0, clocks[i] - (now - last)) + (o.inc * 1000); } last = now; }
  function afterMove(mv) {
    soundForMove(mv, chess.inCheck()); hintArrow && (board.setArrows([]), board.setHints([]), hintArrow = false);
    const st = chess.status(); if (st.over) { board.clearPremove(); return endGame(st.result, st.reason); } refresh(); maybeCpu(); if (mv.color !== o.human) { const pm = board.takePremove(); if (pm) setTimeout(() => { if (!dead && !over) onUser(pm.from, pm.to, pm.promo); }, 60); }
  }
  async function onUser(from, to, promo) {
    if (over || thinking || chess.turnColor() !== o.human || viewPly != null) return false;
    const p = promo || (state.prefs.autoQueen ? undefined : undefined);
    const fenBefore = chess.fen(); const mv = chess.move({ from, to, promotion: promo }); if (!mv) return false;
    coach?.judge(fenBefore, mv.lan, mv.san, chess.ply - 1, chess.history());
    if (o.initial && chess.ply >= 3) { const now = Date.now(); clocks[1 - chess.turn] = Math.max(0, clocks[1 - chess.turn] - (now - last)) + o.inc * 1000; last = now; } else last = Date.now();
    banter(mv, true); afterMove(mv); return true;
  }
  async function maybeCpu() {
    if (over || chess.turnColor() !== cpuColor) return; thinking = true; const my = ++token; status.textContent = 'Computer is thinking…'; refresh(false);
    const t0 = Date.now(); const cap = o.initial ? Math.max(150, Math.min(3000, clocks[cpuColor === 'w' ? 0 : 1] / 25)) : null;
    try {
      const lv = LEVELS.findIndex((l) => l.id === o.level) + 1 || 3; const r = o.mode === 'anti' ? await antiMove(chess.fen(), lv) : GEN.has(o.mode) ? await genMove(chess.fen(), lv, o.mode) : await engineMove(chess.fen(), o.level, cap); if (dead || my !== token) return;
      if (chess.variant && o.mode !== 'anti' && !GEN.has(o.mode) && r?.move) r.move = variantPick(chess, r.move, await coachScores(chess.fen(), 3).catch(() => null)); if (dead || my !== token) return;
      const wait = Math.max(0, 350 - (Date.now() - t0)); await new Promise((s) => setTimeout(s, wait)); if (dead || my !== token) return;
      thinking = false; status.textContent = '';
      if (!r?.move) return; const mv = chess.move(r.move); if (!mv) return;
      if (o.initial && chess.ply >= 3) { const now = Date.now(); clocks[1 - chess.turn] = Math.max(0, clocks[1 - chess.turn] - (now - last)) + o.inc * 1000; last = now; } else last = Date.now();
      banter(mv, false); afterMove(mv);
    } catch (e) { thinking = false; if (e.message !== 'cancelled') { status.textContent = ''; toast(e.message, 'error'); } }
  }
  async function hint() { status.textContent = 'Thinking about a hint…'; try { const r = o.mode === 'anti' ? await antiMove(chess.fen(), 6) : GEN.has(o.mode) ? await genMove(chess.fen(), 6, o.mode) : await analyse(chess.fen(), { depth: 9, movetime: 700 }); status.textContent = ''; if (r.move) { if (o.mode !== 'anti' && !GEN.has(o.mode)) r.move = variantPick(chess, r.move); board.setArrows([{ from: r.move.slice(0, 2), to: r.move.slice(2, 4) }]); board.o.keepArrows = true; hintArrow = true; } } catch { status.textContent = ''; } }
  function takeback() { if (thinking) return; board.clearPremove(); token++; const n = chess.turnColor() === o.human ? 2 : 1; for (let i = 0; i < n; i++) chess.undo(); viewPly = null; board.setArrows([]); refresh(false); }
  async function offerDraw() {
    status.textContent = 'Computer is considering your draw offer…';
    try { const r = await analyse(chess.fen(), { depth: 7, movetime: 500 }); status.textContent = ''; const sc = r.score * (chess.turnColor() === cpuColor ? 1 : -1); if (sc <= -80 || (chess.ply > 80 && sc < 40)) endGame('1/2-1/2', 'agreement'); else toast('The computer declines the draw.', 'info'); } catch { status.textContent = ''; }
  }
  function endGame(result, reason) {
    if (over) return; over = { result, reason }; coach?.end(result === '1/2-1/2' ? 'draw' : result === (o.human === 'w' ? '1-0' : '0-1') ? 'win' : 'lose'); token++; cancelEngine(); thinking = false; clearInterval(timer); status.textContent = '';
    const r = resultText(result, reason, o.human); banner.append(h('div', { class: 'result-banner' }, h('h3', null, r.title), h('div', { class: 'muted' }, `${result} · ${r.sub}`), h('div', { class: 'quip' }, (o.opp ? (say(result === '1/2-1/2' ? 'draw' : (result === (o.human === 'w' ? '1-0' : '0-1') ? 'lose' : 'win')), oppText.textContent) : saying(o.level, result === '1/2-1/2' ? 'draw' : (result === (o.human === 'w' ? '1-0' : '0-1') ? 'lose' : 'win')))))); play(result === '1/2-1/2' ? 'end' : (result === (o.human === 'w' ? '1-0' : '0-1') ? 'win' : 'end')); if (result === (o.human === 'w' ? '1-0' : '0-1')) celebrate();
    refresh(false);
    if (state.user && chess.ply > 0 && !saved) { saved = true; post('/api/games/computer', { fen: o.startFen, variant: chess.variant || undefined, moves: chess.history(), level: o.level, color: o.human, result, reason, initial: o.initial, inc: o.inc }).then(() => status.textContent = 'Game saved to your profile.').catch(() => {}); }
  }
  timer = setInterval(paintClocks, 100);
  const keyH = (e) => { if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return; if (e.key === 'ArrowLeft') goto((viewPly ?? chess.ply) - 1); else if (e.key === 'ArrowRight') goto((viewPly ?? chess.ply) + 1); };
  window.addEventListener('keydown', keyH);
  if (o.opp) say('start'); else status.replaceChildren(saying(o.level, 'start')); refresh(false); maybeCpu();
  return () => { dead = true; token++; cancelEngine(); clearInterval(timer); window.removeEventListener('keydown', keyH); board.destroy(); coach?.destroy(); };
}
