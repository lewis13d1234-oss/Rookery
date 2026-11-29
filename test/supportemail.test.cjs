const {chromium}=require('./ui-helpers.cjs');
(async()=>{const b=await chromium.launch();const c=await b.newContext();const p=await c.newPage();const e=[];p.on('pageerror',x=>e.push(x.message));const B='http://localhost:4596';
const hd={'x-rookery':'1','x-forwarded-for':'8.8.'+Math.floor(Math.random()*250)+'.2'};
console.log('reg',(await c.request.post(B+'/api/auth/register',{headers:hd,data:{username:'Rookery',email:'o@x.io',password:'Passw0rd!long'}})).status());
console.log('default',(await (await c.request.get(B+'/api/config')).json()).support);
await p.goto(B+'/');await p.waitForSelector('.owner-panel input[aria-label="Support email"]');
await p.fill('.owner-panel input[aria-label="Support email"]','help@example.com');await p.click('.owner-panel button:has-text("Save support email")');await p.waitForTimeout(800);
console.log('config',(await (await c.request.get(B+'/api/config')).json()).support);
await p.goto(B+'/#/support');await p.waitForSelector('.support-mail');console.log('page',await p.innerText('.support-mail'));
const bad=await c.request.post(B+'/api/owner/settings',{headers:hd,data:{supportEmail:'nope'}});console.log('bad',bad.status());
await p.reload();await p.waitForTimeout(1200);console.log('footer',await p.innerText('.support-link'),e);await b.close()})()
