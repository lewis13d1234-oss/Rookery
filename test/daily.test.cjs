// Daily puzzle counts once per day: replays do not change the rating and the puzzle locks until tomorrow.
const BASE = process.env.BASE || 'http://localhost:3112'; let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
let cookie = ''; const H = () => ({ 'content-type': 'application/json', 'x-rookery': '1', 'x-forwarded-for': '6.6.' + (Date.now() % 250) + '.4', cookie });
const call = async (m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: H(), body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return { s: r.status, j: await r.json().catch(() => ({})) }; };
(async () => {
  const name = 'daily' + Date.now().toString(36).slice(-5);
  await call('POST', '/api/auth/register', { username: name, email: 'd@x.io', password: 'Passw0rd!long' });
  const a = (await call('GET', '/api/puzzles/daily')).j, b = (await call('GET', '/api/puzzles/daily')).j; // two attempts opened before either is finished
  ok(a.puzzle && a.attempt && !a.doneToday, 'first visit gets the puzzle');
  const bad = a.puzzle.turn === 'w' ? 'a2a3' : 'a7a6';
  const r1 = (await call('POST', `/api/puzzles/attempt/${a.attempt}/move`, { uci: bad })).j;
  ok(r1.ratingChange || r1.correct === false || r1.solved === false, 'first attempt is finished (and rated)');
  const rating1 = (await call('GET', '/api/me')).j;
  const r2 = (await call('POST', `/api/puzzles/attempt/${b.attempt}/move`, { uci: bad })).j;
  ok(r2.alreadyDone === true && !r2.ratingChange, 'a second attempt opened earlier cannot change the rating again');
  const c = (await call('GET', '/api/puzzles/daily')).j;
  ok(c.doneToday === true && c.puzzle === null && c.nextAt > Date.now(), 'daily is locked until tomorrow after playing');
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
