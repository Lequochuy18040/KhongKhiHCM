const { chromium } = require('playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 for(const [name,geo] of [['inside',{latitude:10.78,longitude:106.70}],['outside',{latitude:21.03,longitude:105.85}]]){
  const ctx=await b.newContext({viewport:{width:390,height:844},geolocation:geo,permissions:['geolocation']});
  const p=await ctx.newPage();await p.goto('http://localhost:3000/ban-do.html');await p.waitForSelector('#tool-locate');await p.click('#tool-locate');
  await p.waitForFunction(()=>!document.querySelector('#detail').classList.contains('hidden') && !document.querySelector('#d-point-body .loading-line'),null,{timeout:30000});
  console.log(name,'rows',await p.locator('#d-point-body tbody tr').count(),'text', (await p.locator('#d-point-body').innerText()).slice(0,130));
  if(name==='inside') {await p.selectOption('#sel-year','2024');await p.selectOption('#sel-month','4');await p.waitForFunction(()=>document.querySelector('#d-point-h').textContent.includes('4/2024') && document.querySelectorAll('#d-point-body tbody tr').length===6,null,{timeout:30000});console.log('period update PASS');}
  await ctx.close();
 }
 const ctx=await b.newContext({viewport:{width:1366,height:768},permissions:[]});const p=await ctx.newPage();await p.goto('http://localhost:3000/ban-do.html');await p.click('#tool-locate');await p.waitForSelector('.toast--error',{timeout:10000});console.log('denied',await p.locator('.toast--error').last().innerText());await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
