const { chromium } = require('playwright');
const pages = ['index.html','ban-do.html','air-workspace.html','tra-cuu.html','thong-ke.html','so-sanh.html','du-bao.html','phuong-phap.html','quan-tri.html'];
const modes = [
  ['normal', null, false],
  ['fast4g', {offline:false,latency:40,downloadThroughput:4*1024*1024/8,uploadThroughput:3*1024*1024/8}, false],
  ['slow3g', {offline:false,latency:400,downloadThroughput:400*1024/8,uploadThroughput:400*1024/8}, false],
  ['no-cache', null, true]
];
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader']});
  for(const size of [{width:1366,height:768},{width:390,height:844}]) for(const [mode,network,noCache] of modes){
    const ctx=await browser.newContext({viewport:size});const p=await ctx.newPage();const cdp=await ctx.newCDPSession(p);
    await cdp.send('Network.enable');if(network)await cdp.send('Network.emulateNetworkConditions',network);if(noCache)await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
    const bad=[], errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(/\.(css|js)(\?|$)/.test(r.url()) && r.status()>=400)bad.push(r.status()+' '+r.url());});
    for(const url of pages){
      await p.goto('http://localhost:3000/'+url,{waitUntil:'domcontentloaded',timeout:120000});
      const result=await p.evaluate(()=>({bodyCss:document.querySelectorAll('body link[rel=stylesheet]').length, logo:[...document.querySelectorAll('img[src*="logo-hcmunre"]')].map(x=>({width:x.getBoundingClientRect().width,attr:x.hasAttribute('width')})), missing:[...document.querySelectorAll('head link[rel=stylesheet]')].filter(x=>!x.sheet).map(x=>x.href)}));
      if(result.bodyCss || result.logo.some(x=>!x.attr || x.width>100) || result.missing.length) console.log('ISSUE',mode,size.width,url,JSON.stringify(result));
      else console.log('PASS',mode,size.width,url);
    }
    console.log('ERRORS',mode,size.width,JSON.stringify(errors),JSON.stringify(bad));await ctx.close();
  }
  const ctx=await browser.newContext();const p=await ctx.newPage();await p.goto('http://localhost:3000/');await p.waitForSelector('#app-frame');const f=p.frameLocator('#app-frame');await f.locator('a[href="tra-cuu.html"]').first().click();await p.waitForFunction(()=>document.querySelector('#app-frame').contentWindow.location.pathname==='/tra-cuu.html');console.log('PASS iframe navigation');await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});

