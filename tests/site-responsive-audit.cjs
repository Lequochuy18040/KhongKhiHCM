/* Cross-device read-only audit. Run against an already running AIRHCM server. */
const {chromium,firefox,webkit}=require('playwright');
const fs=require('fs'), path=require('path');
const pages=['/','/index.html','/ban-do.html','/air-workspace.html','/tra-cuu.html','/thong-ke.html','/so-sanh.html','/du-bao.html','/phuong-phap.html','/quan-tri.html'];
const allSizes=[[320,568],[360,800],[375,667],[390,844],[430,932],[844,390],[768,1024],[820,1180],[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440],[3840,2160]];
const sizes=process.env.AUDIT_WIDTHS ? allSizes.filter(([w])=>process.env.AUDIT_WIDTHS.split(',').includes(String(w))) : allSizes;
const names=(process.env.AUDIT_BROWSERS||'chromium').split(',');
const base=process.env.AUDIT_URL||'http://localhost:3000',phase=process.env.AUDIT_PHASE||'audit';
const output=process.env.AUDIT_OUTPUT||`${require('path').join(require('os').tmpdir(),'airhcm-tests','test-results')}/cross-device-${phase}.json`;
const engines={chromium,firefox,webkit}, results=[], blocked=[];
const safe=s=>s.replace(/[^a-z0-9-]/gi,'_');
async function checkPage(page,url,width,height,browser){
 const errors=[],failed=[];
 const error=e=>errors.push(e.message), request=r=>{if(/\.(css|js)(?:\?|$)/i.test(r.url()))failed.push({url:r.url(),failure:r.failure()?.errorText})};
 page.on('pageerror',error);page.on('requestfailed',request);
 const started=Date.now();let status,detail,errorMessage,stateChecks=[];
 try{
  const response=await page.goto(base+url,{waitUntil:'domcontentloaded',timeout:45000});status=response.status();
  if(url==='/'){await page.waitForFunction(()=>{const f=document.querySelector('#app-frame');return f?.contentDocument?.readyState==='complete' && f.contentDocument.querySelector('#site-header')},{timeout:30000});}
  await page.waitForTimeout(350);
  const frame=url==='/'?page.frameLocator('#app-frame').locator('body'):page.locator('body');
  detail=await frame.evaluate(body=>{const doc=body.ownerDocument,win=doc.defaultView;const vw=win.innerWidth,vh=win.innerHeight;const valid=e=>{const r=e.getBoundingClientRect(),s=win.getComputedStyle(e);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity)>0&&s.pointerEvents!=='none'&&(!e.closest('details:not([open])')||e.tagName==='SUMMARY')};const ignored='table,.table-wrap,.leaflet-pane,.leaflet-control-container,.maplibregl-map,canvas,svg,.scene-panel,.map-stage,.airbot-panel,[hidden]';
   const overflow=[...body.querySelectorAll('*')].filter(e=>{if(!valid(e)||e.closest(ignored))return false;const s=win.getComputedStyle(e),r=e.getBoundingClientRect();return !['fixed','absolute'].includes(s.position)&&(r.left < -2||r.right > vw+2)&&!e.closest('[style*="overflow"]')}).slice(0,10).map(e=>({tag:e.tagName,cls:String(e.className).slice(0,80),text:(e.textContent||'').trim().slice(0,50)}));
   const controls=[...body.querySelectorAll('button, a[href], input, select')].filter(valid).filter(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=vh&&r.left>=0&&r.right<=vw}).slice(0,80).map(e=>{const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,t=doc.elementFromPoint(x,y);return {name:e.getAttribute('aria-label')||e.id||e.textContent.trim().slice(0,35),covered:!!t&&t!==e&&!e.contains(t)&&!t.contains(e),width:Math.round(r.width),height:Math.round(r.height),cover:t?.className?.toString?.().slice(0,60)||''}});
   return {viewport:[vw,vh],scrollWidth:doc.documentElement.scrollWidth,overflow,covered:controls.filter(x=>x.covered).slice(0,12),logo:[...doc.querySelectorAll('img[src*="logo-hcmunre"]')].filter(valid).map(e=>({width:Math.round(e.getBoundingClientRect().width),hasSize:e.hasAttribute('width')&&e.hasAttribute('height')})),vitals:win.__auditVitals||{}};
  });
  if([320,390,768,1366,3840].includes(width)) {const dir=path.join(require('os').tmpdir(),'airhcm-tests','screenshots','cross-device',phase,browser);fs.mkdirSync(dir,{recursive:true});await page.screenshot({path:path.join(dir,`${width}x${height}-${safe(url==='/'?'root':url.slice(1))}.png`)});}
  if([320,768,1366].includes(width)&&url==='/ban-do.html'){
   await page.locator('#tool-buffer').waitFor({state:'attached',timeout:30000});const toggle=page.locator('.map-tools__toggle');if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click();await page.locator('#tool-buffer').click();await page.locator('.vd-close').waitFor();const r=await page.locator('.vd-close').boundingBox();stateChecks.push({name:'buffer-close',pass:!!r&&r.x>=0&&r.y>=0&&r.x+r.width<=width&&r.y+r.height<=height});await page.locator('.vd-close').click();await page.locator('#map-search').fill('10.78, 106.70');await page.locator('#map-search-btn').click();await page.locator('#d-point-h').waitFor({state:'visible',timeout:30000});const detailButton=page.locator('#detail-toggle');const clickable=await detailButton.evaluate(e=>{const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return t===e||e.contains(t)});stateChecks.push({name:'detail-toggle-uncovered',pass:clickable});await detailButton.click();await detailButton.click();await page.locator('#d-close').click();
  }
  if([320,768,1366].includes(width)&&url==='/air-workspace.html'){
   await page.waitForFunction(()=>document.querySelector('#scene canvas')||document.querySelector('.webgl-fallback'),null,{timeout:30000});if(await page.locator('.webgl-fallback').count()){stateChecks.push({name:'3d-webgl-unavailable',pass:false,blocked:true})}else if(width<=1024){await page.locator('[data-tab=controls]').click();stateChecks.push({name:'3d-controls-close',pass:await page.locator('.close-controls').isVisible()});await page.locator('.close-controls').click();await page.locator('[data-tab=scene]').click();await page.locator('.cameras strong').click();stateChecks.push({name:'3d-camera-menu',pass:await page.locator('[data-view=top]').isVisible()});await page.locator('[data-view=top]').click();await page.locator('[data-tab=map]').click();}
  }
  if([320,768,1366].includes(width)&&url!=='/'){
   const launch=page.locator('.airbot-launch');if(await launch.isVisible()){await launch.click();const panel=page.locator('.airbot-panel'),close=page.locator('.airbot-close');const p=await panel.boundingBox(),c=await close.boundingBox();stateChecks.push({name:'assistant-close',pass:!!p&&!!c&&c.y>=0&&c.y+c.height<=height&&c.x>=0&&c.x+c.width<=width});await close.click();}
  }
 }catch(e){errorMessage=e.message}
 page.off('pageerror',error);page.off('requestfailed',request);
 return {browser,width,height,url,status,elapsedMs:Date.now()-started,detail,stateChecks,errors,failed,error:errorMessage};
}
(async()=>{for(const name of names){let browser;try{const opt=name==='chromium'?{channel:'chrome',args:['--use-gl=angle','--use-angle=swiftshader']}:{ };browser=await engines[name].launch({headless:true,...opt})}catch(e){blocked.push({browser:name,reason:e.message.split('\n')[0]});console.log('BLOCKED',name,e.message.split('\n')[0]);continue}
 for(const [width,height] of sizes){const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:width<=430?2:1,hasTouch:width<=430});const page=await context.newPage();await page.addInitScript(()=>{window.__auditVitals={cls:0,lcp:null};try{new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)window.__auditVitals.cls+=e.value}).observe({type:'layout-shift',buffered:true});new PerformanceObserver(list=>{for(const e of list.getEntries())window.__auditVitals.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true})}catch{}});
  for(const url of pages){const r=await checkPage(page,url,width,height,name);results.push(r);if(r.error||r.status>=400||r.errors.length||r.detail?.scrollWidth>width+2||r.detail?.overflow.length)console.log('CHECK',name,width,height,url,JSON.stringify({error:r.error,status:r.status,errors:r.errors,scroll:r.detail?.scrollWidth,overflow:r.detail?.overflow}));}
  console.log('DONE',name,width,height);await context.close();
 }await browser.close();}
 fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify({phase,created:new Date().toISOString(),results,blocked},null,2));
 const failures=results.filter(r=>r.error||!r.status||r.status>=400||r.errors.length||r.failed.length||r.detail?.scrollWidth>r.width+2||r.detail?.overflow.length||r.stateChecks.some(s=>!s.pass));
 console.log('SUMMARY',JSON.stringify({runs:results.length,failures:failures.length,blocked:blocked.length,output}));
 if(failures.length||blocked.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
