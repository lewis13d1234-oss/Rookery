// Pages listed in public/js/hidden-pages.js show the not-found page and have no links; visible pages still work.
const fs = require('fs'), path = require('path'); const { chromium, watchErrors } = require('./ui-helpers.cjs');
const url = process.argv[2]; let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); if (c) console.log('PASS', m); };
const hidden = [...fs.readFileSync(path.join(__dirname, '../public/js/hidden-pages.js'), 'utf8').match(/HIDDEN_PAGES = \[([^\]]*)\]/)[1].matchAll(/'([a-z]+)'/g)].map((m) => m[1]);
(async () => {
  const b = await chromium.launch(); const errs = []; const p = await b.newPage({ viewport: { width: 1100, height: 900 } }); watchErrors(p, errs, 'hid');
  ok(hidden.length > 0, 'pages are switched off: ' + hidden.join(', '));
  for (const name of hidden) { await p.goto(url + '#/x'); await p.goto(url + '#/' + (name === 'train' ? 'train' : name)); await p.waitForTimeout(500);
    ok(/This square is empty/.test(await p.innerText('body')), `#/${name} shows the not-found page`); }
  await p.goto(url + '#/x'); await p.goto(url + '#/learn'); await p.waitForTimeout(700);
  const links = await p.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')));
  ok(hidden.every((n) => !links.some((l) => l === '#/' + n || l.startsWith('#/' + n + '/'))), 'no links to hidden pages on the Learn page or footer');
  await p.goto(url + '#/x'); await p.goto(url + '#/openings'); await p.waitForTimeout(600); ok(!/This square is empty/.test(await p.innerText('body')), 'the original Openings page still works');
  ok(errs.length === 0, 'no console errors ' + errs.join(';')); console.log(`${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
