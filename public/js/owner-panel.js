// Floating owner panel (bottom-left). Only created for the owner account; every action is also enforced and logged by the server.
import { h, clear, toast, confirmBox, promptBox, cap } from './util.js';
import { state, get, post, on } from './api.js';
import { openFlairEditor } from './flair-editor.js';
import { groupedBadges } from '/shared/badges.js';
import { download } from './util.js';

const KEY = 'rk_owner_panel'; let root = null, body = null, open = false, info = null;
const saved = () => { try { return localStorage.getItem(KEY) !== 'min'; } catch { return true; } };
const remember = (o) => { try { localStorage.setItem(KEY, o ? 'open' : 'min'); } catch { /* private mode */ } };

const sec = (title, openByDefault, ...kids) => { const d = h('details', { class: 'op-sec' }, h('summary', null, title), ...kids); d.open = (() => { try { const v = localStorage.getItem('rk_op_' + title); return v == null ? openByDefault : v === '1'; } catch { return openByDefault; } })(); d.addEventListener('toggle', () => { try { localStorage.setItem('rk_op_' + title, d.open ? '1' : '0'); } catch { /* ignore */ } }); return d; };
const ago = (t) => { if (!t) return 'never'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'now' : m < 90 ? m + ' min ago' : m < 2880 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };
let lookedUp = '';
const MODES = [['chess960', '🎲 Chess960'], ['koth', '⛰ King of the Hill'], ['3check', '③ Three-check'], ['anti', '☠ Antichess'], ['zh', '♞ Crazyhouse'], ['race', '🏁 Racing Kings'], ['horde', '🌊 Horde'], ['team', '🤝 2v2 team chess']];
const TAG = { chess960: '🎲 960', koth: '⛰ KotH', '3check': '③ 3-check', anti: '☠ Anti', zh: '♞ Zh', race: '🏁 Race', horde: '🌊 Horde' };

