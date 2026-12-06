const { chromium } = require('@playwright/test');
const assert = require('assert');
(async () => {
  const browser = await chromium.launch({headless:true,channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page = await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://localhost:3108/ban-do.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(() => window.App && window.API);
  const output = await page.evaluate(async () => {
    const ps = await App.loadParams(), out=[];
    for (const ma of ['pm25','pm10']) {
      const p=ps.find(x=>x.ma===ma), scale=App.paramScale(p), ref=App.pmReferenceScale(ma), cfg=App.PM_SCALES[ma];
      if(scale.color(null)!==null || scale.color(Infinity)!==null || scale.color(cfg.min).toLowerCase()!==cfg.colors[0].toLowerCase() || scale.color(cfg.max).toLowerCase()!==cfg.colors[2].toLowerCase()) throw Error('Sai biên hoặc thiếu dữ liệu '+ma);
      if (cfg.p33 >= cfg.p67 || scale.color(cfg.p33)!==cfg.colors[0] || scale.color(cfg.p33+1e-8)!==cfg.colors[1] || scale.color(cfg.p67)!==cfg.colors[1] || scale.color(cfg.p67+1e-8)!==cfg.colors[2] || scale.color(cfg.min-100)!==cfg.colors[0] || scale.color(cfg.max+100)!==cfg.colors[2]) throw Error('Sai phân vị '+ma);
      if(ref.color(ref.threshold)!=='#66A876'||ref.color(ref.threshold+0.001)!=='#CF6852')throw Error('Sai mốc năm '+ma);
      for(let year=2020;year<=2025;year++) for(let month=0;month<=12;month++) {
        for(const mode of ['khu-vuc','luoi']) {
          const fc=await API.get('/ban-do/'+mode,{thong_so:ma,nam:year,thang:month||undefined});
          if(!Array.isArray(fc.features))throw Error('Thiếu GeoJSON');
          for(const f of fc.features){const v=f.properties.gia_tri;if(v!=null && !scale.color(v))throw Error('Thiếu màu cho giá trị');}
        }
        out.push([ma,year,month,scale.color(25)]);
      }
    }
    return out;
  });
  assert.equal(output.length,156);
  console.log('PASS',output.length,'kỳ; 312 lượt lấy dữ liệu quận và lưới; biên và mốc tham chiếu');
  let checked=0;
  for(const ma of ['pm25','pm10']) {
    await page.locator(`input[name="param"][value="${ma}"]`).evaluate(e=>{e.checked=true;e.dispatchEvent(new Event('change',{bubbles:true}));});
    for(let year=2020;year<=2025;year++) {
      await page.selectOption('#sel-year',String(year));
      for(let month=0;month<=12;month++) {
        await page.selectOption('#sel-month',month ? String(month) : '');
        await page.waitForFunction(()=>!document.querySelector('#map').hasAttribute('aria-busy'));
        const legend=await page.locator('#legend').innerText();
        assert(legend.includes(String(year)));
        if(month) assert(legend.includes('Thấp')&&legend.includes('Trung bình')&&legend.includes('Cao')&&!legend.includes('Vượt mốc'));
        else assert(legend.includes('Không vượt mốc')&&legend.includes('Vượt mốc'));
        checked++;
      }
    }
  }
  assert.equal(checked,156);console.log('PASS 156 tổ hợp điều khiển và chú giải trên bản đồ 2D');
  await page.locator('input[name="param"][value="pm25"]').evaluate(e=>{e.checked=true;e.dispatchEvent(new Event('change',{bubbles:true}));});
  await page.selectOption('#sel-year','2025');await page.selectOption('#sel-month','');
  await page.waitForFunction(()=>!document.querySelector('#map').hasAttribute('aria-busy'));
  await page.waitForSelector('#print-map:not([disabled])');
  await page.screenshot({path:require('path').join(require('os').tmpdir(),'airhcm-tests','screenshots') + '/pm-map-2d.png'});
  await page.selectOption('#sel-month','5');
  await page.waitForFunction(()=>document.querySelector('#legend').textContent.includes('Tháng 5/2025'));
  assert(!((await page.locator('#legend').innerText()).includes('Vượt mốc')));
  for (const label of ['Thấp','Trung bình','Cao']) assert((await page.locator('#legend').innerText()).includes(label));
  assert(!(await page.locator('#legend').innerText()).includes('không phải AQI'));
  const numbers=await page.evaluate(()=>[App.legendNumber(19.9234),App.legendNumber(25.678),App.legendNumber(25),App.legendNumber(0.0042)]);
  assert.deepEqual(numbers,['19,9','25,7','25','0,0042']);
  await page.screenshot({path:require('path').join(require('os').tmpdir(),'airhcm-tests','screenshots') + '/pm-map-month.png'});
  await page.locator('button[data-mode="khu-vuc"]').click();
  await page.locator('#air3d-toggle').click();
  await page.waitForFunction(()=>document.querySelector('#air3d-toggle').getAttribute('aria-pressed')==='true');
  await page.locator('#map-3d canvas').waitFor();
  await page.locator('button[data-mode="khu-vuc"]').click();
  await page.waitForFunction(()=>Number(document.querySelector('#map-3d').dataset.featureCount)===24);
  await page.waitForTimeout(1500);
  await page.screenshot({path:require('path').join(require('os').tmpdir(),'airhcm-tests','screenshots') + '/pm-map-3d.png'});
  await page.locator('button[data-mode="luoi"]').click();
  await page.waitForFunction(()=>Number(document.querySelector('#map-3d').dataset.featureCount)>24);
  await page.screenshot({path:require('path').join(require('os').tmpdir(),'airhcm-tests','screenshots') + '/pm-grid-3d.png'});
  await page.locator('#mode-2d').click();
  console.log('PASS kiểm tra tháng, 3D quận/huyện và lưới, quay về 2D');
  for(const [url,name] of [['index.html','home'],['tra-cuu.html','lookup'],['thong-ke.html','stats'],['so-sanh.html','compare'],['phuong-phap.html','methods']]) {
    await page.goto('http://localhost:3108/'+url,{waitUntil:'domcontentloaded'});await page.waitForTimeout(1800);await page.screenshot({path:`${require('path').join(require('os').tmpdir(),'airhcm-tests','screenshots')}/pm-${name}.png`});
  }
  assert.deepEqual(errors,[]);
  console.log('PASS trang chủ, tra cứu, thống kê, so sánh, phương pháp; không có lỗi JavaScript');
  await browser.close();
})().catch(e=>{console.error(e);process.exitCode=1});
