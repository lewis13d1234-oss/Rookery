import { h, clear, toast, avatar, ago, userLink, spinner, errorBox } from '../util.js';
import { state, get, post, del, on, sendWs } from '../api.js';

export async function friends(root, ctx) {
  if (!ctx.requireLogin()) return;
  ctx.setTitle('Friends');
  const body = h('div', { class: 'col' });
  const add = h('input', { placeholder: 'Username', 'aria-label': 'Username to add', maxLength: 20, onkeydown: (e) => { if (e.key === 'Enter') send(); } });
  async function send() { const n = add.value.trim(); if (!n) return; try { const r = await post('/api/friends/request', { username: n }); toast(r.status === 'accepted' ? `You and ${n} are now friends` : 'Friend request sent', 'success'); add.value = ''; load(); } catch (e) { toast(e.message, 'error'); } }
  async function load() {
    let r; try { r = await get('/api/friends'); } catch (e) { clear(body); body.append(errorBox(e.message)); return; }
    clear(body);
    if (r.incoming.length) body.append(h('section', { class: 'card' }, h('h2', null, 'Friend requests ', h('span', { class: 'pill' }, r.incoming.length)), r.incoming.map((u) => h('div', { class: 'row person' }, avatar(u, 32), userLink(u.username), h('span', { class: 'spacer' }),
      h('button', { class: 'btn small primary', onclick: async () => { await post('/api/friends/accept', { username: u.username }); load(); } }, 'Accept'), h('button', { class: 'btn small', onclick: async () => { await del('/api/friends/' + encodeURIComponent(u.username)); load(); } }, 'Decline')))));
    body.append(h('section', { class: 'card' }, h('h2', null, 'Your friends ', h('span', { class: 'pill' }, r.friends.length)),
      r.friends.length ? r.friends.map((u) => h('div', { class: 'row person' }, avatar(u, 32), userLink(u.username), h('span', { class: 'dot ' + (u.online ? 'on' : ''), style: { margin: 0 } }), h('span', { class: 'muted small' }, u.online ? 'online' : 'seen ' + ago(u.lastSeen)), h('span', { class: 'spacer' }), h('span', { class: 'pill' }, '🔥 ' + u.blitz),
        h('a', { class: 'btn small', href: '#/messages/' + encodeURIComponent(u.username) }, '✉', u.unread ? h('span', { class: 'badge-n' }, u.unread) : null), h('button', { class: 'btn small ghost', onclick: async () => { await del('/api/friends/' + encodeURIComponent(u.username)); load(); } }, 'Remove'))) : h('p', { class: 'muted' }, 'No friends yet — add someone by username, or find players from the leaderboard.')));
    if (r.outgoing.length) body.append(h('section', { class: 'card' }, h('h2', null, 'Sent requests'), r.outgoing.map((u) => h('div', { class: 'row person' }, avatar(u, 28), userLink(u.username), h('span', { class: 'spacer' }), h('span', { class: 'muted small' }, 'pending'), h('button', { class: 'btn small ghost', onclick: async () => { await del('/api/friends/' + encodeURIComponent(u.username)); load(); } }, 'Cancel')))));
  }
  root.append(h('h1', null, '👥 Friends'), h('div', { class: 'card row' }, add, h('button', { class: 'btn primary', onclick: send }, 'Send friend request')), body);
  ctx.onCleanup(on('ws:friend_request', load)); load();
}

