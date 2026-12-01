// Coaches: friendly characters who watch your games against the computer.
// They grade each move, point out threats and big swings, name openings, give two-step hints and review the game.
// A second engine worker scores every legal move in the background, so the computer's replies are never delayed.
import { h } from './util.js';
import { Chess } from '/shared/chess.js';
import { classify as classifyOpening } from '/shared/openings.js';
import { coachScores, cancelCoach } from './engine-client.js';
import { judgeMove, situation, accuracy, MARK } from '/shared/coachcore.js';
import { COACHES, LINES } from './coach-lines.js';
export { COACHES };

const KEY = 'rk_coach';
const load = () => { try { return { on: false, who: 'maple', ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { return { on: false, who: 'maple' }; } };
const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage blocked */ } };
/** The saved choice, shared by the setup screen and the in-game card. */
export const coachPref = () => { const s = load(); return { on: !!s.on, who: COACHES.some((c) => c.id === s.who) ? s.who : 'maple' }; };
export const setCoachPref = (p) => save({ ...load(), ...p });

const sanOf = (fen, uci) => { try { return new Chess(fen).move(uci)?.san || uci; } catch (e) { return uci; } };
const PIECE = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' };
const KIND_ORDER = ['blunder', 'mistake', 'inaccuracy'];

/** opts: { showMove(uci), hintSquare(uci), clearHints(), takeback(), canTakeback(), goto(ply) } */
export function makeCoach(opts) {
  const st = load(); let n = 0, dead = false, lastFen = null, lastEval = null, lastOpening = null, hintStep = 0;
  const jobs = new Map(), reacted = new Set(), marks = new Map(), moments = [], tally = { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
  const who = () => COACHES.find((c) => c.id === st.who) || COACHES[0];
  const main = h('div', { class: 'coach-main' }), extra = h('div', { class: 'coach-extra muted small' });
  const bubble = h('div', { class: 'coach-bubble', role: 'status', 'aria-live': 'polite' }, main, extra), tools = h('div', { class: 'row coach-tools' }), head = h('div', { class: 'coach-head' }), review = h('div', { class: 'coach-review' });
  const el = h('div', { class: 'card coach-card' }, head, bubble, tools, review);
  const say = (t, kind) => { main.textContent = t; extra.textContent = ''; bubble.dataset.kind = kind || ''; bubble.hidden = !t; };
  const also = (t) => { extra.textContent = t; };
  const line = (kind, vars = {}) => { const set = LINES[st.who] || LINES.maple; return set[kind][n++ % set[kind].length].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? ''); };
  const clearActs = () => tools.querySelectorAll('.coach-act').forEach((b) => b.remove());
  function draw() {
    head.replaceChildren(h('span', { class: 'coach-icon', 'aria-hidden': 'true' }, who().icon), h('div', { class: 'grow' }, h('strong', null, who().name), h('div', { class: 'muted small' }, st.on ? who().about : 'Your personal chess coach')),
      h('button', { class: 'btn small' + (st.on ? '' : ' primary'), type: 'button', 'aria-pressed': st.on, onclick: () => { st.on = !st.on; save(st); draw(); if (st.on) { say(line('intro')); prepare(lastFen, lastSans); } else { say(''); review.replaceChildren(); opts.clearHints?.(); } } }, st.on ? 'Turn off' : 'Turn on'));
    tools.replaceChildren();
    if (st.on) {
      const sel = h('select', { class: 'input small', 'aria-label': 'Choose coach', onchange: () => { st.who = sel.value; save(st); draw(); say(line('intro')); } }, COACHES.map((c) => h('option', { value: c.id, selected: c.id === st.who }, `${c.icon} ${c.name}`)));
      tools.append(sel, h('button', { class: 'btn small coach-hint', type: 'button', onclick: askHint }, hintStep ? '👀 Show me' : '💡 Hint'));
    }
    el.classList.toggle('off', !st.on);
  }
  let lastSans = [];
  function react(fen, sans, sc) {
    if (reacted.has(fen) || dead || !st.on) return; reacted.add(fen); if (reacted.size > 200) reacted.clear();
    const best = sc?.[0]?.score; let msg = '';
    if (typeof best === 'number') { const s = situation(best, lastEval); if (s) msg = line(s.kind, { n: s.n }); lastEval = best; }
    const op = opts.openings === false ? null : classifyOpening(sans || []); if (op && op.name !== lastOpening && (sans || []).length <= 16) { lastOpening = op.name; msg = (msg ? msg + ' ' : '') + line('opening', { name: op.name }); }
    if (msg) also(msg);
  }
  function prepare(fen, sans) {
    lastSans = sans || lastSans; if (fen !== lastFen) { lastFen = fen; hintStep = 0; opts.clearHints?.(); const b = tools.querySelector('.coach-hint'); if (b) b.textContent = '💡 Hint'; }
    if (!st.on || dead || !fen) return;
    if (!jobs.has(fen)) { jobs.set(fen, coachScores(fen, 5).catch(() => null)); if (jobs.size > 8) jobs.delete(jobs.keys().next().value); }
    jobs.get(fen).then((sc) => { if (fen === lastFen) react(fen, sans, sc); });
  }
  async function askHint() {
    const fen = lastFen; if (!fen) return; prepare(fen); const sc = await jobs.get(fen); if (dead || fen !== lastFen) return;
    if (!sc?.length) return say('I could not work that out. Try again in a moment.');
    const b = sc[0].move, btn = tools.querySelector('.coach-hint');
    if (!hintStep) { opts.hintSquare?.(b); hintStep = 1; say(line('hint1')); if (btn) btn.textContent = '👀 Show me'; }
    else { opts.showMove?.(b); say(line('hint2') + ' ' + sanOf(fen, b)); }
  }
  /** Call after the human has played `uci` (SAN `san`) from position `fen`; `idx` is the 0-based ply of that move. */
  let lastJudge = Promise.resolve();
  const judge = (fen, uci, san, idx, sans) => (lastJudge = judgeNow(fen, uci, san, idx, sans));
  async function judgeNow(fen, uci, san, idx, sans) {
    if (!st.on || dead) return; const sc = await (jobs.get(fen) || coachScores(fen, 5).catch(() => null)); if (dead || !st.on) return;
    const j = judgeMove(sc, uci); if (!j) return; tally[j.kind]++; marks.set(idx, j.kind); lastEval = j.score; const bestSan = sanOf(fen, j.best);
    if (KIND_ORDER.includes(j.kind)) moments.push({ idx, san, best: j.best, bestSan, kind: j.kind, loss: j.loss, fen });
    say(line(j.kind, { san, best: bestSan }), j.kind); clearActs(); opts.decorate?.();
    const op = opts.openings === false ? null : classifyOpening(sans || []); if (op && op.name !== lastOpening && (sans || []).length <= 16) { lastOpening = op.name; also(line('opening', { name: op.name })); }
    if (KIND_ORDER.includes(j.kind)) {
      tools.append(h('button', { class: 'btn small coach-act', type: 'button', onclick: () => opts.showMove?.(j.best) }, 'Show better move'));
      if (j.kind !== 'inaccuracy') tools.append(h('button', { class: 'btn small coach-act', type: 'button', onclick: () => { if (opts.canTakeback?.() === false) return; opts.takeback?.(); say('No problem. Try again!'); clearActs(); } }, 'Take back'));
    }
  }
  /** A take-back removed moves: forget grades from `plyCount` onwards. */
  function forget(plyCount) { for (const [i, k] of [...marks]) if (i >= plyCount) { marks.delete(i); tally[k]--; } for (let i = moments.length - 1; i >= 0; i--) if (moments[i].idx >= plyCount) moments.splice(i, 1); opts.decorate?.(); }
  /** Draw the move-quality marks (★ ? ?! ??) on the move list. */
  function decorate(listEl) {
    listEl.querySelectorAll('.mk').forEach((x) => x.remove()); if (!st.on) return; listEl.querySelectorAll('.m').forEach((m) => { const k = marks.get(+m.dataset.ply - 1), t = k && MARK[k]; if (t) m.append(h('span', { class: 'mk mk-' + k, title: k }, t)); });
  }
  async function end(outcome) {
    await lastJudge; if (!st.on || dead) return; clearActs(); const acc = accuracy(tally), bad = tally.mistake + tally.blunder;
    say(line(outcome) + (acc == null ? '' : ` Accuracy: ${acc}%.`) + (bad ? ` ${bad} mistake${bad === 1 ? '' : 's'} to review.` : tally.best ? ' No big mistakes!' : ''));
    const top = moments.slice().sort((a, b) => b.loss - a.loss).slice(0, 5).sort((a, b) => a.idx - b.idx);
    review.replaceChildren(); if (!top.length) return;
    review.append(h('div', { class: 'panel-title' }, 'Key moments'), ...top.map((m) => h('div', { class: 'coach-moment' }, h('span', { class: 'mk mk-' + m.kind }, MARK[m.kind]), h('span', { class: 'grow' }, `Move ${Math.floor(m.idx / 2) + 1}${m.idx % 2 ? '…' : '.'} ${m.san}, better was ${m.bestSan}`), h('button', { class: 'btn small', type: 'button', onclick: () => { opts.goto?.(m.idx); setTimeout(() => opts.showMove?.(m.best), 30); } }, 'Show'))));
  }
  draw(); if (st.on) say(line('intro')); else bubble.hidden = true;
  return { el, prepare, judge, end, decorate, forget, destroy() { dead = true; cancelCoach(); } };
}
