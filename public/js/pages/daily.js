// Daily games: slow games with 1 to 14 days per move. The lobby lists your games and challenges; #/daily/:id is a game.
import { h, clear, toast, confirmBox, download, drawToggle } from '../util.js';
import { get, post, state } from '../api.js';
import { Board } from '../board.js';
import { Chess } from '/shared/chess.js';
import { toPgn } from '/shared/pgn.js';
import { soundForMove } from '../sound.js';
import { moveList, resultText } from '../game-ui.js';

export const left = (ms) => { if (ms <= 0) return 'time is up'; const d = Math.floor(ms / 864e5), hr = Math.floor((ms % 864e5) / 36e5), m = Math.floor((ms % 36e5) / 6e4); return d ? `${d}d ${hr}h` : hr ? `${hr}h ${m}m` : m ? `${m}m` : 'under a minute'; };
const ago = (t) => { const s = (Date.now() - t) / 1000; return s < 3600 ? Math.max(1, Math.round(s / 60)) + 'm ago' : s < 86400 ? Math.round(s / 3600) + 'h ago' : Math.round(s / 86400) + 'd ago'; };
const colorWord = (c) => (c === 'w' ? 'White' : c === 'b' ? 'Black' : 'Random colour');
const opp = (g) => (g.you === 'w' ? g.black : g.white);
const resultLine = (g) => { const r = resultText(g.result, g.reason, g.you); return r.title + (r.sub ? ' · ' + r.sub : ''); };

export default async function lobby(root, ctx) {
  ctx.setTitle('Daily games');
  if (!state.user) { root.append(h('h1', null, 'Daily games'), h('p', { class: 'muted' }, 'Play chess at your own pace, with 1 to 14 days for each move. Log in to start.'), h('a', { class: 'btn primary', href: '#/login' }, 'Log in'), ' ', h('a', { class: 'btn', href: '#/register' }, 'Create a free account')); return; }
  let days = 3, color = 'r'; const body = h('div'), daysBox = h('div', { class: 'seg' }), colBox = h('div', { class: 'seg' }), who = h('input', { type: 'text', placeholder: 'Anyone (leave empty), or a username', maxlength: 24, 'aria-label': 'Opponent username' });
  const drawForm = () => { clear(daysBox); [1, 2, 3, 5, 7, 14].forEach((d) => daysBox.append(h('button', { type: 'button', class: days === d ? 'active' : '', onclick: () => { days = d; drawForm(); } }, d + (d === 1 ? ' day' : ' days')))); clear(colBox); [['w', '♔ White'], ['r', '🎲 Random'], ['b', '♚ Black']].forEach(([k, t]) => colBox.append(h('button', { type: 'button', class: color === k ? 'active' : '', onclick: () => { color = k; drawForm(); } }, t))); };
  drawForm();
  const create = async () => { try { const r = await post('/api/daily/challenge', { days, color, opponent: who.value.trim() || undefined }); toast(who.value.trim() ? 'Challenge sent' : 'Challenge posted', 'success'); who.value = ''; load(); return r; } catch (e) { toast(e.message || 'Could not create the challenge', 'error'); } };
  const gameCard = (g) => h('a', { class: 'card hover daily-card' + (g.yourTurn ? ' turn' : ''), href: '#/daily/' + g.id }, h('div', { class: 'row' }, h('strong', { class: 'grow' }, 'vs ' + opp(g)), g.status === 'active' ? h('span', { class: 'chip' + (g.yourTurn ? ' good' : '') }, g.yourTurn ? 'Your move' : 'Their move') : h('span', { class: 'chip' }, resultLine(g))),
    h('div', { class: 'muted small' }, g.status === 'active' ? `${Math.ceil(g.plies / 2)} moves · ${left(g.deadline - Date.now())} left · ${g.days} days per move` : `${Math.ceil(g.plies / 2)} moves · ${g.finishedAt ? ago(g.finishedAt) : ''}`));
  async function load() {
    let d; try { d = await get('/api/daily'); } catch (e) { body.replaceChildren(h('p', { class: 'muted' }, e.message || 'Could not load your games')); return; }
    const mine = d.active.filter((g) => g.yourTurn), wait = d.active.filter((g) => !g.yourTurn);
    body.replaceChildren(h('div', null,
      h('h2', null, `Your move (${mine.length})`), mine.length ? h('div', { class: 'grid-3' }, mine.map(gameCard)) : h('p', { class: 'muted' }, d.active.length ? 'Nothing waiting for you. Your opponents are thinking.' : 'No daily games yet. Start one below.'),
      wait.length ? [h('h2', null, `Their move (${wait.length})`), h('div', { class: 'grid-3' }, wait.map(gameCard))] : null,
      d.open.length ? [h('h2', null, 'Open challenges'), h('div', { class: 'card' }, d.open.map((o) => h('div', { class: 'row daily-open' }, h('div', { class: 'grow' }, h('a', { href: '#/u/' + encodeURIComponent(o.from) }, o.from), h('span', { class: 'muted small' }, ` · ${o.days} ${o.days === 1 ? 'day' : 'days'} per move · they play ${o.color === 'r' ? 'a random colour' : o.color === 'w' ? 'White' : 'Black'}${o.direct ? ' · challenged you' : ''}`)),
        h('button', { class: 'btn small primary', onclick: async () => { try { const r = await post(`/api/daily/${o.id}/accept`); location.hash = '/daily/' + r.id; } catch (e) { toast(e.message, 'error'); load(); } } }, 'Accept'), o.direct ? h('button', { class: 'btn small ghost', onclick: async () => { await post(`/api/daily/${o.id}/decline`).catch(() => {}); load(); } }, 'Decline') : null)))] : null,
      d.mineOpen.length ? [h('h2', null, 'Your open challenges'), h('div', { class: 'card' }, d.mineOpen.map((o) => h('div', { class: 'row daily-open' }, h('div', { class: 'grow' }, `${o.to ? 'To ' + o.to : 'Open to anyone'} · ${o.days} ${o.days === 1 ? 'day' : 'days'} per move · ${colorWord(o.color)}`, h('span', { class: 'muted small' }, ' · ' + ago(o.createdAt))), h('button', { class: 'btn small ghost', onclick: async () => { await post(`/api/daily/${o.id}/cancel`).catch(() => {}); load(); } }, 'Withdraw'))))] : null,
      d.finished.length ? [h('h2', null, 'Finished games'), h('div', { class: 'grid-3' }, d.finished.map(gameCard))] : null));
  }
  root.append(h('h1', null, 'Daily games'), h('p', { class: 'lead muted' }, 'Play at your own pace with 1 to 14 days for every move. Games are saved on the server, so close the page and come back whenever it is your turn. These games are unrated.'),
    h('section', { class: 'card setup' }, h('h2', { style: { marginTop: 0 } }, 'New daily game'), h('div', { class: 'field' }, h('span', null, 'Time for each move'), daysBox), h('div', { class: 'field' }, h('span', null, 'Your colour'), colBox), h('label', { class: 'field' }, h('span', null, 'Opponent'), who), h('div', { style: { marginTop: '14px' } }, h('button', { class: 'btn primary large', onclick: create }, 'Create challenge'))),
    body); await load();
  const t = setInterval(load, 45000); ctx.onCleanup(() => clearInterval(t));
}

