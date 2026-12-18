import { h, clear, toast, avatar, ago, userLink, spinner, errorBox, flairName } from '../util.js';
import { icon } from '../drawings.js';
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
    return h('div', { class: 'bubble ' + (m.mine ? 'mine' : 'theirs') + (m.file?.image ? ' has-img' : ''), title: new Date(m.ts).toLocaleString() }, m.from && !m.mine ? h('b', { class: 'bfrom' }, flairName(m.from)) : null, m.file ? fileView(m.file) : null, m.body ? h('span', null, document.createTextNode(m.body)) : null);
  }
  const fmtSize = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
  function fileView(f) {
    const url = '/api/files/' + f.id;
    if (f.image) return h('a', { class: 'chat-img-link', href: url, target: '_blank', rel: 'noopener' }, h('img', { class: 'chat-img', src: url, alt: f.name, loading: 'lazy', onload: () => { if (log) log.scrollTop = log.scrollHeight; } }));
    return h('a', { class: 'chat-file', href: url, download: f.name }, h('span', { class: 'cf-ico', 'aria-hidden': 'true' }, '📄'), h('span', { class: 'cf-txt' }, h('strong', null, f.name), h('small', null, fmtSize(f.size) + ' · tap to download')));
  }
  // ---- attaching: the paperclip, pasting a picture, or dropping a file on the chat
  let pending = null, pendingBox = null;
  const FILE_MAX = 5 * 1024 * 1024;
  function setPending(f) {
    if (f && f.size > FILE_MAX) { toast('Files can be up to 5 MB', 'error'); return; }
    pending = f || null; if (!pendingBox) return; clear(pendingBox); pendingBox.hidden = !pending; if (!pending) return;
    const isImg = /^image\//.test(pending.type); const url = isImg ? URL.createObjectURL(pending) : null;
    pendingBox.append(url ? h('img', { class: 'pend-thumb', src: url, alt: '' }) : h('span', { class: 'cf-ico', 'aria-hidden': 'true' }, '📄'), h('span', { class: 'grow ellip' }, pending.name || 'pasted image', h('small', { class: 'muted' }, ' · ' + fmtSize(pending.size))), h('button', { class: 'btn small ghost', 'aria-label': 'Remove attachment', onclick: () => setPending(null) }, '✕'));
  }
  const toB64 = async (file) => { const u = new Uint8Array(await file.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  function composer(placeholder) {
    pending = null; pendingBox = h('div', { class: 'pending row', hidden: true });
    const inp = h('input', { class: 'msg-input', placeholder, maxLength: 500, 'aria-label': 'Message', onkeydown: (e) => { if (e.key === 'Enter') send(); }, onpaste: (e) => { const f = [...(e.clipboardData?.files || [])][0]; if (f) { e.preventDefault(); setPending(f); } } });
    const pick = h('input', { type: 'file', class: 'pick-any', hidden: true, onchange: () => { if (pick.files[0]) setPending(pick.files[0]); pick.value = ''; } });
    input = inp;
    const gifPick = h('input', { type: 'file', accept: 'image/gif', hidden: true, onchange: () => { if (gifPick.files[0]) { setPending(gifPick.files[0]); gifPop.hidden = true; } gifPick.value = ''; } });
    const gifPop = h('div', { class: 'gif-pop card', hidden: true, role: 'dialog', 'aria-label': 'Choose a GIF' });
    let gifs = null;
    const drawGifs = async (q = '') => {
      if (!gifs) { try { gifs = await (await fetch('/img/gifs/index.json')).json(); } catch { gifs = []; } }
      const grid = gifPop.querySelector('.gif-grid'); clear(grid);
      const list = gifs.filter((g) => g.label.toLowerCase().includes(q.toLowerCase()));
      if (!list.length) grid.append(h('p', { class: 'muted small' }, 'No GIFs match. Try another word, or upload your own.'));
      for (const g of list) grid.append(h('button', { class: 'gif-item', type: 'button', title: g.label, 'aria-label': 'Send GIF: ' + g.label, onclick: () => { gifPop.hidden = true; sendGif(g.id); } }, h('img', { src: `/img/gifs/${g.id}.gif`, alt: g.label, loading: 'lazy' })));
    };
    const gifSearch = h('input', { placeholder: 'Search GIFs', 'aria-label': 'Search GIFs', oninput: (e) => drawGifs(e.target.value) });
    gifPop.append(h('div', { class: 'row gif-top' }, gifSearch, h('button', { class: 'btn small', type: 'button', onclick: () => gifPick.click() }, h('span', null, icon('up'), ' Upload a GIF'))), h('div', { class: 'gif-grid' }));
    const gifBtn = h('button', { class: 'btn ghost attach-btn gif-btn', title: 'Send a GIF', 'aria-label': 'Send a GIF', 'aria-expanded': 'false', onclick: () => { gifPop.hidden = !gifPop.hidden; gifBtn.setAttribute('aria-expanded', String(!gifPop.hidden)); if (!gifPop.hidden) { drawGifs(gifSearch.value); gifSearch.focus(); } } }, icon('gif', 'big'));
    return h('div', { class: 'composer' }, gifPop, pendingBox, h('div', { class: 'row chat-input' }, h('button', { class: 'btn ghost attach-btn', title: 'Attach a picture, GIF or file', 'aria-label': 'Attach a file', onclick: () => pick.click() }, '📎'), gifBtn, gifPick, pick, inp, h('button', { class: 'btn primary', onclick: send }, 'Send')));
  }
  pane.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files') && (active || activeG)) e.preventDefault(); });
  pane.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f && (active || activeG)) { e.preventDefault(); setPending(f); } });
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
      const comp = composer('Write to the group…');
      const people = h('div', { class: 'group-people card', hidden: true });
      const drawPeople = () => {
        clear(people); const mine = r.group.owner;
        people.append(h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('strong', null, `${r.members.length} of ${r.group.max} people`), mine ? h('button', { class: 'btn small ghost', onclick: async () => { const n = prompt('New group name', r.group.name); if (!n) return; try { await post(`/api/groups/${activeG}/rename`, { name: n }); openGroup(); loadThreads(); } catch (e) { toast(e.message, 'error'); } } }, 'Rename') : null));
        for (const m of r.members) people.append(h('div', { class: 'row gp' }, avatar(m, 24), userLink(m.username), m.isOwner ? h('span', { class: 'chip' }, 'Owner') : null, h('span', { class: 'grow' }), mine && !m.isOwner ? h('button', { class: 'btn small ghost danger', onclick: async () => { try { await post(`/api/groups/${activeG}/kick`, { username: m.username }); openGroup(); } catch (e) { toast(e.message, 'error'); } } }, 'Remove') : null));
        if (mine) { const add = h('input', { placeholder: 'Add a username', 'aria-label': 'Add a person', onkeydown: (e) => { if (e.key === 'Enter') go(); } }); const go = async () => { if (!add.value.trim()) return; try { await post(`/api/groups/${activeG}/members`, { username: add.value.trim() }); openGroup(); loadThreads(); } catch (e) { toast(e.message, 'error'); } }; people.append(h('div', { class: 'row' }, add, h('button', { class: 'btn small', onclick: go }, 'Add'))); }
      };
      drawPeople();
      const leave = async () => { if (!confirm('Leave this group?')) return; try { await post(`/api/groups/${activeG}/leave`); location.hash = '#/messages'; } catch (e) { toast(e.message, 'error'); } };
      pane.append(h('div', { class: 'chat-head row' }, h('a', { class: 'btn small ghost back-btn', href: '#/messages' }, '←'), h('span', { class: 'gav', 'aria-hidden': 'true' }, '👥'), h('strong', { class: 'grow' }, r.group.name), h('button', { class: 'btn small ghost', 'aria-label': 'Members', onclick: () => { people.hidden = !people.hidden; } }, '👥 ' + r.members.length), h('button', { class: 'btn small ghost', onclick: leave }, 'Leave')), people, log, comp);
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
      const comp = composer('Write a message…');
      pane.append(h('div', { class: 'chat-head row' }, h('a', { class: 'btn small ghost back-btn', href: '#/messages' }, '←'), avatar(r.user, 28), userLink(r.user.username)), log, comp);
      log.scrollTop = log.scrollHeight; loadThreads();
    } catch (e) { clear(pane); pane.append(errorBox(e.message)); }
  }
  async function sendGif(id) {
    if (sending) return; sending = true;
    try {
      const out = activeG ? await post(`/api/groups/${activeG}/messages`, { gif: id }) : await post('/api/messages', { to: active, gif: id });
      log.append(bubble({ mine: true, body: '', ts: Date.now(), file: out.file })); log.scrollTop = log.scrollHeight; loadThreads();
    } catch (e) { toast(e.message, 'error'); } finally { sending = false; }
  }
  let sending = false;
  async function send() {
    const text = input.value.trim(); if ((!text && !pending) || sending) return; sending = true;
    try {
      let file = null;
      if (pending) { const up = await post('/api/attachments', { name: pending.name || 'pasted-image.png', data: await toB64(pending), ...(activeG ? { group: activeG } : { to: active }) }); file = up.file; }
      const out = activeG ? await post(`/api/groups/${activeG}/messages`, { body: text, file: file?.id }) : await post('/api/messages', { to: active, body: text, file: file?.id });
      input.value = ''; setPending(null); log.append(bubble({ mine: true, body: text, ts: Date.now(), file: out.file })); log.scrollTop = log.scrollHeight; loadThreads();
    } catch (e) { toast(e.message, 'error'); } finally { sending = false; }
  }
  ctx.onCleanup(on('ws:dm', (m) => { if (m.from === active && log) { log.append(bubble({ mine: false, body: m.body, ts: m.ts, file: m.file })); log.scrollTop = log.scrollHeight; get('/api/messages/with/' + encodeURIComponent(active)).catch(() => {}); } loadThreads(); }));
  ctx.onCleanup(on('ws:gm', (m) => {
    if (m.removed && m.group === activeG) { toast(m.body, 'info'); location.hash = '#/messages'; return; }
    if (m.group === activeG && log) { log.append(bubble({ mine: false, system: m.from == null, from: m.from, body: m.body, ts: m.ts, file: m.file })); log.scrollTop = log.scrollHeight; get('/api/groups/' + activeG).catch(() => {}); if (m.from == null) openGroup(); }
    loadThreads();
  }));
  root.append(h('h1', null, '✉ Messages'), layout); loadThreads(); openPane();
}
