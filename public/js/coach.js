// Coaches: friendly characters who comment on your moves in games against the computer.
// A second engine worker scores every legal move in the background, so the computer's replies are never delayed.
import { h } from './util.js';
import { Chess } from '/shared/chess.js';
import { coachScores, cancelCoach } from './engine-client.js';
import { classify, judgeMove } from '/shared/coachcore.js';

export const COACHES = [
  { id: 'maple', icon: '🍁', name: 'Coach Maple', about: 'Warm and encouraging' },
  { id: 'granite', icon: '🗿', name: 'Coach Granite', about: 'Blunt and to the point' },
  { id: 'nova', icon: '🔭', name: 'Coach Nova', about: 'Calm and analytical' },
];
const LINES = {
  maple: {
    intro: ['Hello! I will watch your moves and cheer you on. Ask me for a hint any time.'],
    best: ['{san}! That is exactly what I would play. Lovely!', 'Wonderful, {san} is the best move here!'],
    good: ['{san} is a solid choice. Well done!', 'Nice and sensible. {san} works well.'],
    inaccuracy: ['{san} is playable, but {best} was a little stronger. No worries!', 'Not bad! {best} would have squeezed a bit more out of it.'],
    mistake: ['Oops, {san} gives something away. {best} was better. You can take it back if you like!', 'That one is a little risky. Take a look at {best}.'],
    blunder: ['Oh no, {san} loses a lot. Want to take it back? {best} was much safer.', 'Careful! {san} is a big slip. Let us try {best} instead.'],
    win: ['You did it! I am so proud of you!'], lose: ['Good fight. Every game teaches us something. Shall we go again?'], draw: ['A draw is a fine result. Well played!'],
  },
  granite: {
    intro: ['I will tell you straight when you slip. Do not slip.'],
    best: ['{san}. Correct.', 'Best move. {san}. Keep going.'],
    good: ['{san} is acceptable.', 'Fine. Not perfect, but fine.'],
    inaccuracy: ['{san} is imprecise. {best} was better.', 'Sloppy. {best} was the move.'],
    mistake: ['{san} is a mistake. {best} was needed. Take it back.', 'You are giving ground. {best}, not {san}.'],
    blunder: ['{san}? That is a blunder. {best} was the move. Take it back.', 'That loses material or the game. {best}. Look harder next time.'],
    win: ['A win. Earned. Do not get comfortable.'], lose: ['You lost. Find out why and fix it.'], draw: ['A draw. You could have done better, or worse.'],
  },
  nova: {
    intro: ['I will evaluate each of your moves against the engine and tell you what changed.'],
    best: ['{san} matches the engine\'s top choice.', 'Optimal. {san} keeps your advantage intact.'],
    good: ['{san} is close to the best line. A small difference only.', 'A reasonable move. {san} loses very little.'],
    inaccuracy: ['{san} gives up a little. {best} was slightly more accurate.', 'The evaluation dips a bit after {san}. {best} was stronger.'],
    mistake: ['{san} worsens your position noticeably. The engine prefers {best}.', 'A clear drop after {san}. Compare it with {best}.'],
    blunder: ['{san} swings the evaluation sharply. {best} was the move to find.', 'Large evaluation loss after {san}. Consider {best} and why it works.'],
    win: ['Result: win. Your accuracy was good. Review any red moves.'], lose: ['Result: loss. Review the moves I marked as mistakes.'], draw: ['Result: draw. The position was balanced overall.'],
  },
};
const pick = (a, n) => a[n % a.length];
const sanOf = (fen, uci) => { try { return new Chess(fen).move(uci)?.san || uci; } catch (e) { return uci; } };
const KEY = 'rk_coach';
const load = () => { try { return { on: false, who: 'maple', ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { return { on: false, who: 'maple' }; } };
const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage blocked */ } };