export async function game(root, ctx) {
  ctx.wide(); const id = ctx.params.id; let g, chess, board, viewPly = null, busy = false;
  const host = h('div'), movesEl = h('div', { class: 'moves' }), info = h('div', { class: 'card' }), banner = h('div'), actions = h('div', { class: 'controls' }), top = h('div'), bot = h('div');
  root.append(h('div', { class: 'game-layout' }, h('div', { class: 'board-col' }, top, host, bot), h('div', { class: 'side-panel' }, info, banner, h('div', { class: 'card' }, movesEl), actions)));
  const strip = (c) => h('div', { class: 'pstrip row', style: { justifyContent: 'space-between', padding: '6px 0' } }, h('strong', null, (c === 'w' ? '♔ ' : '♚ ') + (c === 'w' ? g.white : g.black)), g.status === 'active' && g.turn === c ? h('span', { class: 'chip good' }, left(g.deadline - Date.now())) : null);
  const pgn = () => toPgn({ headers: { Event: 'Rookery daily game', White: g.white, Black: g.black, TimeControl: `${g.days}d/move` }, moves: chess.history(), result: g.result || '*' });
  function build(data, first) {
    g = data; chess = new Chess(); for (const m of g.moves) chess.move(m); ctx.setTitle(`${g.white} vs ${g.black}`);
    if (first) { board = new Board(host, { blindable: true, orientation: g.you === 'b' ? 'b' : 'w', set: state.prefs.pieces, coords: state.prefs.coords !== false, animate: state.prefs.animations !== false, interactive: false, movableColor: g.you || 'w', legalTargets: (sq) => chess.targets(sq), onMove }); }
    clear(top); clear(bot); const bo = board.o.orientation; top.append(strip(bo === 'w' ? 'b' : 'w')); bot.append(strip(bo)); refresh(false);
  }
  const fenAt = (n) => { const x = new Chess(); chess.historyUci().slice(0, n).forEach((m) => x.move(m)); return x.fen(); };
  function refresh(animate = true) {
    const uci = chess.historyUci(), fen = viewPly == null ? chess.fen() : fenAt(viewPly), li = (viewPly ?? uci.length) - 1, x = new Chess(fen);
    board.setPosition(fen, { lastMove: li >= 0 ? [uci[li].slice(0, 2), uci[li].slice(2, 4)] : null, check: x.inCheck() ? board.kingSquare(x.turnColor()) : null, animate });
    board.setInteractive(g.status === 'active' && g.yourTurn && viewPly == null && !busy, g.you || 'w'); moveList(movesEl, chess.history(), viewPly ?? uci.length, (n) => { viewPly = n >= uci.length ? null : n; refresh(false); });
    const over = g.status === 'finished';
    info.replaceChildren(h('strong', null, over ? 'Game over' : g.yourTurn ? 'Your move' : g.you ? `Waiting for ${g.you === 'w' ? g.black : g.white}` : `${g.turn === 'w' ? 'White' : 'Black'} to move`),
      h('div', { class: 'muted small' }, `${g.days} ${g.days === 1 ? 'day' : 'days'} per move · unrated${over ? '' : ` · ${left(g.deadline - Date.now())} left to move`}`));
    banner.replaceChildren(over ? h('div', { class: 'card result-banner' }, h('strong', null, resultLine(g))) : g.drawOffer && g.you && g.drawOffer !== g.you ? h('div', { class: 'card' }, h('strong', null, 'Draw offered'), h('div', { class: 'row', style: { marginTop: '8px' } }, h('button', { class: 'btn small primary', onclick: () => act('draw', { action: 'accept' }) }, 'Accept'), h('button', { class: 'btn small', onclick: () => act('draw', { action: 'decline' }) }, 'Decline'))) : g.drawOffer && g.drawOffer === g.you ? h('div', { class: 'card muted' }, 'You offered a draw. They can accept when they next play.') : '');
    actions.replaceChildren(...(g.status === 'active' && g.you ? [h('button', { class: 'btn', disabled: g.drawOffer === g.you, onclick: () => act('draw', { action: 'offer' }) }, '½ Offer draw'), h('button', { class: 'btn danger', onclick: async () => { if (await confirmBox('Resign this game?', 'You will lose the game.', 'Resign')) act('resign'); } }, '⚑ Resign')] : []),
      h('button', { class: 'btn', onclick: () => { try { sessionStorage.setItem('rk_analyse_pgn', pgn()); } catch {} location.hash = '/analysis'; } }, '🔍 Analyse'), h('button', { class: 'btn', onclick: () => download(`rookery-daily-${id}.pgn`, pgn(), 'application/x-chess-pgn') }, '⬇ PGN'), drawToggle(() => board), h('button', { class: 'btn ghost small', onclick: () => { board.flip(); build(g, false); } }, '⇅ Flip'));
  }
  async function act(kind, data) { try { const r = await post(`/api/daily/${id}/${kind}`, data || {}); build(r.game, false); } catch (e) { toast(e.message, 'error'); await sync(); } }
  function onMove(from, to, promo) {
    if (busy || viewPly != null || g.status !== 'active' || !g.yourTurn) return false; const mv = chess.move({ from, to, promotion: promo }); if (!mv) return false;
    const uci = chess.historyUci().at(-1); soundForMove(mv, chess.inCheck()); busy = true; g = { ...g, yourTurn: false, turn: g.turn === 'w' ? 'b' : 'w', moves: [...g.moves, uci] }; refresh();
    post(`/api/daily/${id}/move`, { uci }).then((r) => { busy = false; build(r.game, false); }).catch(async (e) => { busy = false; toast(e.message || 'That move could not be saved', 'error'); await sync(); });
    return true;
  }
  async function sync() { try { const r = await get('/api/daily/' + id); if (r.game.plies !== g?.plies || r.game.status !== g?.status || r.game.drawOffer !== g?.drawOffer) { viewPly = null; build(r.game, false); } else { g = r.game; refresh(false); } } catch { /* offline: keep what is shown */ } }
  try { const r = await get('/api/daily/' + id); build(r.game, true); } catch (e) { root.replaceChildren(h('h1', null, 'Game not found'), h('p', { class: 'muted' }, e.message || ''), h('a', { class: 'btn primary', href: '#/daily' }, 'Back to daily games')); return; }
  const t = setInterval(() => { if (!busy && g.status === 'active') sync(); }, 20000); const kh = (e) => { if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return; const n = chess.ply; if (e.key === 'ArrowLeft') { viewPly = Math.max(0, (viewPly ?? n) - 1); refresh(false); } else if (e.key === 'ArrowRight') { const v = (viewPly ?? n) + 1; viewPly = v >= n ? null : v; refresh(false); } };
  window.addEventListener('keydown', kh); ctx.onCleanup(() => { clearInterval(t); window.removeEventListener('keydown', kh); board?.destroy(); });
}
