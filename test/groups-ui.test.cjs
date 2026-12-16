// Group chats in the browser: create a group, message it, see it arrive live, remove a member.  (server edition, fresh database)
const { chromium, watchErrors } = require('./ui-helpers.cjs');
const base = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
const H = (ip) => ({ 'X-Rookery': '1', 'Content-Type': 'application/json', 'x-forwarded-for': ip });
const reg = (u, ip) => fetch(base + 'api/auth/register', { method: 'POST', headers: H(ip), body: JSON.stringify({ username: u, password: 'correct horse battery' }) });
(async () => {
  await reg('grp_ann', '8.8.8.1'); await reg('grp_ben', '8.8.8.2'); const b = await chromium.launch(); const errs = [];
  const login = async (u) => { const c = await b.newContext({ viewport: { width: 1300, height: 900 } }); const p = await c.newPage(); watchErrors(p, errs, u); await p.goto(base + '#/login'); await p.fill('input[autocomplete="username"]', u); await p.fill('input[type="password"]', 'correct horse battery'); await p.click('form button[type="submit"], form .btn.primary'); await p.waitForSelector('.user-btn'); return p; };
  const ann = await login('grp_ann'), ben = await login('grp_ben');
  await ben.goto(base + '#/messages'); await ben.waitForSelector('.thread-tools');
  await ann.goto(base + '#/messages'); await ann.waitForSelector('.thread-tools'); await ann.click('text=New group');
  await ann.fill('input[aria-label="Group name"]', 'Endgame club'); await ann.fill('input[aria-label="Members"]', 'grp_ben'); await ann.click('text=Create group');
  await ann.waitForSelector('.chat-head strong:has-text("Endgame club")'); ok(true, 'the group is created and opens');
  await ben.waitForSelector('.thread.group:has-text("Endgame club")', { timeout: 8000 }); ok(true, 'the new member sees the group in their list without reloading');
  await ben.click('.thread.group'); await ben.waitForSelector('.chat-input input');
  await ann.fill('.chat-input input', 'welcome to the club'); await ann.press('.chat-input input', 'Enter');
  await ben.waitForSelector('.bubble:has-text("welcome to the club")', { timeout: 8000 }); ok(true, 'a message arrives live');
  ok(await ben.locator('.bubble.theirs .bfrom:has-text("grp_ann")').count() === 1, 'the sender is named on the message');
  await ben.fill('.chat-input input', 'thanks!'); await ben.press('.chat-input input', 'Enter');
  await ann.waitForSelector('.bubble:has-text("thanks!")', { timeout: 8000 }); ok(true, 'replies come back');
  await ann.click('.chat-head button:has-text("👥")'); await ann.waitForSelector('.group-people .gp'); ok(await ann.locator('.group-people .gp').count() === 2, 'the owner sees both people');
  await ann.click('.group-people button:has-text("Remove")'); await ben.waitForFunction(() => location.hash === '#/messages', null, { timeout: 8000 }); ok(true, 'a removed member is taken out of the group');
  await ben.waitForTimeout(500); ok(await ben.locator('.thread.group').count() === 0, 'and it disappears from their list');
  ok(errs.length === 0, 'no console errors ' + errs.join('|')); await b.close(); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
