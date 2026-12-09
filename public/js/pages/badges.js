import { h } from '../util.js';
import { groupedBadges } from '/shared/badges.js';

export default async function badges(root, ctx) {
  ctx.setTitle('Badges');
  const groups = groupedBadges(), total = groups.reduce((n, g) => n + g.badges.length, 0);
  const nav = h('nav', { class: 'badge-jump', 'aria-label': 'Badge categories' }, groups.map((g) => h('a', { class: 'chip', href: '#', onclick: (e) => { e.preventDefault(); document.getElementById('bg-' + g.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, g.icon + ' ' + g.name)));
  root.append(h('h1', null, 'Community badges'),
    h('p', { class: 'muted' }, `${total} thank-you badges in ${groups.length} categories. The owner and admins give them out; they are just for fun and carry no powers.`), nav,
    ...groups.map((g) => h('section', { class: 'card badge-group', id: 'bg-' + g.id },
      h('h2', null, g.icon + ' ' + g.name), h('p', { class: 'muted small' }, g.desc),
      h('div', { class: 'badge-grid' }, g.badges.map((b) => h('div', { class: 'badge-tile' }, h('span', { class: 'cbadge ' + b.tone }, b.icon), h('div', null, h('strong', null, b.name), h('div', { class: 'muted small' }, b.desc))))))));
}
