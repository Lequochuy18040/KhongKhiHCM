const { chromium } = require('playwright');
const assert = require('assert');
(async () => {
  const browser = await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--use-gl=angle','--use-angle=swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:1600,height:900}}), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://localhost:3108/ban-do.html');
    await page.locator('#print-map').waitFor({state:'visible'});
    await page.click('#air3d-toggle');
    await page.waitForFunction(()=>document.querySelector('#map-3d').dataset.featureCount==='122');
    await page.locator('#air3d-lens-controls summary').click();
    await page.click('#air3d-lens-toggle');
    await page.waitForFunction(()=>document.querySelector('#air3d-lens-result').dataset.total);
    const result=page.locator('#air3d-lens-result');
    const small=Number(await result.getAttribute('data-total'));
    await page.locator('#air3d-lens-radius').fill('30');
    await page.waitForFunction(n=>Number(document.querySelector('#air3d-lens-result').dataset.total)>=n,small);
    const large=Number(await result.getAttribute('data-total'));
    assert(large>small,`radius should select more objects: ${small} -> ${large}`);
    assert(Number(await result.getAttribute('data-valid'))<=large);
    await page.screenshot({path:'screenshots/air3d-spatial-lens.png'});
    const marker=page.locator('#map-3d .maplibregl-marker');
    const p=await marker.boundingBox(); assert(p,'lens marker');
    await page.mouse.move(p.x+p.width/2,p.y+p.height/2);await page.mouse.down();await page.mouse.move(p.x+p.width/2+100,p.y+p.height/2,{steps:8});await page.mouse.up();
    await page.check('#air3d-lens-lock');assert(await page.isChecked('#air3d-lens-lock'));
    await page.click('#air3d-lens-toggle');assert.equal(await marker.count(),0);
    const cube=page.locator('#air3d-cube');const before=await cube.evaluate(e=>e.style.transform);
    await page.locator('[data-camera="north"]').dispatchEvent('click');await page.waitForTimeout(800);
    const after=await cube.evaluate(e=>e.style.transform);assert.notEqual(after,before,'camera cube follows camera');
    await page.screenshot({path:'screenshots/air3d-navigation-cube.png'});
    await page.click('#mode-2d');assert.equal(await page.locator('#map-3d canvas').count(),0);
    assert.deepEqual(errors,[]);console.log(JSON.stringify({small,large,errors}));
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
