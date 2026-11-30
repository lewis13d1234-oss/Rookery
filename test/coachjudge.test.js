// Unit test: the coach grades moves by how much worse they are than the engine's best.
import { Engine } from '../shared/engine.js';
import { Chess } from '../shared/chess.js';
import { judgeMove, classify, mateIn, situation, accuracy } from '../shared/coachcore.js';
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
ok(classify(0, true) === 'best' && classify(30, false) === 'good' && classify(80, false) === 'inaccuracy' && classify(200, false) === 'mistake' && classify(900, false) === 'blunder', 'thresholds');
const fen = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2'; // 1.f3 e5, white to move
const sc = new Engine().rootScores(new Chess(fen), 5);
const j = judgeMove(sc, 'g2g4'); ok(j && j.kind === 'blunder' && j.loss > 250, 'g4?? (allows Qh4#) is a blunder: loss ' + j?.loss);
const g = judgeMove(sc, sc[0].move); ok(g.kind === 'best', 'the engine top move is "best"');
ok(mateIn(29999) === 1 && mateIn(29997) === 2 && mateIn(-29998) === -1 && mateIn(500) === null, 'mate distance from scores');
ok(situation(29997, 0).kind === 'mateFor' && situation(-29999, 0).kind === 'mateAgainst', 'mate situations');
ok(situation(-400, 0).kind === 'trouble' && situation(-400, -350) === null, 'trouble is announced once, when it starts');
ok(situation(450, 100).kind === 'winning' && situation(450, 400) === null && situation(50, 0) === null, 'winning is announced once; quiet positions say nothing');
ok(accuracy({ best: 5, good: 3, inaccuracy: 2, mistake: 0, blunder: 0 }) === 90 && accuracy({ best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 }) === null, 'accuracy percentage');
process.exit(bad ? 1 : 0);