async function render() {
  clear(body); if (!open) return;
  let info, st, online = { count: 0, users: [] }, signups = { users: [] };
  try { [info, st, online, signups] = await Promise.all([get('/api/owner/info'), get('/api/owner/stats'), get('/api/owner/online').catch(() => online), get('/api/owner/signups').catch(() => signups)]); } catch (e) { body.append(h('p', { class: 'muted small' }, e.message)); return; }
  const run = (fn, ok) => async () => { try { const r = await fn(); toast(typeof ok === 'function' ? ok(r) : ok || 'Done', 'success'); render(); } catch (e) { if (e.message !== 'Cancelled') toast(e.message, 'error'); } };
  const sure = async (title, text, label) => { if (!await confirmBox(title, text, label)) throw new Error('Cancelled'); };
  const who = h('input', { class: 'input', placeholder: 'username', 'aria-label': 'Username', value: lookedUp }); const U = () => encodeURIComponent(who.value.trim());
  const cat = h('select', { 'aria-label': 'Rating category' }, info.categories.map((c) => h('option', { value: c }, cap(c)))); const rating = h('input', { class: 'input', type: 'number', min: 100, max: 3500, value: 1500, 'aria-label': 'Rating', style: { width: '6rem' } });
  const ach = h('select', { 'aria-label': 'Achievement' }, info.achievements.map((a) => h('option', { value: a.id }, a.name)));
  const msg = h('input', { class: 'input', maxlength: 200, placeholder: 'Announcement for everyone online', 'aria-label': 'Announcement' }); const unrated = h('input', { type: 'checkbox', id: 'own-unr' });
  const pinned = h('input', { class: 'input', maxlength: 200, placeholder: 'Message shown to everyone who opens the site', 'aria-label': 'Pinned message', value: st.pinned || '' });
  const support = h('input', { class: 'input', type: 'email', maxlength: 254, placeholder: 'Support email shown on the Support page', 'aria-label': 'Support email', value: st.support || '' });
  const words = h('textarea', { class: 'input', rows: 2, placeholder: 'Extra blocked words, separated by commas', 'aria-label': 'Blocked words', value: st.badwords || '' }); words.value = st.badwords || '';
  const pauseMsg = h('input', { class: 'input', maxlength: 200, placeholder: 'Message shown to players (optional)', 'aria-label': 'Maintenance message', value: st.paused || '' });
  const card = h('div', { class: 'op-card small' });
  const lookup = async () => {
    clear(card); if (!who.value.trim()) return; lookedUp = who.value.trim();
    try {
      const u = await get(`/api/owner/users/${U()}`); const prot = u.owner || (u.role === 'coowner' && !state.user.owner);
      card.append(h('div', null, h('strong', null, u.username), ` · ${u.owner ? 'owner' : u.role} · ${u.status}${u.reason ? ' (' + u.reason + ')' : ''} · ${u.online ? 'online' : 'seen ' + ago(u.last_seen)}`),
        h('div', { class: 'muted' }, `${u.email || 'no email'} · joined ${ago(u.created_at)} · ${u.games} games`), h('div', { class: 'muted' }, u.ratings.map((r) => `${r.category} ${r.rating}`).join(' · ')),
        (!prot || state.user.owner) ? h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => openFlairEditor(u.username) }, '✏ Title & name style')) : null,
        prot ? h('div', { class: 'muted' }, u.owner ? 'Protected: owner' : 'Protected: co-owner') : h('div', { class: 'row' },
          u.status === 'active' ? h('button', { class: 'btn small danger', onclick: run(async () => { await sure('Ban ' + u.username + '?', 'They are signed out and cannot sign in.', 'Ban'); return post(`/api/admin/users/${u.id}/status`, { status: 'banned', reason: 'Banned by the owner' }); }, 'Banned') }, 'Ban') : h('button', { class: 'btn small', onclick: run(() => post(`/api/admin/users/${u.id}/status`, { status: 'active' }), 'Restored') }, 'Unban'),
          h('select', { 'aria-label': 'Role', onchange: (e) => run(() => post(`/api/admin/users/${u.id}/role`, { role: e.target.value }), 'Role updated')() }, (state.user.owner ? ['user', 'mod', 'admin', 'coowner'] : ['user', 'mod', 'admin']).map((r) => h('option', { value: r, selected: r === u.role }, r === 'coowner' ? 'co-owner' : r))),
          h('button', { class: 'btn small', onclick: run(async () => { const n = await promptBox('Rename ' + u.username, 'New username'); if (n == null || !n.trim()) throw new Error('Cancelled'); lookedUp = n.trim(); return post(`/api/owner/users/${U()}/rename`, { username: n.trim() }); }, 'Renamed') }, 'Rename'),
          h('button', { class: 'btn small', onclick: run(async () => { await sure('Reset all ratings?', u.username + ' goes back to 1500 in every category.', 'Reset'); return post(`/api/owner/users/${U()}/reset-ratings`); }, 'Ratings reset') }, 'Reset ratings')));
      if (!prot) {
        const note = h('textarea', { class: 'input', rows: 2, maxlength: 1000, placeholder: 'Private note about this player (only you see it)', 'aria-label': 'Private note' });
        get(`/api/owner/notes/${encodeURIComponent(u.username)}`).then((r) => { note.value = r.note || ''; }).catch(() => {});
        const bsel = h('select', { 'aria-label': 'Community badge' }, groupedBadges().map((g) => h('optgroup', { label: g.name }, g.badges.map((b) => h('option', { value: b.id }, b.icon + ' ' + b.name)))));
        const give = (on) => run(() => post(`/api/admin/users/${u.id}/badges`, { badge: bsel.value, on }), on ? 'Badge given' : 'Badge removed');
        card.append(note, h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: run(() => post(`/api/owner/notes/${U()}`, { note: note.value }), 'Note saved') }, 'Save note')),
          h('div', { class: 'row' }, bsel, h('button', { class: 'btn small', onclick: give(true) }, 'Give'), h('button', { class: 'btn small', onclick: give(false) }, 'Remove')));
      }
    } catch (e) { card.append(h('span', { class: 'muted' }, e.message)); }
  };
  const games = info.games.length ? info.games.map((g) => h('div', { class: 'op-game' }, h('div', { class: 'small' }, h('a', { href: '#/game/' + g.id }, `${g.white} v ${g.black}`), ` · ${TAG[g.mode] ? TAG[g.mode] + ' · ' : ''}${g.tc} ${g.rated ? 'rated' : 'casual'} · ${g.plies} plies`),
    h('div', { class: 'row' }, [['1-0', '1-0', 'White wins'], ['0-1', '0-1', 'Black wins'], ['½', '1/2-1/2', 'Draw']].map(([l, r, name]) => h('button', { class: 'btn small', title: 'Force: ' + name, onclick: run(async () => { await sure('Force result: ' + name, `${g.white} v ${g.black} ends now as "adjudicated by the site owner".` + (unrated.checked ? ' Ratings will not change.' : ' Ratings will change as for a normal result.'), 'End game'); return post(`/api/owner/games/${g.id}/result`, { result: r, unrated: unrated.checked }); }, 'Game ended') }, l)),
      h('button', { class: 'btn small danger', onclick: run(async () => { await sure('Abort game', 'No result and no rating change.', 'Abort'); return post(`/api/owner/games/${g.id}/abort`); }, 'Game aborted') }, 'Abort')))) : [h('p', { class: 'muted small' }, 'No games in progress.')];
  const modeRows = MODES.map(([id, label]) => h('label', { class: 'row small' }, h('input', { type: 'checkbox', checked: !st.modesOff.includes(id), 'aria-label': label + ' available', onchange: (e) => { const off = new Set(st.modesOff); e.target.checked ? off.delete(id) : off.add(id); run(() => post('/api/owner/settings', { modesOff: [...off] }), 'Game modes saved')(); } }), h('span', null, `${label} `), h('span', { class: 'muted' }, `${st.modesToday[id] || 0} today`)));
  const stat = (k, v) => h('div', { class: 'op-stat' }, h('b', null, String(v)), h('span', null, k));
  body.append(
    h('div', { class: 'op-stats' }, stat('online', st.online), stat('live games', st.liveGames), stat('2v2 tables', st.team ? `${st.team.open} open \u00b7 ${st.team.live} live` : '0'), stat('players', st.users), stat('new today', st.newToday), stat('games today', st.gamesToday), stat('database', st.dbKB + ' KB')),
    h('p', { class: 'muted small' }, `Version ${st.build} · up ${st.uptimeMin} min · backup ${st.backup.enabled ? (st.backup.error ? 'ERROR' : st.backup.last ? 'saved ' + ago(Date.parse(st.backup.last)) : 'on, waiting') : 'off'} · email ${st.mail === 'smtp' || st.mail === 'brevo' || st.mail === 'gmail' ? 'sending' : st.mail === 'webhook' ? 'via webhook' : 'NOT delivered'}`),
    st.mail === 'outbox' ? h('p', { class: 'small', role: 'alert', style: { color: 'var(--danger, #c0392b)' } }, 'Emails (including password resets) are not being delivered. Add ROOKERY_SMTP_USER and ROOKERY_SMTP_PASS in Render.') : null,
    sec('Games in progress', true, ...games, h('label', { class: 'row small' }, unrated, h('span', null, 'Forced results keep ratings')),
      h('div', { class: 'row' }, h('button', { class: 'btn small danger', onclick: run(async () => { await sure('End ALL games?', 'Every game in progress is aborted with no result.', 'Abort all'); return post('/api/owner/games/abort-all'); }, (r) => `${r.aborted} games aborted`) }, 'Abort all'), h('button', { class: 'btn small', onclick: run(() => post('/api/owner/seeks/clear'), (r) => `${r.cleared} lobby seeks cleared`) }, 'Clear lobby'), h('button', { class: 'btn small ghost', onclick: render }, 'Refresh'))),
    sec('Player', true, h('div', { class: 'row' }, who, h('button', { class: 'btn small', onclick: lookup }, 'Look up')), card,
      h('div', { class: 'row' }, cat, rating, h('button', { class: 'btn small', onclick: run(() => post(`/api/owner/users/${U()}/rating`, { category: cat.value, rating: Number(rating.value) }), 'Rating set') }, 'Set rating')),
      h('div', { class: 'row' }, ach, h('button', { class: 'btn small', onclick: run(() => post(`/api/owner/users/${U()}/achievements`, { id: ach.value }), (r) => r.granted ? 'Achievement granted' : 'They already have it') }, 'Grant'), h('button', { class: 'btn small', onclick: run(() => post(`/api/owner/users/${U()}/achievements`, { all: true }), (r) => `${r.granted} granted`) }, 'All')),
      h('button', { class: 'btn small danger', onclick: run(async () => { await sure('Sign out ' + who.value.trim() + '?', 'Ends their sessions and disconnects them. They can sign in again.', 'Sign out'); return post(`/api/owner/users/${U()}/kick`); }, 'Signed out') }, 'Sign out everywhere')),
    sec('Maintenance', false, h('p', { class: 'muted small' }, st.paused ? 'New games are paused. Games in progress can finish.' : 'Pause new games and tournaments while you update the site. Games in progress carry on.'),
      pauseMsg, h('div', { class: 'row' }, st.paused ? h('button', { class: 'btn small primary', onclick: run(() => post('/api/owner/maintenance', { paused: false }), 'Games resumed') }, 'Resume games') : h('button', { class: 'btn small danger', onclick: run(async () => { await sure('Pause new games?', 'Nobody can start a new game or tournament until you resume. Games in progress are not affected.', 'Pause'); return post('/api/owner/maintenance', { paused: true, message: pauseMsg.value }); }, 'New games paused') }, 'Pause new games'))),
    sec('Online now (' + online.count + ')', false, online.users.length ? h('div', { class: 'op-people' }, online.users.map((u) => h('button', { class: 'chip', title: 'Look up ' + u.username, onclick: () => { who.value = u.username; lookup(); } }, u.username + (u.inGame ? ' \u265f' : '') + (u.role !== 'user' ? ' \u2605' : '')))) : h('p', { class: 'muted small' }, 'Nobody is online right now.')),
    sec('New players', false, signups.users.length ? h('div', { class: 'op-people' }, signups.users.map((u) => h('button', { class: 'chip', title: `${u.games} games · joined ${ago(u.created_at)}`, onclick: () => { who.value = u.username; lookup(); } }, u.username + ' \u00b7 ' + ago(u.created_at)))) : h('p', { class: 'muted small' }, 'No players yet.')),
    state.user.owner && sec('Exports', false, h('p', { class: 'muted small' }, 'Download your data as spreadsheets (CSV). Each export is recorded in the audit log.'),
      h('div', { class: 'row' }, [['users', 'Players'], ['games', 'Finished games'], ['audit', 'Audit log']].map(([k, label]) => h('button', { class: 'btn small', onclick: run(async () => { const r = await get('/api/owner/export/' + k); download(r.filename, r.csv, 'text/csv'); return r; }, (r) => label + ' exported (' + r.csv.split('\n').length + ' lines)') }, label)))),
    sec('Site', true, msg,
      h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: run(async () => { const r = await post('/api/owner/broadcast', { text: msg.value }); msg.value = ''; return r; }, 'Announcement sent') }, 'Announce'), h('button', { class: 'btn small', title: 'Shows the "new version, refresh" bar to everyone online', onclick: run(() => post('/api/owner/refresh-all'), (r) => `Refresh prompt sent to ${r.online} online`) }, 'Ask all to refresh')),
      pinned, h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: run(() => post('/api/owner/settings', { pinned: pinned.value }), () => (pinned.value.trim() ? 'Pinned message saved' : 'Pinned message cleared')) }, 'Save pinned message'), h('button', { class: 'btn small ghost', onclick: run(() => post('/api/owner/settings', { pinned: '' }), 'Pinned message cleared') }, 'Clear')),
      support, h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: run(() => post('/api/owner/settings', { supportEmail: support.value }), 'Support email saved') }, 'Save support email')),
      h('label', { class: 'row small' }, h('input', { type: 'checkbox', checked: st.signupsOpen, 'aria-label': 'Sign-ups open', onchange: (e) => run(() => post('/api/owner/settings', { signupsOpen: !!e.target.checked }), 'Sign-up setting saved')() }), h('span', null, 'New sign-ups are open')),
      h('label', { class: 'row small' }, h('input', { type: 'checkbox', checked: st.swears, 'aria-label': 'Mask swearing', onchange: (e) => run(() => post('/api/owner/settings', { swears: !!e.target.checked }), 'Chat filter saved')() }), h('span', null, 'Also mask common swearing in chat')),
      words, h('button', { class: 'btn small', onclick: run(() => post('/api/owner/settings', { badwords: words.value }), 'Blocked words saved') }, 'Save blocked words'),
      h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: run(() => post('/api/owner/mail-test'), (r) => r.sent ? 'Test email sent to ' + r.to : 'Not sent (' + r.mode + ')' + (r.error ? ': ' + r.error : ': email delivery is not set up')) }, 'Send test email')),
      h('strong', { class: 'small' }, 'Online game modes'), ...modeRows,
      state.user.owner && h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: run(() => post('/api/owner/backup-now'), (r) => r.ok ? 'Backup saved' : 'Backup failed: ' + (r.error || 'see logs')) }, 'Back up now')),
      h('p', { class: 'muted small' }, 'All actions are in the audit log.')));
}

function toggle(o) { open = o; remember(o); root.classList.toggle('min', !o); head.setAttribute('aria-expanded', String(o)); arrow.textContent = o ? '▾' : '▴'; render(); }
let head, arrow;
export function syncOwnerPanel() {
  const want = !!(state.user?.owner || state.user?.role === 'coowner');
  if (!want) { root?.remove(); root = null; return; }
  if (root) return;
  arrow = h('span', null, '▴'); head = h('button', { class: 'op-head', 'aria-expanded': 'false', onclick: () => toggle(!open) }, h('span', null, state.user?.owner ? '★ Owner tools' : '★ Co-owner tools'), arrow);
  body = h('div', { class: 'op-body' }); root = h('aside', { class: 'owner-panel min', 'aria-label': 'Owner tools' }, head, body); document.body.append(root);
  toggle(saved());
}
export function startOwnerPanel() { syncOwnerPanel(); on('user', syncOwnerPanel); }
