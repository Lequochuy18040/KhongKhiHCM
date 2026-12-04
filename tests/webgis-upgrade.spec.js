const {test,expect}=require('@playwright/test');

test('Bộ lọc kỳ, tọa độ và công cụ đo dùng dữ liệu đúng',async({page})=>{
 await page.goto('/ban-do.html'); await expect(page.locator('#print-map')).toBeEnabled();
 await expect(page.locator('input[name^="bm-"]:checked')).toHaveValue('osm');
 await page.selectOption('#sel-month','5'); await expect(page.locator('#legend')).toContainText('Tháng 5/2025'); await expect(page.locator('#legend')).toContainText('không đánh giá sức khỏe'); await expect(page.locator('#csv-hint')).toContainText('tất cả tháng');
 await page.selectOption('#sel-month',''); await expect(page.locator('#legend')).toContainText('Mốc năm');
 await page.fill('#map-search','10.78, 106.70'); await page.click('#map-search-btn'); await expect(page.locator('#map-search-status')).toContainText('Đã tìm tọa độ'); await expect(page.locator('#detail')).toBeVisible();
 await page.click('#detail-toggle'); await expect(page.locator('#detail-toggle')).toHaveAttribute('aria-expanded','false'); await page.click('#detail-toggle'); await page.click('#d-close');
 await page.locator('#gis-advanced summary').click(); await page.click('#tool-distance'); await page.click('#toggle-filters'); const box=await page.locator('#map').boundingBox(); await page.mouse.click(box.x+box.width*.43,box.y+box.height*.3); await page.mouse.click(box.x+box.width*.6,box.y+box.height*.45); await expect(page.locator('#measure-message')).toContainText('km'); await page.click('#measure-finish'); await page.click('#toggle-filters'); await page.click('#tool-clear');
});

test('Khoanh vùng lưới cập nhật theo bộ lọc và cảnh báo nguồn dữ liệu',async({page})=>{
 await page.goto('/ban-do.html'); await expect(page.locator('#print-map')).toBeEnabled(); await page.locator('#gis-advanced summary').click(); await page.click('#tool-rectangle'); await page.click('#toggle-filters'); const box=await page.locator('#map').boundingBox(); await page.mouse.click(box.x+box.width*.42,box.y+box.height*.3); await page.mouse.click(box.x+box.width*.62,box.y+box.height*.65); await page.click('#analyze-grid'); await expect(page.locator('#analysis-result')).toContainText('ô có tâm trong vùng'); await expect(page.locator('#analysis-result')).toContainText('có thể là mẫu');
 await page.click('#toggle-filters'); await page.selectOption('#sel-year','2024'); await expect(page.locator('#analysis-result')).toContainText('Bộ lọc đã đổi');
});

test('Timeline chuyển kỳ và dừng ở cuối khi không lặp',async({page})=>{
 await page.goto('/ban-do.html'); await expect(page.locator('#print-map')).toBeEnabled();
 await page.locator('.timeline-settings summary').click();
 await page.click('#time-prev'); await expect(page.locator('#time-label')).toHaveText('2024');
 await page.click('#time-next'); await expect(page.locator('#time-label')).toHaveText('2025');
 await page.uncheck('#time-loop'); await page.click('#btn-play');
 await expect(page.locator('#btn-play')).toHaveAttribute('aria-label','Phát theo thời gian');
 await expect(page.locator('#time-label')).toHaveText('2025');
});

test('Kéo đỉnh đa giác cập nhật lại phân tích',async({page})=>{
 await page.goto('/ban-do.html'); await expect(page.locator('#print-map')).toBeEnabled();
 await page.locator('#gis-advanced summary').click(); await page.click('#tool-area'); await page.click('#toggle-filters');
 const box=await page.locator('#map').boundingBox();
 for(const [x,y] of [[.42,.3],[.62,.3],[.58,.6],[.4,.6]]) await page.mouse.click(box.x+box.width*x,box.y+box.height*y);
 await page.click('#measure-finish');
 const handle=page.locator('.leaflet-marker-icon[title="Kéo để chỉnh sửa đỉnh vùng chọn"]').first();
 await expect(handle).toBeVisible(); const p=await handle.boundingBox();
 await page.mouse.move(p.x+p.width/2,p.y+p.height/2); await page.mouse.down(); await page.mouse.move(p.x+p.width/2+22,p.y+p.height/2+12,{steps:8}); await page.mouse.up();
 await expect(page.locator('#measure-message')).toContainText('Kéo đỉnh');
 await expect(page.locator('#analysis-result')).toContainText('ô có tâm trong vùng');
});

test('AirMap 3D dùng dữ liệu thực, đổi lưới, hệ số và giải phóng bản đồ',async({page})=>{
 await page.goto('/ban-do.html'); await expect(page.locator('#print-map')).toBeEnabled();
 await page.click('#air3d-toggle'); await expect(page.locator('#air3d-toggle')).toHaveAttribute('aria-pressed','true');
 const map=page.locator('#map-3d'); await expect(map.locator('canvas.maplibregl-canvas')).toBeVisible();
 await expect(map).toHaveAttribute('data-feature-count','122');
 const height=Number(await map.getAttribute('data-sample-height')); const value=Number(await map.getAttribute('data-sample-value'));
 expect(height).toBeGreaterThan(0); expect(value).toBeGreaterThan(0);
 await page.selectOption('#air3d-height','2'); await expect.poll(async()=>Number(await map.getAttribute('data-sample-height'))).toBeCloseTo(height*2,4);
 await page.click('button[data-mode="khu-vuc"]'); await expect(map).toHaveAttribute('data-feature-count','24');
 await page.click('button[data-mode="luoi"]'); await expect(map).toHaveAttribute('data-feature-count','122');
 await expect(map).toHaveAttribute('data-missing-count','2'); await expect(page.locator('#air3d-note')).toContainText('không phải phép đo');
 await page.selectOption('#sel-year','2024'); await expect(page.locator('#legend')).toContainText('2024');
 await page.click('#air3d-rotate'); await expect(page.locator('#air3d-rotate')).toHaveAttribute('aria-pressed','true');
 await page.click('#air3d-rotate'); await page.click('#mode-2d'); await expect(map.locator('canvas')).toHaveCount(0);
 await expect(page.locator('#map')).toBeVisible();
});

