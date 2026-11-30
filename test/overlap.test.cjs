// Overlap audit: sibling buttons, links and inputs must never sit on top of each other (catches CSS class collisions).
const { chromium } = require('./ui-helpers.cjs');
const file = process.argv[2];
const ROUTES = ['/', '/play', '/local', '/online', '/puzzles', '/puzzles/daily', '/learn', '/learn/knights', '/openings', '/board', '/analysis', '/editor', '/botmatch', '/support', '/about', '/me', '/profile', '/settings', '/admin'];
(async () => {
  const b = await chromium.launch(); let bad = 0, n = 0;
  for (const W of [1280, 375]) {
    const c = await b.newContext({ viewport: { width: W, height: 900 } }); const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    for (const r of ROUTES) {
      await p.goto('file://' + file + '#' + r); await p.waitForTimeout(900); n++;
      const hits = await p.evaluate(() => {
        const out = []; const vis = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 4 && r.height > 4; };
        for (const par of document.querySelectorAll('#app *')) {
          const kids = [...par.children].filter((k) => /^(BUTTON|A|INPUT|SELECT|LABEL)$/.test(k.tagName) && vis(k) && getComputedStyle(k).display !== 'inline' && getComputedStyle(k).position !== 'absolute' && getComputedStyle(k).position !== 'fixed');
          for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
            const a = kids[i].getBoundingClientRect(), d = kids[j].getBoundingClientRect(); const ox = Math.min(a.right, d.right) - Math.max(a.left, d.left), oy = Math.min(a.bottom, d.bottom) - Math.max(a.top, d.top);
            if (ox > 4 && oy > 4) out.push((kids[i].className || kids[i].tagName) + ' / ' + (kids[j].className || kids[j].tagName) + ' in .' + (par.className || par.tagName).toString().split(' ')[0]);
          }
        }
        return out.slice(0, 4);
      });
      if (hits.length) { bad++; console.log(`FAIL ${W}px ${r}: ${hits.join(' | ')}`); }
    }
    if (errs.length) { bad++; console.log('FAIL page errors: ' + errs.slice(0, 3).join(' ; ')); }
    await c.close();
  }
  console.log(`\n${n - bad}/${n} page views have no overlapping controls`); await b.close(); process.exit(bad ? 1 : 0);
})();
