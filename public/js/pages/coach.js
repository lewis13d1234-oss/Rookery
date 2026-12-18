import { withIcon } from '../drawings.js';
// The Coach page: play a game against a coach (each has their own strength and personality).
// Further down: the optional in-game helper, which uses whichever coach is chosen there.
import { h } from '../util.js';
import { COACHES, LINES } from '../coach-lines.js';
import { coachPref, setCoachPref } from '../coach.js';
import { COACH_OPPS } from '../coach-opp.js';

const SAMPLES = [['best', '★ Best move'], ['good', 'Good move'], ['inaccuracy', '?! Inaccuracy'], ['mistake', '? Mistake'], ['blunder', '?? Blunder'], ['hint1', '💡 Hint'], ['opening', '📖 Opening'], ['mateFor', 'Mate ahead'], ['win', '🏆 You won'], ['lose', 'You lost']];
const FILL = { san: 'Qxb2', best: 'Nf3', n: '2', name: 'Italian Game' };
const sample = (who, kind) => ((LINES[who] || LINES.maple)[kind] || [''])[0].replace(/\{(\w+)\}/g, (_, k) => FILL[k] ?? '');

export default async function coachPage(root, ctx) {
  ctx.setTitle('Coach');
  const pref = coachPref(); let on = pref.on, who = pref.who, kind = 'best';
  const bubble = h('div', { class: 'coach-bubble big', role: 'status', 'aria-live': 'polite' });
  const grid = h('div', { class: 'coach-grid' }), kinds = h('div', { class: 'seg' }), toggle = h('button', { type: 'button' }), status = h('p', { class: 'muted' });
  const me = () => COACHES.find((c) => c.id === who) || COACHES[0];
  function draw() {
    const c = me();
    toggle.className = 'btn large' + (on ? '' : ' primary'); toggle.textContent = on ? 'Turn coach off' : 'Turn coach on'; toggle.setAttribute('aria-pressed', String(on));
    status.replaceChildren(...withIcon(on ? `${c.icon} ${c.name} is on. They will coach you in every game against the computer.` : 'The coach is off. Games against the computer are unassisted until you turn it on.'));
    grid.replaceChildren(...COACHES.map((k) => h('button', { type: 'button', class: 'card coach-pick' + (k.id === who ? ' chosen' : ''), 'aria-pressed': String(k.id === who), onclick: () => { who = k.id; on = true; setCoachPref({ who, on }); kind = 'best'; draw(); } },
      h('span', { class: 'coach-icon big', 'aria-hidden': 'true' }, k.icon), h('strong', null, k.name), h('span', { class: 'muted small' }, k.about), h('span', { class: 'coach-quote' }, '“' + sample(k.id, 'mistake') + '”'), k.id === who ? h('span', { class: 'chip good' }, 'Your coach') : h('span', { class: 'btn small' }, 'Choose'))));
    kinds.replaceChildren(...SAMPLES.map(([k, t]) => h('button', { type: 'button', class: kind === k ? 'active' : '', onclick: () => { kind = k; draw(); } }, t)));
    bubble.textContent = sample(who, kind); bubble.dataset.kind = kind;
  }
  toggle.onclick = () => { on = !on; setCoachPref({ on, who }); draw(); };
  const side = (c) => h('div', { class: 'seg' }, [['w', '♔ White'], ['r', '🎲 Random'], ['b', '♚ Black']].map(([k, t]) => h('button', { type: 'button', class: sides[c.id] === k ? 'active' : '', onclick: () => { sides[c.id] = k; drawOpps(); } }, t)));
  const sides = {}, opps = h('div', { class: 'coach-grid' });
  const drawOpps = () => opps.replaceChildren(...COACH_OPPS.map((c) => { sides[c.id] = sides[c.id] || 'r'; return h('div', { class: 'card coach-pick opp' },
    h('span', { class: 'coach-icon big', 'aria-hidden': 'true' }, c.icon), h('strong', null, c.name), h('span', { class: 'muted small' }, c.style), h('span', { class: 'chip' }, `Strength ≈${c.elo}`), h('span', { class: 'coach-quote' }, '“' + c.start + '”'), side(c),
    h('a', { class: 'btn primary', href: `#/play/computer?coach=${c.id}&color=${sides[c.id]}` }, `Play ${c.name.replace('Coach ', '')}`)); }));
  root.append(
    h('h1', null, 'Play a coach'),
    h('p', { class: 'lead muted' }, 'Each coach is an opponent with their own strength and personality. They chat as you play, and react to checks and captures. Beat them all, from gentle Maple up to deep Sage.'),
    opps,
    h('details', { class: 'card coach-helper', style: { marginTop: '24px' } }, h('summary', null, h('strong', null, 'Want a helper during normal games?')),
      h('p', { class: 'muted' }, 'This is separate from playing a coach. In ordinary games against the computer, a helper can grade your moves, give hints and review the game. Choose who helps and switch it on or off here.'),
      h('div', { class: 'coach-hero' }, h('div', null, status), toggle), h('h3', { style: { marginTop: '16px' } }, 'Choose your helper'), grid,
      h('h3', { style: { marginTop: '16px' } }, 'How they will talk to you'), kinds, bubble));
  drawOpps();
  draw();
}
