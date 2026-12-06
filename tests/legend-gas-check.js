const {chromium}=require('@playwright/test');
const assert=require('assert');
(async()=>{
 const b=await chromium.launch({headless:true,channel:'chrome'});
 const p=await b.newPage({viewport:{width:1440,height:900}});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://localhost:3108/ban-do.html');await p.waitForSelector('#print-map:not([disabled])');
 let count=0;
 for(const ma of ['no2','co','so2','o3']){
   await p.locator(`input[name="param"][value="${ma}"]`).evaluate(e=>{e.checked=true;e.dispatchEvent(new Event('change',{bubbles:true}));});
   for(let year=2020;year<=2025;year++){
     await p.selectOption('#sel-year',String(year));
     for(let month=0;month<=12;month++){
       await p.selectOption('#sel-month',month?String(month):'');
       await p.waitForFunction(()=>!document.querySelector('#map').hasAttribute('aria-busy'));
       const legend=await p.locator('#legend').innerText();
       assert(legend.includes(String(year))&&!/AQI|thiếu dữ liệu|đánh giá sức khỏe/i.test(legend),`${ma} ${year}/${month}: ${legend}`);
       count++;
     }
   }
   await p.screenshot({path:`${require('path').join(require('os').tmpdir(),'airhcm-tests','screenshots')}/legend-${ma}.png`});
 }
 assert.deepEqual(errors,[]);console.log(`PASS ${count} tổ hợp chú giải bốn thông số khí`);await b.close();
})().catch(e=>{console.error(e);process.exitCode=1});
