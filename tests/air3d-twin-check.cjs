const { chromium } = require('playwright');
const assert = require('assert');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--use-gl=angle','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://localhost:3108/ban-do.html');await page.locator('#print-map').waitFor({state:'visible'});await page.click('#air3d-toggle');await page.waitForFunction(()=>document.querySelector('#map-3d').dataset.featureCount==='122');
  await page.locator('#air3d-twin-controls summary').click();await page.click('#air3d-twin-toggle');await page.waitForFunction(()=>document.querySelector('#air3d-twin-map').dataset.featureCount==='122',{timeout:30000});
  assert(await page.locator('#air3d-twin-map canvas').count());
  await page.selectOption('#air3d-twin-year','2024');await page.waitForFunction(()=>document.querySelector('#air3d-twin-status').textContent.includes('2024'));
  await page.screenshot({path:'screenshots/air3d-temporal-twin.png'});
  await page.click('#air3d-twin-swap');assert(await page.locator('body').evaluate(e=>e.classList.contains('air3d-twin-swapped')));
  await page.selectOption('#air3d-twin-month','1');assert((await page.locator('#air3d-twin-status').innerText()).includes('cùng loại'));
  await page.selectOption('#air3d-twin-month','');await page.click('#air3d-twin-toggle');assert.equal(await page.locator('#air3d-twin-map canvas').count(),0);
  await page.click('#mode-2d');assert.equal(await page.locator('#map-3d canvas').count(),0);assert.deepEqual(errors,[]);console.log('Temporal Twin: data, period, swap, mismatch and cleanup checked');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
