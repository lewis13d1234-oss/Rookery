// 2v2 team chess: lobby (#/team) and the game page (#/team/:id). Two players per side take turns making that side's moves.
import { h, clear, toast, avatar, userLink, confirmBox, fmtTc } from '../util.js';
import { state, on, sendWs, serverNow } from '../api.js';
import { Board } from '../board.js';
import { Chess } from '/shared/chess.js';
import { soundForMove } from '../sound.js';
import { yourMove, clearMoveAlert } from '../move-alert.js';
import { moveList, clockEl, paintClock } from '../game-ui.js';

const TCS = [[180, 2, '3 + 2'], [300, 0, '5 + 0'], [600, 0, '10 + 0'], [900, 10, '15 + 10']];

export default async function team(root, ctx) { return ctx.params.id ? teamGame(root, ctx) : lobby(root, ctx); }

async function lobby(root, ctx) {
  ctx.setTitle('2v2 team chess');
  const unsubs = []; const list = h('div', { class: 'team-list' }), mineBox = h('div');
  const tcSel = h('select', { 'aria-label': 'Time control' }, TCS.map(([a, b, t], i) => h('option', { value: i }, t))); const sideSel = h('select', { 'aria-label': 'Your team' }, [['w', 'White team'], ['b', 'Black team']].map(([v, t]) => h('option', { value: v }, t)));
  root.append(h('h1', null, '2v2 team chess'), h('p', { class: 'muted' }, 'Two players per side, one board. Teammates take turns making their side’s moves (White 1, Black 1, White 2, Black 2, …) and share one clock. Always unrated. Talk it over in the game chat!'), mineBox,
    h('section', { class: 'card' }, h('h3', null, 'Start a table'), h('div', { class: 'row' }, tcSel, sideSel, h('button', { class: 'btn primary', onclick: () => { if (!ctx.requireLogin()) return; const [a, b] = TCS[+tcSel.value]; sendWs({ t: 'team_create', initial: a, inc: b, side: sideSel.value }); } }, 'Create table')), h('p', { class: 'muted small' }, 'Share the table link with friends, or wait for other players to join from this list.')),
    h('section', { class: 'card' }, h('h3', null, 'Open tables and live games'), list));
  const seat = (name) => name ? h('span', { class: 'team-seat' }, userLink(name)) : h('span', { class: 'team-seat empty' }, 'open');
  const draw = (m) => {
    clear(list); clear(mineBox);
    if (m.mine) mineBox.append(h('div', { class: 'card waiting' }, h('strong', null, 'You have a 2v2 game. '), h('a', { class: 'btn primary', href: '#/team/' + m.mine }, 'Go to your table')));
    if (!m.tables.length) list.append(h('p', { class: 'muted' }, 'No tables yet. Be the first to start one.'));
    for (const t of m.tables) {
      const open = (c) => t.seats[c].some((x) => !x), tc = TCS.find((x) => x[0] === t.tc.initial && x[1] === t.tc.inc)?.[2] || fmtTc(t.tc.initial, t.tc.inc);
      list.append(h('div', { class: 'team-row' }, h('div', { class: 'grow' }, h('div', null, h('b', null, 'White: '), seat(t.seats.w[0]), ' ', seat(t.seats.w[1]), '  ', h('b', null, 'Black: '), seat(t.seats.b[0]), ' ', seat(t.seats.b[1])), h('div', { class: 'muted small' }, tc + (t.status === 'active' ? ' · move ' + Math.floor(t.ply / 2 + 1) : ' · waiting for players'))),
        t.status === 'waiting' && !t.mine ? [open('w') ? h('button', { class: 'btn small', onclick: () => join(t.id, 'w') }, 'Join White') : null, open('b') ? h('button', { class: 'btn small', onclick: () => join(t.id, 'b') }, 'Join Black') : null] : null,
        h('a', { class: 'btn small ghost', href: '#/team/' + t.id }, t.mine ? 'Open' : t.status === 'active' ? 'Watch' : 'View')));
    }
  };
  const join = (id, side) => { if (!ctx.requireLogin()) return; sendWs({ t: 'team_join', id, side }); };
  unsubs.push(on('ws:team_tables', draw), on('ws:team_created', (m) => ctx.navigate('/team/' + m.id)), on('ws:team_joined', (m) => ctx.navigate('/team/' + m.id)), on('ws:error', (m) => { if (/^team_/.test(m.ref || '')) toast(m.error, 'error'); }));
  const sub = () => sendWs({ t: 'team_lobby' }); sub(); unsubs.push(on('ws:open', sub));
  return () => { unsubs.forEach((f) => f()); sendWs({ t: 'team_lobby_leave' }); };
}

