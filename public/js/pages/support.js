// Support page: contact email plus quick answers. Works in both editions.
import { h, toast } from '../util.js';

export const SUPPORT_EMAIL = 'rookerysupport@gmail.com';
const FAQ = [
  ['Is Rookery really free?', 'Yes. No ads, no premium tier and nothing locked behind a paywall, now or later.'],
  ['I lost my account or cannot sign in.', 'Email us from the address you registered with and give your username. Never send your password; nobody here will ever ask for it.'],
  ['How do I report a player?', 'Use the Report button on their profile or game. Include a link to the game if you can.'],
  ['I found a bug.', 'Email us what you did, what you expected and what happened. Your browser and device help a lot, and a screenshot is even better.'],
  ['The site says I have an old version.', 'Press Refresh on the banner, or reload the page. If it keeps showing, clear the site data and try again.'],
  ['I have an idea for a feature.', 'We would love to hear it. Send it over.'],
];

export default async function support(root) {
  let email = SUPPORT_EMAIL;
  try { if (window.__rkStatic) throw 0; const r = await fetch('/api/config', { cache: 'no-store' }); if (r.ok) { const c = await r.json(); if (c.support) email = c.support; } } catch (e) { /* standalone edition: use the default */ }
  const mail = (subject) => `mailto:${email}?subject=${encodeURIComponent(subject)}`;
  const copy = async () => { try { await navigator.clipboard.writeText(email); toast('Email copied', 'ok'); } catch (e) { toast(email); } };
  root.append(h('div', { class: 'page support-page' },
    h('h1', null, 'Support'),
    h('p', { class: 'muted' }, 'Stuck, found a bug or want to say hello? Email us and a real person will reply.'),
    h('div', { class: 'card support-card' },
      h('div', { class: 'muted' }, 'Support email'),
      h('a', { class: 'support-mail mono', href: mail('Rookery support') }, email),
      h('div', { class: 'row' },
        h('a', { class: 'btn primary', href: mail('Rookery support') }, 'Write an email'),
        h('button', { class: 'btn', type: 'button', onclick: copy }, 'Copy address'),
        h('a', { class: 'btn', href: mail('Rookery bug report') }, 'Report a bug'))),
    h('h2', null, 'Quick answers'),
    ...FAQ.map(([q, a]) => h('details', { class: 'card faq' }, h('summary', null, q), h('p', null, a)))));
}