/** opts: { human, depth, showMove(uci), hintSquare(uci), takeback(), canTakeback() } */
export function makeCoach(opts) {
  const st = load(); let n = 0, jobs = new Map(), dead = false; const tally = { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
  const who = () => COACHES.find((c) => c.id === st.who) || COACHES[0];
  const bubble = h('div', { class: 'coach-bubble', role: 'status', 'aria-live': 'polite' }), tools = h('div', { class: 'row coach-tools' }), head = h('div', { class: 'coach-head' });
  const el = h('div', { class: 'card coach-card' }, head, bubble, tools);
  const say = (t, kind) => { bubble.textContent = t; bubble.dataset.kind = kind || ''; };
  const line = (kind, vars = {}) => { const set = LINES[st.who] || LINES.maple; return pick(set[kind], n++).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? ''); };
  function draw() {
    head.replaceChildren(h('span', { class: 'coach-icon', 'aria-hidden': 'true' }, who().icon), h('div', { class: 'grow' }, h('strong', null, who().name), h('div', { class: 'muted small' }, st.on ? who().about : 'Your personal chess coach')),
      h('button', { class: 'btn small' + (st.on ? '' : ' primary'), type: 'button', 'aria-pressed': st.on, onclick: () => { st.on = !st.on; save(st); draw(); if (st.on) { say(line('intro')); prepare(lastFen); } else { say(''); opts.clear?.(); } } }, st.on ? 'Turn off' : 'Turn on'));
    tools.replaceChildren();
    if (st.on) {
      const sel = h('select', { class: 'input small', 'aria-label': 'Choose coach', onchange: () => { st.who = sel.value; save(st); draw(); say(line('intro')); } }, COACHES.map((c) => h('option', { value: c.id, selected: c.id === st.who }, `${c.icon} ${c.name}`)));
      tools.append(sel, h('button', { class: 'btn small', type: 'button', onclick: askHint }, '💡 Ask coach'));
    }
    el.classList.toggle('off', !st.on);
  }
  let lastFen = null;
  function prepare(fen) { lastFen = fen; if (!st.on || dead || !fen || jobs.has(fen)) return; jobs.set(fen, coachScores(fen, opts.depth || 5).catch(() => null)); if (jobs.size > 6) jobs.delete(jobs.keys().next().value); }
  async function askHint() { const fen = lastFen; if (!fen) return; say('Let me look…'); const sc = await (jobs.get(fen) || (prepare(fen), jobs.get(fen))); if (dead || fen !== lastFen) return; if (!sc?.length) return say('I could not work that out. Try again in a moment.'); const b = sc[0].move; opts.hintSquare?.(b); const piece = sanOf(fen, b); say(st.who === 'granite' ? `Look at the piece that moves like this: ${piece[0] === piece[0].toUpperCase() && /[KQRBN]/.test(piece[0]) ? 'a ' + { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' }[piece[0]] : 'a pawn'}. Find the move.` : `Try looking at the highlighted piece. It has a strong move!`, 'hint'); }
  /** Call after the human has played `uci` (SAN `san`) from position `fen`. */
  let lastJudge = Promise.resolve();
  const judge = (fen, uci, san) => (lastJudge = judgeNow(fen, uci, san));
  async function judgeNow(fen, uci, san) {
    if (!st.on || dead) return; const sc = await (jobs.get(fen) || coachScores(fen, opts.depth || 5).catch(() => null)); if (dead || !st.on) return;
    const j = judgeMove(sc, uci); if (!j) return; tally[j.kind]++; const bestSan = sanOf(fen, j.best);
    say(line(j.kind, { san, best: bestSan }), j.kind); tools.querySelectorAll('.coach-act').forEach((b) => b.remove());
    if (j.kind === 'mistake' || j.kind === 'blunder' || j.kind === 'inaccuracy') {
      tools.append(h('button', { class: 'btn small coach-act', type: 'button', onclick: () => opts.showMove?.(j.best) }, 'Show better move'));
      if (j.kind !== 'inaccuracy') tools.append(h('button', { class: 'btn small coach-act', type: 'button', onclick: () => { if (opts.canTakeback?.() === false) return; opts.takeback?.(); say('No problem. Try again!'); tools.querySelectorAll('.coach-act').forEach((b) => b.remove()); } }, 'Take back'));
    }
  }
  async function end(outcome) { await lastJudge; if (!st.on || dead) return; const bad = tally.mistake + tally.blunder; say(line(outcome) + (bad ? ` You made ${bad} mistake${bad === 1 ? '' : 's'} and ${tally.best} best move${tally.best === 1 ? '' : 's'}.` : tally.best ? ` ${tally.best} best move${tally.best === 1 ? '' : 's'}, no big mistakes.` : '')); tools.querySelectorAll('.coach-act').forEach((b) => b.remove()); }
  draw(); if (st.on) say(line('intro'));
  return { el, prepare, judge, end, reset() { tools.querySelectorAll('.coach-act').forEach((b) => b.remove()); }, destroy() { dead = true; cancelCoach(); } };
}
