// Unit test: the coach grades moves by how much worse they are than the engine's best.
import { Engine } from '../shared/engine.js';
import { Chess } from '../shared/chess.js';
import { judgeMove, classify } from '../shared/coachcore.js';
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
ok(classify(0, true) === 'best' && classify(30, false) === 'good' && classify(80, false) === 'inaccuracy' && classify(200, false) === 'mistake' && classify(900, false) === 'blunder', 'thresholds');
const fen = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2'; // 1.f3 e5, white to move
const sc = new Engine().rootScores(new Chess(fen), 5);
const j = judgeMove(sc, 'g2g4'); ok(j && j.kind === 'blunder' && j.loss > 250, 'g4?? (allows Qh4#) is a blunder: loss ' + j?.loss);
const g = judgeMove(sc, sc[0].move); ok(g.kind === 'best', 'the engine top move is "best"');
process.exit(bad ? 1 : 0);