test('AirMap quay về 2D khi WebGL không khả dụng',async({page})=>{
 await page.addInitScript(()=>{const old=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl'||type==='webgl2'?null:old.call(this,type,...args)};});
 await page.goto('/ban-do.html'); await expect(page.locator('#print-map')).toBeEnabled(); await page.click('#air3d-toggle');
 await expect(page.locator('#air3d-toggle')).toHaveAttribute('aria-pressed','false'); await expect(page.locator('#map')).toBeVisible();
});

test('Chuyển 2D/3D không đổi URL và khôi phục bộ lọc 2D',async({page})=>{
 await page.goto('/ban-do.html'); await expect(page.locator('#print-map')).toBeEnabled();
 await page.selectOption('#sel-year','2024'); await page.selectOption('#sel-month','3');
 const url=page.url(); await page.click('#air3d-toggle'); await expect(page.locator('#air3d-toggle')).toHaveAttribute('aria-pressed','true');
 await page.selectOption('#sel-year','2025'); await page.selectOption('#sel-month','');
 await page.click('#mode-2d'); await expect(page.locator('#sel-year')).toHaveValue('2024'); await expect(page.locator('#sel-month')).toHaveValue('3');
 await expect(page.locator('#legend')).toContainText('Tháng 3/2024'); expect(page.url()).toBe(url);
});

test('Vùng vẽ 2D được giữ qua 20 lần chuyển chế độ',async({page})=>{
 await page.goto('/ban-do.html'); await expect(page.locator('#print-map')).toBeEnabled();
 await page.locator('#gis-advanced summary').click(); await page.click('#tool-rectangle'); await page.click('#toggle-filters');
 const box=await page.locator('#map').boundingBox(); await page.mouse.click(box.x+box.width*.43,box.y+box.height*.32); await page.mouse.click(box.x+box.width*.60,box.y+box.height*.60);
 await expect(page.locator('#analyze-grid')).toBeVisible(); const markers=await page.locator('#map .leaflet-marker-icon').count(); expect(markers).toBe(4);
 const url=page.url(); for(let i=0;i<20;i++){await page.click('#air3d-toggle');await expect(page.locator('#air3d-toggle')).toHaveAttribute('aria-pressed','true');await page.click('#mode-2d');await expect(page.locator('#mode-2d')).toHaveAttribute('aria-pressed','true');}
 await expect(page.locator('#map .leaflet-marker-icon')).toHaveCount(markers); await expect(page.locator('#analyze-grid')).toBeVisible(); await expect(page.locator('#map-3d canvas')).toHaveCount(0); expect(page.url()).toBe(url);
});

test('Chọn ô 3D mở thông tin không gian và cập nhật theo kỳ',async({page})=>{
 await page.goto('/ban-do.html');await expect(page.locator('#print-map')).toBeEnabled();await page.click('#air3d-toggle');
 const canvas=page.locator('#map-3d canvas.maplibregl-canvas');await expect(canvas).toBeVisible();await expect(page.locator('#map-3d')).toHaveAttribute('data-feature-count','122');await page.waitForTimeout(1800);
 const box=await canvas.boundingBox();for(let y=.35;y<.8 && !(await page.locator('#spatial-inspector').isVisible());y+=.1){for(let x=.35;x<.8 && !(await page.locator('#spatial-inspector').isVisible());x+=.1){await page.mouse.click(box.x+box.width*x,box.y+box.height*y);await page.waitForTimeout(120);}}
 await expect(page.locator('#spatial-inspector')).toBeVisible();await expect(page.locator('#spatial-status')).toContainText('Dữ liệu lịch sử');
 const id=await page.locator('#spatial-title').innerText();await page.locator('[data-tab="history"]').click();await expect(page.locator('#spatial-chart')).toBeVisible();
 await page.locator('[data-tab="compare"]').click();await expect(page.locator('#spatial-content')).toContainText('2020');await page.selectOption('#sel-year','2024');await expect(page.locator('#spatial-title')).toHaveText(id);await expect(page.locator('#spatial-content')).toContainText('2024');
 await expect(page.locator('#air-cube')).toHaveCount(0);await page.click('#mode-2d');await expect(page.locator('#spatial-inspector')).toBeHidden();
});

test('Chế độ 3D phẳng và sa bàn chuyển thực tế không lỗi',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/ban-do.html');await expect(page.locator('#print-map')).toBeEnabled();await page.click('#air3d-toggle');await expect(page.locator('#map-3d')).toHaveAttribute('data-feature-count','122');
 await page.selectOption('#air3d-style','flat');await page.selectOption('#air3d-opacity','0.7');await page.selectOption('#air3d-style','model');await page.waitForTimeout(700);expect(errors).toEqual([]);await page.click('#mode-2d');
});