async function teamGame(root, ctx) {
  const id = ctx.params.id; ctx.wide();
  const unsubs = []; let G = null, chess = null, board = null, viewPly = null, clocks = [0, 0], clockAt = 0, turn = 'w', tick = null;
  const me = () => state.user?.id, mySide = () => G?.myColor || null;
  const wClock = clockEl(), bClock = clockEl(), boardHost = h('div'), movesEl = h('div', { class: 'moves' }), status = h('div', { class: 'status' }), seatsEl = h('div', { class: 'team-seats' }), banner = h('div'), actions = h('div', { class: 'controls' });
  const chatLog = h('div', { class: 'chat-log' }), chatIn = h('input', { placeholder: 'Talk to your team…', maxLength: 200, 'aria-label': 'Chat message' });
  const sendChat = () => { const t = chatIn.value.trim(); if (!t) return; sendWs({ t: 'team_chat', id, text: t }); chatIn.value = ''; };
  chatIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat(); });
  const navBtns = h('div', { class: 'nav-btns' }, [['⏮', () => goto(0)], ['◀', () => goto((viewPly ?? chess.ply) - 1)], ['▶', () => goto((viewPly ?? chess.ply) + 1)], ['⏭', () => goto(null)]].map(([t, f]) => h('button', { class: 'btn small', onclick: f, 'aria-label': 'Navigate moves' }, t)));
  const side = h('div', { class: 'side-panel' }, h('div', { class: 'card' }, h('p', { class: 'panel-title' }, '2v2 team chess'), seatsEl, status), banner, h('div', { class: 'card' }, h('p', { class: 'panel-title' }, 'Moves'), movesEl, navBtns), h('div', { class: 'card' }, actions),
    h('div', { class: 'card team-chatbox' }, h('p', { class: 'panel-title' }, 'Team chat'), chatLog, h('div', { class: 'row' }, chatIn, h('button', { class: 'btn', onclick: sendChat }, 'Send'))));
  const topHolder = h('div'), botHolder = h('div'), col = h('div', { class: 'board-col' }, topHolder, boardHost, botHolder);
  root.append(h('div', { class: 'game-layout' }, col, side));

  const names = (c) => G.seats[c].map((s) => s?.name).filter(Boolean).join(' & ') || '…';
  const strip = (c) => h('div', { class: 'player-strip team-strip' }, h('div', { class: 'grow' }, h('b', null, (c === 'w' ? 'White' : 'Black') + ' team: '), names(c)), c === 'w' ? wClock : bClock);
  function drawSeats() {
    clear(seatsEl);
    for (const c of ['w', 'b']) for (let i = 0; i < 2; i++) {
      const s = G.seats[c][i], isMover = G.status === 'active' && G.mover && s && G.mover.id === s.id;
      seatsEl.append(h('div', { class: 'team-seatrow' + (isMover ? ' mover' : '') }, h('span', { class: 'muted small' }, (c === 'w' ? 'White ' : 'Black ') + (i + 1)), s ? h('span', null, avatar({ username: s.name }, 22), ' ', userLink(s.name), s.id === me() ? h('span', { class: 'muted small' }, ' (you)') : null, isMover ? h('span', { class: 'pill' }, 'to move') : null)
        : G.status === 'waiting' && me() && !mySide() ? h('button', { class: 'btn small', onclick: () => sendWs({ t: 'team_join', id, side: c }) }, 'Sit here') : h('span', { class: 'muted' }, 'waiting…')));
    }
  }
  function build() {
    const o = mySide() === 'b' ? 'b' : 'w'; clear(topHolder); clear(botHolder);
    topHolder.append(strip(o === 'w' ? 'b' : 'w')); botHolder.append(strip(o));
    if (!board) board = new Board(boardHost, { orientation: o, set: state.prefs.pieces, coords: state.prefs.coords !== false, animate: state.prefs.animations !== false, interactive: false, legalTargets: (sq) => chess.targets(sq), onMove: onUserMove }); else board.setOrientation(o);
  }
  const canMove = () => G && G.status === 'active' && G.mover?.id === me() && viewPly == null;
  async function onUserMove(from, to, promo) {
    if (!canMove()) return false; const mv = chess.move(from + to + (promo || '')); if (!mv) return false;
    soundForMove(mv, chess.inCheck()); sendWs({ t: 'team_move', id, uci: from + to + (promo || '') }); G.mover = null; refresh(); return true;
  }
  const fenAt = (n) => { const g = new Chess(); const hs = chess.history(); for (let i = 0; i < n && i < hs.length; i++) g.move(hs[i]); return g.fen(); };
  function goto(n) { const len = chess.ply; viewPly = n == null || n >= len ? null : Math.max(0, n); refresh(false); }
  function refresh(animate = true) {
    if (!G || !board) return; const fen = viewPly == null ? chess.fen() : fenAt(viewPly), hist = chess.history(), ucis = G.uci, li = (viewPly ?? hist.length) - 1;
    const lm = li >= 0 && ucis[li] ? [ucis[li].slice(0, 2), ucis[li].slice(2, 4)] : null, gg = new Chess(fen);
    board.setPosition(fen, { lastMove: lm, check: gg.inCheck() ? board.kingSquare(gg.turnColor()) : null, animate });
    const mv = canMove(); board.setInteractive(mv, mySide() || 'w'); board.o.movableColor = mySide() || 'w'; board.o.canPremove = false;
    moveList(movesEl, hist, viewPly ?? hist.length, goto); drawSeats(); drawActions(); paintClocks();
    if (G.status === 'active') status.textContent = G.mover ? (G.mover.id === me() ? 'Your move!' : G.mover.name + ' to move') : ''; else if (G.status === 'waiting') status.textContent = 'Waiting for four players…';
  }
  function paintClocks() {
    if (!G) return; const now = serverNow(), c = [...clocks], running = G.status === 'active' && chess.ply >= 2; if (running) c[turn === 'w' ? 0 : 1] = Math.max(0, c[turn === 'w' ? 0 : 1] - (now - clockAt));
    paintClock(wClock, c[0], G.status === 'active' && turn === 'w' && running); paintClock(bClock, c[1], G.status === 'active' && turn === 'b' && running);
    if (G.status === 'active' && chess.ply < 2 && G.firstMoveDeadline) { const left = Math.max(0, Math.ceil((G.firstMoveDeadline - now) / 1000)); if (left < 60) status.textContent = `The first moves must be played within ${left}s or the game is aborted.`; }
  }
  function drawActions() {
    clear(actions); const s = mySide();
    if (G.status === 'waiting') { const link = `${location.origin}/#/team/${id}`; actions.append(h('input', { readOnly: true, value: link, 'aria-label': 'Table link', onfocus: (e) => e.target.select() }), h('button', { class: 'btn', onclick: async () => { try { await navigator.clipboard.writeText(link); toast('Link copied', 'success'); } catch { toast('Copy the link from the box', 'info'); } } }, 'Copy link'), s ? h('button', { class: 'btn ghost', onclick: () => { sendWs({ t: 'team_leave', id }); } }, 'Leave table') : null); }
    if (G.status === 'active' && s) {
      if (G.drawOffer && G.drawOffer !== s) actions.append(h('button', { class: 'btn primary', onclick: () => sendWs({ t: 'team_draw', id }) }, '½ Accept draw'), h('button', { class: 'btn', onclick: () => sendWs({ t: 'team_draw_decline', id }) }, 'Decline'));
      else actions.append(h('button', { class: 'btn', disabled: G.drawOffer === s, onclick: () => { sendWs({ t: 'team_draw', id }); toast('Draw offered'); } }, G.drawOffer === s ? 'Draw offered…' : '½ Offer draw'));
      actions.append(h('button', { class: 'btn danger', onclick: async () => { if (await confirmBox('Resign for your team?', 'Your whole team loses this game.', 'Resign')) sendWs({ t: 'team_resign', id }); } }, '⚑ Resign'));
    }
    actions.append(h('button', { class: 'btn ghost small', onclick: () => board?.flip() }, '⇅ Flip'), h('a', { class: 'btn ghost small', href: '#/team' }, 'All tables'));
  }
  function showEnd() {
    clear(banner); if (!G || G.status !== 'finished') return; const w = G.result === '1-0', d = G.result === '1/2-1/2', ab = G.reason === 'aborted'; const s = mySide();
    const why = { checkmate: 'by checkmate', resignation: 'by resignation', timeout: 'on time', agreement: 'by agreement', stalemate: 'by stalemate', aborted: 'No moves were played in time.' }[G.reason] || G.reason || '';
    const title = ab ? 'Game aborted' : d ? 'Draw' : s ? ((s === 'w') === w ? 'Your team won!' : 'Your team lost') : (w ? 'White team wins' : 'Black team wins');
    banner.append(h('div', { class: 'result-banner' }, h('h3', null, title), h('div', { class: 'muted' }, (ab ? '' : (d ? '' : (w ? names('w') : names('b')) + ' won ') + why), ' · unrated')));
  }
  function applyFull(g) {
    G = g; chess = new Chess(); for (const sn of g.moves) chess.move(sn); clocks = g.clocks; turn = g.turn; clockAt = serverNow(); viewPly = null;
    build(); refresh(false); showEnd(); ctx.setTitle('2v2 · ' + names('w') + ' vs ' + names('b'));
    clear(chatLog); for (const c of g.chat || []) addChat(c);
    if (G.status === 'active' && G.mover?.id === me()) yourMove('your team'); else clearMoveAlert();
  }
  const addChat = (c) => { chatLog.append(h('div', null, h('b', null, c.from + ': '), c.text)); chatLog.scrollTop = chatLog.scrollHeight; };
  const mine_ = (m) => m.id === id;
  unsubs.push(on('ws:team', (m) => { if (m.game.id === id) applyFull(m.game); }));
  unsubs.push(on('ws:team_move', (m) => {
    if (!mine_(m) || !G) return;
    if (m.ply === chess.ply + 1) { const mv = chess.move(m.uci); if (!mv) { sendWs({ t: 'team_get', id }); return; } soundForMove(mv, chess.inCheck()); } else if (m.ply > chess.ply) { sendWs({ t: 'team_get', id }); return; }
    G.uci = chess.historyUci(); G.moves = chess.history(); G.fen = m.fen; clocks = m.clocks; turn = m.turn; clockAt = serverNow(); G.mover = m.mover; G.drawOffer = null; refresh();
    if (G.mover?.id === me()) yourMove('your team');
  }));
  unsubs.push(on('ws:team_over', (m) => { if (!mine_(m) || !G) return; G.status = 'finished'; G.result = m.result; G.reason = m.reason; G.mover = null; refresh(false); showEnd(); clearMoveAlert(); }));
  unsubs.push(on('ws:team_draw', (m) => { if (!mine_(m) || !G) return; G.drawOffer = m.by; drawActions(); if (m.by && m.by !== mySide() && mySide()) toast('The other team offers a draw', 'info'); }));
  unsubs.push(on('ws:team_chat', (m) => { if (mine_(m)) addChat(m); }));
  unsubs.push(on('ws:team_closed', (m) => { if (mine_(m)) { toast('This table was closed', 'info'); ctx.navigate('/team'); } }));
  unsubs.push(on('ws:team_left', (m) => { if (mine_(m)) ctx.navigate('/team'); }));
  unsubs.push(on('ws:error', (m) => { if (/^team_/.test(m.ref || '')) { toast(m.error, 'error'); if (m.ref === 'team_move') sendWs({ t: 'team_get', id }); if (/no longer exists/.test(m.error)) ctx.navigate('/team'); } }));
  const load = () => sendWs({ t: 'team_watch', id }); unsubs.push(on('ws:open', load)); if (!load()) { /* sent when the socket opens */ }
  tick = setInterval(paintClocks, 100);
  return () => { clearInterval(tick); unsubs.forEach((f) => f()); sendWs({ t: 'team_unwatch', id }); board?.destroy(); clearMoveAlert(); };
}
