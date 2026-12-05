const {test,expect}=require('@playwright/test');

test('Bộ lọc kỳ, tọa độ và công cụ đo dùng dữ liệu đúng',async({page})=>{
 await page.goto('/ban-do.html'); await expect(page.locator('#print-map')).toBeEnabled();
 await expect(page.locator('input[name^="bm-"]:checked')).toHaveValue('osm');
 await page.selectOption('#sel-month','5'); await expect(page.locator('#legend')).toContainText('Tháng 5/2025'); await expect(page.locator('#color-note')).toContainText('không phải AQI'); await expect(page.locator('#csv-hint')).toContainText('tất cả tháng');
 await page.selectOption('#sel-month',''); await expect(page.locator('#legend')).toContainText('Không vượt mốc');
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
