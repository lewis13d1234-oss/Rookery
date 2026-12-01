// About, privacy and fair-play page. Works in both editions.
import { h } from '../util.js';

export default async function about(root) {
  let server = false, email = 'rookerysupport@gmail.com';
  try { if (window.__rkStatic) throw 0; const r = await fetch('/api/config', { cache: 'no-store' }); if (r.ok) { const c = await r.json(); server = true; if (c.support) email = c.support; } } catch (e) { /* standalone edition */ }
  const sec = (title, ...body) => h('section', { class: 'card about-sec' }, h('h2', null, title), ...body.map((t) => h('p', null, t)));
  const contact = h('section', { class: 'card about-sec' }, h('h2', null, 'Contact'), h('p', null, h('span', null, 'Questions, problems or ideas? Email us:'), ' ', h('a', { href: 'mailto:' + email }, email), ' ', h('a', { href: '#/support' }, 'Support')));
  root.append(h('div', { class: 'page about-page' },
    h('h1', null, 'About Rookery'),
    h('p', { class: 'muted' }, 'A chess site that is free for everyone, with nothing hidden behind a paywall.'),
    sec('Our promise', 'No ads, no premium tier and no locked features. Every board, puzzle, lesson and tool is available to everyone, now and later.'),
    server
      ? sec('Your data', 'To play online we store your username, email address (used only for account recovery), a securely hashed password, your games, ratings and profile. We never store your password in readable form and we never sell or share your data. We do not run advertising or tracking scripts.',
        'Profile photos are shrunk on your device before upload. You can change or remove your photo and bio at any time in Settings. To have your account removed, email us.')
      : sec('Your data', 'This edition runs entirely in your browser. Your profiles, games, ratings and settings are saved only on this device, and nothing is sent to a server. Clearing your browser data removes them, so use the export option on the profile page to keep a copy. There are no ads and no tracking.'),
    sec('Fair play', 'Please play fair: no engine help, no cheating and no abusive chat or names. Be kind. Use the Report button for anything that spoils the game for others, and the moderators will take a look.'),
    contact,
    h('div', { class: 'row' }, h('a', { class: 'btn primary', href: '#/support' }, 'Support'), h('a', { class: 'btn', href: '#/' }, 'Home'))));
}
