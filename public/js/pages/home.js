import { streakChip } from '../streak.js';
import { h, avatar, fmtTc, CAT_ICON, ago } from '../util.js';
import { Board } from '../board.js';
import { Chess } from '/shared/chess.js';
import { modeOfTheDay } from '/shared/modes.js';
import { state, get, setPrefs } from '../api.js';

const DEMO = 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#'.split(' ');

export default async function home(root, ctx) {
  ctx.setTitle('Free chess for everyone');
  const boardHost = h('div', { class: 'hero-board' });
  const user = state.user;
  const big = (href, ico, t, d, primary) => h('a', { class: 'play-big' + (primary ? ' primary' : ''), href: '#' + href }, h('span', { class: 'pb-ico', 'aria-hidden': 'true' }, ico), h('span', { class: 'pb-txt' }, h('strong', null, t), h('span', null, d)));
  root.append(
    h('section', { class: 'hero2' },
      h('div', { class: 'hero2-board' }, boardHost, h('p', { class: 'muted center small', style: { marginTop: '10px' } }, 'The Opera Game, Paris 1858 \u2014 Morphy vs. Duke of Brunswick & Count Isouard')),
      h('div', { class: 'hero2-panel' },
        h('h1', null, 'Play chess online. Free, forever.'),
        h('p', { class: 'lead' }, 'Live games, computer opponents, puzzles, lessons, a coach and tournaments. No ads. No premium tier. Nothing locked.'),
        big('/play', '\u265e', 'Play online', 'Real people, any time control', true), big('/play/computer', '\ud83e\udd16', 'Play the computer', 'Six levels, with an optional coach'), big('/daily', '\u23f3', 'Daily games', '1 to 14 days per move, play at your pace'), big('/puzzles', '\ud83e\udde9', 'Solve puzzles', 'Daily puzzle, Rush and Survival'), big('/coach', '\ud83c\udf93', 'Play a coach', 'Five opponents with personality'),
        user ? null : h('p', { class: 'center', style: { margin: '14px 0 0' } }, h('a', { href: '#/register' }, 'Create a free account'), ' to save games and track your rating.'),
        h('div', { class: 'promise' }, h('span', null, 'No subscriptions'), h('span', null, 'No ads'), h('span', null, 'Every feature unlocked'), h('span', null, 'Open source')), streakChip())),
  );
  // animated demo game
  const g = new Chess(); const b = new Board(boardHost, { fen: g.fen(), interactive: false, set: state.prefs.pieces, coords: false });
  let i = 0, timer;
  const step = () => {
    if (i >= DEMO.length) { timer = setTimeout(() => { g.load('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'); i = 0; b.setPosition(g.fen(), { animate: false }); timer = setTimeout(step, 1200); }, 3500); return; }
    const mv = g.move(DEMO[i++]); b.setPosition(g.fen(), { lastMove: [mv.from, mv.to], check: g.inCheck() ? b.kingSquare(g.turnColor()) : null }); timer = setTimeout(step, 1100);
  };
  timer = setTimeout(step, 1500);

  const features = [['♞', 'Play online', 'Real-time games against real people — bullet, blitz, rapid, classical or your own time control.', '/play'], ['🤖', 'Computer opponents', 'Six strength levels, hints and unlimited games. Runs in your browser.', '/play/computer'], ['🧩', 'Puzzles', 'Daily puzzle, Puzzle Rush, Survival and rated training with verified solutions.', '/puzzles'], ['📘', 'Lessons', 'Beginner to advanced courses with interactive exercises and progress tracking.', '/learn'], ['📖', 'Opening explorer', 'ECO codes, ideas, statistics and a repertoire builder with PGN import/export.', '/openings'], ['🔍', 'Game analysis', 'Import PGN, find blunders and brilliancies, see accuracy and suggested improvements.', '/analysis'], ['🏆', 'Tournaments', 'Arena, Swiss and knockout events — public, private or for your club.', '/tournaments'], ['🎨', 'Make it yours', 'Boards, pieces, sounds, themes and backgrounds. All free.', '/settings']];
  { const md = modeOfTheDay(); root.append(h('section', { class: 'card motd' }, h('div', { class: 'motd-ico', 'aria-hidden': 'true' }, md.icon), h('div', { class: 'motd-body' }, h('div', { class: 'muted small' }, 'Game mode of the day'), h('h3', { style: { margin: '2px 0 4px' } }, md.name), h('p', { class: 'muted small', style: { margin: 0 } }, md.blurb)), h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } }, h('a', { class: 'btn primary', href: '#/play/computer?mode=' + md.id }, 'Try it vs computer'), h('a', { class: 'btn', href: '#/variants' }, 'How it works')))); }
  root.append(h('div', { class: 'section-title' }, h('h2', null, 'Everything you need to play and improve')), h('div', { class: 'grid-4' }, features.map(([ico, t, d, href]) => h('a', { class: 'card hover feature', href: '#' + href }, h('span', { class: 'ico' }, ico), h('h3', { style: { margin: 0 } }, t), h('span', { class: 'muted' }, d)))));

  const live = h('div', { class: 'grid-3' }), pz = h('div'), stats = h('div', { class: 'row' });
  root.append(h('div', { class: 'section-title' }, h('h2', null, 'Live right now'), h('a', { href: '#/watch' }, 'Watch more →')), live);
  try {
    const { games } = await get('/api/games/live');
    if (!games.length) live.append(h('div', { class: 'card empty' }, 'No games in progress. ', h('a', { href: '#/play' }, 'Start one!')));
    for (const gm of games.slice(0, 3)) { const host = h('div', { class: 'mini-board' }); const c = h('a', { class: 'card hover', href: '#/game/' + gm.id }, host, h('div', { class: 'row', style: { justifyContent: 'space-between', marginTop: '8px' } }, h('span', null, `${gm.white} (${gm.wr})`), h('span', { class: 'muted' }, 'vs'), h('span', null, `${gm.black} (${gm.br})`)), h('div', { class: 'muted small' }, `${CAT_ICON[gm.cat]} ${fmtTc(gm.tc.initial, gm.tc.inc)} · ${gm.spectators} watching`)); live.append(c); new Board(host, { fen: gm.fen, coords: false, set: state.prefs.pieces }); }
  } catch {}
  return () => clearTimeout(timer);
}
