const {chromium}=require('./ui-helpers.cjs');
(async()=>{const b=await chromium.launch();const p=await b.newPage();const e=[];p.on('pageerror',x=>e.push(x.message));p.on('console',m=>m.type()==='error'&&e.push(m.text()));
await p.goto((process.argv[2]||'http://localhost:3111/')+'#/botmatch');await p.waitForSelector('button:has-text("Start")');
await p.click('button:has-text("Pip")>>nth=0');await p.click('button:has-text("Pip")>>nth=1');await p.click('button:has-text("Fast")');
await p.click('button:has-text("Start")');await p.waitForTimeout(6000);
console.log('moves so far',await p.locator('.moves .mv, .moves [data-ply], .moves span').count(),(await p.innerText('.side-panel')).slice(0,400).replace(/\n/g,' | '));
await p.click('button:has-text("Pause")');const t1=await p.innerText('.moves');await p.waitForTimeout(1500);console.log('paused stable',t1===await p.innerText('.moves'));
await p.click('button:has-text("Resume")');await p.waitForTimeout(3000);await p.click('button:has-text("Restart")');console.log('restart moves',(await p.innerText('.moves')).length,e);await b.close()})()
