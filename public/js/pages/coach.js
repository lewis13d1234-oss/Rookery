// The Coach page: pick who coaches you, turn coaching on or off, and hear how each coach talks.
// Games against the computer use whatever is chosen here; the game screen only shows a small coach card.
import { h } from '../util.js';
import { COACHES, LINES } from '../coach-lines.js';
import { coachPref, setCoachPref } from '../coach.js';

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
    status.textContent = on ? `${c.icon} ${c.name} is on. They will coach you in every game against the computer.` : 'The coach is off. Games against the computer are unassisted until you turn it on.';
    grid.replaceChildren(...COACHES.map((k) => h('button', { type: 'button', class: 'card coach-pick' + (k.id === who ? ' chosen' : ''), 'aria-pressed': String(k.id === who), onclick: () => { who = k.id; on = true; setCoachPref({ who, on }); kind = 'best'; draw(); } },
      h('span', { class: 'coach-icon big', 'aria-hidden': 'true' }, k.icon), h('strong', null, k.name), h('span', { class: 'muted small' }, k.about), h('span', { class: 'coach-quote' }, '“' + sample(k.id, 'mistake') + '”'), k.id === who ? h('span', { class: 'chip good' }, 'Your coach') : h('span', { class: 'btn small' }, 'Choose'))));
    kinds.replaceChildren(...SAMPLES.map(([k, t]) => h('button', { type: 'button', class: kind === k ? 'active' : '', onclick: () => { kind = k; draw(); } }, t)));
    bubble.textContent = sample(who, kind); bubble.dataset.kind = kind;
  }
  toggle.onclick = () => { on = !on; setCoachPref({ on, who }); draw(); };
  root.append(
    h('h1', null, 'Coach'),
    h('p', { class: 'lead muted' }, 'A coach watches your games against the computer, grades every move, warns you about threats and helps when you are stuck. Pick the one you like. It is free, like everything here.'),
    h('section', { class: 'card coach-hero' }, h('div', null, status), toggle, h('a', { class: 'btn primary large', href: '#/play/computer' }, '♞ Play with your coach')),
    h('h2', { style: { marginTop: '24px' } }, 'Choose your coach'), grid,
    h('h2', { style: { marginTop: '24px' } }, 'How they will talk to you'), h('p', { class: 'muted' }, 'Tap a situation to hear what your coach says.'), kinds, bubble,
    h('h2', { style: { marginTop: '24px' } }, 'What a coach does'),
    h('div', { class: 'grid-3' }, [['★ ? ?! ??', 'Grades every move', 'Each move you play is marked in the move list, from best move to blunder.'], ['💡', 'Two-step hints', 'First a nudge about which piece to look at, then the move itself if you still need it.'], ['↶', 'Take back mistakes', 'Played something silly? Your coach lets you take it back and try again.'], ['📖', 'Names openings', 'Learn the name of the opening you are playing as you play it.'], ['⚠', 'Warns about danger', 'Heads-up about mate threats and big swings in the game.'], ['🔍', 'Reviews the game', 'After the game you get your accuracy and the key moments to look at again.']].map(([i, t, d]) => h('div', { class: 'card' }, h('div', { class: 'coach-feat' }, i), h('h3', { style: { margin: '6px 0' } }, t), h('p', { class: 'muted', style: { margin: 0 } }, d)))));
  draw();
}