export async function messages(root, ctx) {
  if (!ctx.requireLogin()) return;
  ctx.setTitle('Messages');
  let active = ctx.params.name || null, activeG = ctx.params.gid ? Number(ctx.params.gid) : null, creating = false;
  const list = h('div', { class: 'thread-list' }), pane = h('div', { class: 'chat-pane' });
  const layout = h('div', { class: 'messages-layout' + (active || activeG || creating ? ' open' : '') }, h('aside', { class: 'card flush' }, list), pane);
  async function loadThreads() {
    let r, gr; try { [r, gr] = await Promise.all([get('/api/messages/threads'), get('/api/groups')]); } catch { return; }
    clear(list);
    list.append(h('div', { class: 'thread-tools' }, h('button', { class: 'btn small', onclick: () => { creating = true; activeG = null; active = null; location.hash = '#/messages'; layout.classList.add('open'); openPane(); } }, '＋ New group')));
    if (gr.groups.length) list.append(h('div', { class: 'thread-head muted small' }, 'Groups'));
    for (const g of gr.groups) list.append(h('a', { class: 'thread group' + (g.id === activeG ? ' active' : ''), href: '#/messages/group/' + g.id }, h('span', { class: 'gav', 'aria-hidden': 'true' }, '👥'), h('div', { class: 'grow' }, h('strong', null, g.name), h('div', { class: 'muted small ellip' }, g.last ? (g.lastFrom ? g.lastFrom + ': ' : '') + g.last : g.members + ' members')), g.unread ? h('span', { class: 'badge-n' }, g.unread) : null));
    const th = r.threads.slice(); if (active && !th.some((t) => t.user.username === active)) th.unshift({ user: { username: active }, last: 'New conversation', ts: Date.now(), unread: 0 });
    if (th.length) list.append(h('div', { class: 'thread-head muted small' }, 'Direct messages'));
    if (!th.length && !gr.groups.length) list.append(h('p', { class: 'muted pad' }, 'No conversations yet. Open a friend or player profile and press Message, or start a group.'));
    for (const t of th) list.append(h('a', { class: 'thread' + (t.user.username === active ? ' active' : ''), href: '#/messages/' + encodeURIComponent(t.user.username) }, avatar(t.user, 36), h('div', { class: 'grow' }, h('strong', null, t.user.username), h('div', { class: 'muted small ellip' }, (t.mine ? 'You: ' : '') + t.last)), t.unread ? h('span', { class: 'badge-n' }, t.unread) : null));
  }
  let log, input;
  function bubble(m) {
    if (m.system) return h('div', { class: 'bubble system', title: new Date(m.ts).toLocaleString() }, m.body);
    return h('div', { class: 'bubble ' + (m.mine ? 'mine' : 'theirs'), title: new Date(m.ts).toLocaleString() }, m.from && !m.mine ? h('b', { class: 'bfrom' }, m.from) : null, h('span', null, m.body));
  }
  const openPane = () => (creating ? newGroupForm() : activeG ? openGroup() : openThread());
  function newGroupForm() {
    clear(pane); const name = h('input', { placeholder: 'Group name', maxLength: 40, 'aria-label': 'Group name' }), who = h('input', { placeholder: 'Usernames, separated by commas', 'aria-label': 'Members' });
    const go = async () => { try { const r = await post('/api/groups', { name: name.value.trim(), members: who.value.split(/[,\s]+/).map((x) => x.trim()).filter(Boolean) }); creating = false; location.hash = '#/messages/group/' + r.id; } catch (e) { toast(e.message, 'error'); } };
    pane.append(h('div', { class: 'chat-head row' }, h('a', { class: 'btn small ghost back-btn', href: '#/messages', onclick: () => { creating = false; } }, '←'), h('strong', null, 'New group')),
      h('div', { class: 'pad col' }, h('label', { class: 'field' }, h('span', null, 'Name'), name), h('label', { class: 'field' }, h('span', null, 'Add people (up to 19)'), who), h('p', { class: 'muted small' }, 'You can add or remove people later. Players who have blocked you, or whom you have blocked, cannot be added.'), h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: go }, 'Create group'))));
    name.focus();
  }
  async function openGroup() {
    clear(pane); pane.append(spinner());
    try {
      const r = await get('/api/groups/' + activeG); clear(pane);
      log = h('div', { class: 'chat-log', 'aria-live': 'polite' }, r.messages.map(bubble));
      input = h('input', { placeholder: 'Write to the group…', maxLength: 500, 'aria-label': 'Message', onkeydown: (e) => { if (e.key === 'Enter') send(); } });
      const people = h('div', { class: 'group-people card', hidden: true });
      const drawPeople = () => {
        clear(people); const mine = r.group.owner;
        people.append(h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('strong', null, `${r.members.length} of ${r.group.max} people`), mine ? h('button', { class: 'btn small ghost', onclick: async () => { const n = prompt('New group name', r.group.name); if (!n) return; try { await post(`/api/groups/${activeG}/rename`, { name: n }); openGroup(); loadThreads(); } catch (e) { toast(e.message, 'error'); } } }, 'Rename') : null));
        for (const m of r.members) people.append(h('div', { class: 'row gp' }, avatar(m, 24), userLink(m.username), m.isOwner ? h('span', { class: 'chip' }, 'Owner') : null, h('span', { class: 'grow' }), mine && !m.isOwner ? h('button', { class: 'btn small ghost danger', onclick: async () => { try { await post(`/api/groups/${activeG}/kick`, { username: m.username }); openGroup(); } catch (e) { toast(e.message, 'error'); } } }, 'Remove') : null));
        if (mine) { const add = h('input', { placeholder: 'Add a username', 'aria-label': 'Add a person', onkeydown: (e) => { if (e.key === 'Enter') go(); } }); const go = async () => { if (!add.value.trim()) return; try { await post(`/api/groups/${activeG}/members`, { username: add.value.trim() }); openGroup(); loadThreads(); } catch (e) { toast(e.message, 'error'); } }; people.append(h('div', { class: 'row' }, add, h('button', { class: 'btn small', onclick: go }, 'Add'))); }
      };
      drawPeople();
      const leave = async () => { if (!confirm('Leave this group?')) return; try { await post(`/api/groups/${activeG}/leave`); location.hash = '#/messages'; } catch (e) { toast(e.message, 'error'); } };
      pane.append(h('div', { class: 'chat-head row' }, h('a', { class: 'btn small ghost back-btn', href: '#/messages' }, '←'), h('span', { class: 'gav', 'aria-hidden': 'true' }, '👥'), h('strong', { class: 'grow' }, r.group.name), h('button', { class: 'btn small ghost', onclick: () => { people.hidden = !people.hidden; } }, '👥 ' + r.members.length), h('button', { class: 'btn small ghost', onclick: leave }, 'Leave')), people, log, h('div', { class: 'row chat-input' }, input, h('button', { class: 'btn primary', onclick: send }, 'Send')));
      log.scrollTop = log.scrollHeight; loadThreads();
    } catch (e) { clear(pane); pane.append(errorBox(e.message)); }
  }
  async function openThread() {
    clear(pane);
    if (!active) { pane.append(h('div', { class: 'center muted pad' }, 'Select a conversation')); return; }
    pane.append(spinner());
    try {
      const r = await get('/api/messages/with/' + encodeURIComponent(active)); clear(pane);
      log = h('div', { class: 'chat-log', 'aria-live': 'polite' }, r.messages.map(bubble));
      input = h('input', { placeholder: 'Write a message…', maxLength: 500, 'aria-label': 'Message', onkeydown: (e) => { if (e.key === 'Enter') send(); } });
      pane.append(h('div', { class: 'chat-head row' }, h('a', { class: 'btn small ghost back-btn', href: '#/messages' }, '←'), avatar(r.user, 28), userLink(r.user.username)), log, h('div', { class: 'row chat-input' }, input, h('button', { class: 'btn primary', onclick: send }, 'Send')));
      log.scrollTop = log.scrollHeight; loadThreads();
    } catch (e) { clear(pane); pane.append(errorBox(e.message)); }
  }
  async function send() {
    const text = input.value.trim(); if (!text) return;
    try {
      if (activeG) await post(`/api/groups/${activeG}/messages`, { body: text }); else await post('/api/messages', { to: active, body: text });
      input.value = ''; log.append(bubble({ mine: true, body: text, ts: Date.now() })); log.scrollTop = log.scrollHeight; loadThreads();
    } catch (e) { toast(e.message, 'error'); }
  }
  ctx.onCleanup(on('ws:dm', (m) => { if (m.from === active && log) { log.append(bubble({ mine: false, body: m.body, ts: m.ts })); log.scrollTop = log.scrollHeight; get('/api/messages/with/' + encodeURIComponent(active)).catch(() => {}); } loadThreads(); }));
  ctx.onCleanup(on('ws:gm', (m) => {
    if (m.removed && m.group === activeG) { toast(m.body, 'info'); location.hash = '#/messages'; return; }
    if (m.group === activeG && log) { log.append(bubble({ mine: false, system: m.from == null, from: m.from, body: m.body, ts: m.ts })); log.scrollTop = log.scrollHeight; get('/api/groups/' + activeG).catch(() => {}); if (m.from == null) openGroup(); }
    loadThreads();
  }));
  root.append(h('h1', null, '✉ Messages'), layout); loadThreads(); openPane();
}
