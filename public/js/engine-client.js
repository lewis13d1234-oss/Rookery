// Promise wrapper over the engine worker. A fresh worker is created if a search must be cancelled.
import { LEVELS } from '/shared/engine.js';
export { LEVELS };
let worker = null, seq = 0; const pending = new Map();
const makeWorker = () => new Worker('/js/engine-worker.js', { type: 'module' });
// A second worker for the coach so its analysis never delays the computer's replies.
let coachWorker = null, coachSeq = 0; const coachPending = new Map();
function ensureCoach() {
  if (coachWorker) return coachWorker;
  coachWorker = makeWorker();
  coachWorker.onmessage = (e) => { const p = coachPending.get(e.data.id); if (!p) return; coachPending.delete(e.data.id); e.data.ok ? p.res(e.data.result) : p.rej(new Error(e.data.error)); };
  coachWorker.onerror = () => { for (const p of coachPending.values()) p.rej(new Error('Coach engine failed')); coachPending.clear(); coachWorker = null; };
  return coachWorker;
}
export const coachScores = (fen, depth = 4) => new Promise((res, rej) => { const id = ++coachSeq; coachPending.set(id, { res, rej }); ensureCoach().postMessage({ id, op: 'root', fen, depth }); });
export function cancelCoach() { if (coachWorker) { coachWorker.terminate(); coachWorker = null; for (const p of coachPending.values()) p.rej(new Error('cancelled')); coachPending.clear(); } }
function ensure() {
  if (worker) return worker;
  worker = makeWorker();
  worker.onmessage = (e) => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); e.data.ok ? p.res(e.data.result) : p.rej(new Error(e.data.error)); };
  worker.onerror = (e) => { for (const p of pending.values()) p.rej(new Error('Engine failed: ' + (e.message || 'worker error'))); pending.clear(); worker = null; };
  return worker;
}
function call(msg) { const id = ++seq; return new Promise((res, rej) => { pending.set(id, { res, rej }); ensure().postMessage({ id, ...msg }); }); }
export const engineMove = (fen, level, cap) => call({ op: 'move', fen, level, cap });
export const genMove = (fen, level, variant) => call({ op: 'gen', fen, level, variant });
export const antiMove = (fen, level) => call({ op: 'anti', fen, level });
export const analyse = (fen, { depth = 10, movetime = 800 } = {}) => call({ op: 'analyse', fen, depth, movetime });
export const rootScores = (fen, depth = 4) => call({ op: 'root', fen, depth });
export function cancelEngine() { if (worker) { worker.terminate(); worker = null; for (const p of pending.values()) p.rej(new Error('cancelled')); pending.clear(); } }
