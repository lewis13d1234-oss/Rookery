const {chromium}=require('./ui-helpers.cjs');
(async()=>{const b=await chromium.launch();const c=await b.newContext();const p=await c.newPage();const e=[];p.on('pageerror',x=>e.push(x.message));
const base=process.argv[2],server=base.startsWith('http');
if(server){await c.request.post(base+'api/auth/register',{headers:{'x-rookery':'1','x-forwarded-for':'7.7.'+Math.floor(Math.random()*250)+'.3'},data:{username:'Colour'+Date.now().toString(36).slice(-4),email:'c@x.io',password:'Passw0rd!long'}});await p.goto(base+'#/settings');await p.click('button:has-text("Profile"), [role=tab]:has-text("Profile")');}
else await p.goto(base+'#/profile');
await p.waitForSelector('.av-swatches');
const bg=()=>p.evaluate(()=>{const a=document.querySelector('.avatar.init');return a?[getComputedStyle(a).backgroundColor,getComputedStyle(a).color,a.textContent]:null});
console.log('before',await bg());
await p.click('.av-swatch[aria-label="Background colour #ec4899"]');await p.waitForTimeout(800);console.log('pink',await bg());
await p.click('.av-swatch[aria-label="Background colour #f5f5f4"]');await p.waitForTimeout(800);console.log('light',await bg());
if(server){await p.click('button[aria-label="Use king avatar"]');await p.waitForTimeout(800);console.log('king keeps colour',await bg(),await p.evaluate(()=>fetch('/api/me').then(r=>r.json()).then(j=>j.user?.avatar||j.avatar)));
 const bad=await p.evaluate(()=>fetch('/api/me',{method:'PUT',headers:{'content-type':'application/json','x-rookery':'1'},body:JSON.stringify({avatar:'preset:king:#zzzzzz'})}).then(r=>r.status));console.log('bad colour status',bad);}
await p.click('button:has-text("Reset")');await p.waitForTimeout(800);console.log('reset',await bg(),e);await b.close()})()
