const { test, expect } = require('@playwright/test');

const BASE = process.env.BASE_URL || 'http://localhost:3000/';

test('Địa chỉ gốc giữ nguyên khi chuyển trang, tải lại và quay lại', async ({ page }) => {
  const root = new URL(BASE).origin + '/';
  await page.goto(root, { waitUntil: 'domcontentloaded' });
  const app = page.frameLocator('#app-frame');
  await expect(app.locator('.nav a')).toHaveCount(8);
  await app.locator('.nav a[href="ban-do.html"]').click();
  await expect(app.locator('#map')).toBeVisible();
  expect(page.url()).toBe(root);
  await app.locator('.nav a[href="quan-tri.html"]').click();
  await expect(app.locator('#login-form')).toBeVisible();
  expect(page.url()).toBe(root);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(app.locator('#login-form')).toBeVisible();
  expect(page.url()).toBe(root);
  await app.locator('.nav a[href="phuong-phap.html"]').click();
  await expect(app.locator('.nav a.is-active')).toHaveAttribute('href', 'phuong-phap.html');
  expect(page.url()).toBe(root);
  await page.evaluate(() => history.back());
  await expect(app.locator('#login-form')).toBeVisible();
  expect(page.url()).toBe(root);
});

test('In bản đồ chờ đúng lớp dữ liệu và khôi phục giao diện sau khi in', async ({ page }) => {
  // Tiles are deterministic; this test checks layout and selection, not the tile service.
  await page.route(/(tile\.openstreetmap\.org|arcgisonline\.com).*\/(\d+)(\.png)?(\?.*)?$/, route => route.fulfill({
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64')
  }));
  await page.addInitScript(() => {
    window.printedMaps = [];
    window.print = () => {
      // Real browsers fire beforeprint again after the button has prepared the map.
      window.dispatchEvent(new Event('beforeprint'));
      const rect = document.getElementById('map').getBoundingClientRect();
      const legend = document.getElementById('legend').getBoundingClientRect();
      const ruler = document.querySelector('.leaflet-control-scale').getBoundingClientRect();
      const canvas = document.querySelector('#map canvas');
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let minX = canvas.width, minY = canvas.height, maxX = -1, maxY = -1;
      for (let y = 0; y < canvas.height; y += 3) {
        for (let x = 0; x < canvas.width; x += 3) {
          if (pixels[(y * canvas.width + x) * 4 + 3] > 0) {
            minX = Math.min(minX, x); minY = Math.min(minY, y);
            maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
          }
        }
      }
      const canvasRect = canvas.getBoundingClientRect();
      const drawing = {
        x: canvasRect.x + (minX + maxX) / 2 * canvasRect.width / canvas.width - rect.x,
        y: canvasRect.y + (minY + maxY) / 2 * canvasRect.height / canvas.height - rect.y,
        width: (maxX - minX) * canvasRect.width / canvas.width,
        height: (maxY - minY) * canvasRect.height / canvas.height
      };
      window.printedMaps.push({
        subtitle: document.getElementById('print-map-subtitle').textContent,
        prepared: document.body.classList.contains('print-layout'),
        width: rect.width, height: rect.height,
        drawing, legendOutsideMap: legend.top >= rect.bottom,
        legendClearsRuler: legend.top >= ruler.bottom,
        sidebarHidden: getComputedStyle(document.getElementById('map-filters')).display === 'none'
      });
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  await page.goto(BASE + 'ban-do.html');
  await expect(page.locator('#print-map')).toBeEnabled();
  const originalTitle = await page.title();
  const originalSize = await page.locator('#map').boundingBox();
  // Reproduce printing from a zoomed-out map: the print must still frame TP.HCM.
  await page.locator('.leaflet-control-zoom-out').click();
  await page.locator('.leaflet-control-zoom-out').click();
  await page.route('**/api/ban-do/khu-vuc?**', async route => {
    await new Promise(resolve => setTimeout(resolve, 200));
    await route.continue();
  });
  await page.selectOption('#sel-year', '2024');
  await page.selectOption('#sel-month', '5');
  await page.click('#print-map');
  await expect.poll(() => page.evaluate(() => window.printedMaps.length)).toBe(1);
  const printed = await page.evaluate(() => window.printedMaps[0]);
  expect(printed.subtitle).toContain('Tháng 5/2024');
  expect(printed.prepared).toBe(true);
  expect(printed.sidebarHidden).toBe(true);
  expect(printed.width).toBeCloseTo(190 * 96 / 25.4, 0);
  expect(printed.height).toBeGreaterThan(700);
  expect(printed.legendOutsideMap).toBe(true);
  expect(printed.legendClearsRuler).toBe(true);
  expect(Math.abs(printed.drawing.x - printed.width / 2)).toBeLessThan(30);
  expect(Math.abs(printed.drawing.y - printed.height / 2)).toBeLessThan(30);
  expect(Math.max(printed.drawing.width / printed.width, printed.drawing.height / printed.height)).toBeGreaterThan(0.75);
  await expect(page.locator('body')).not.toHaveClass(/print-layout/);
  await expect(page).toHaveTitle(originalTitle);
  await expect(page.locator('#print-map')).toBeEnabled();
  const restoredSize = await page.locator('#map').boundingBox();
  expect(restoredSize.width).toBe(originalSize.width);
  expect(restoredSize.height).toBe(originalSize.height);
});

test('In bản đồ không mở hộp thoại khi lớp trống hoặc tải lỗi', async ({ page }) => {
  await page.addInitScript(() => { window.printCalls = 0; window.print = () => { window.printCalls++; }; });
  await page.goto(BASE + 'ban-do.html');
  await expect(page.locator('#print-map')).toBeEnabled();
  await page.route('**/api/ban-do/khu-vuc?**', route => route.fulfill({ json: { type: 'FeatureCollection', features: [] } }));
  await page.click('#print-map');
  await expect(page.locator('#print-map')).toBeEnabled();
  expect(await page.evaluate(() => window.printCalls)).toBe(0);
  await page.unroute('**/api/ban-do/khu-vuc?**');
  await page.route('**/api/ban-do/khu-vuc?**', route => route.fulfill({ status: 503, json: { loi: 'Không tải được dữ liệu' } }));
  await page.click('#print-map');
  await expect(page.locator('#print-map')).toBeEnabled();
  expect(await page.evaluate(() => window.printCalls)).toBe(0);
  await expect(page.locator('body')).not.toHaveClass(/print-layout/);
});

function theoDoiLoi(page) {
  const loi = [];
  page.on('pageerror', (e) => loi.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') loi.push(m.text()); });
  return loi;
}

test('Tổng quan hiển thị 6 chỉ số, bản đồ và biểu đồ', async ({ page }) => {
  const loi = theoDoiLoi(page);
  await page.goto(BASE + 'index.html');
  await expect(page.locator('#slide-title')).not.toBeEmpty();
  await expect(page.locator('.ind')).toHaveCount(6);
  await expect(page.locator('#home-map path.leaflet-interactive').first()).toBeVisible();
  await page.selectOption('#sel-year', '2022');
  await expect(page.locator('.ind__delta').first()).toContainText('2021');
  expect(loi).toEqual([]);
});

test('Bản đồ: đổi thông số, chế độ lưới, bấm quận mở chi tiết và tra cứu', async ({ page }) => {
  const loi = theoDoiLoi(page);
  await page.goto(BASE + 'ban-do.html');
  await expect(page.locator('#legend')).toContainText('PM2.5');
  await page.locator('.param-opt', { hasText: 'PM10' }).click();
  await expect(page.locator('#param-note')).toContainText('giá trị ước tính');
  await page.locator('.param-opt', { hasText: 'NO' }).click();
  await expect(page.locator('#param-note')).toContainText('mật độ cột khí');
  await page.selectOption('#sel-month', '5');
  await expect(page.locator('#time-label')).toHaveText('05/2025');
  await page.locator('#seg-mode button[data-mode="luoi"]').click();
  await expect(page.locator('#sel-month')).toBeEnabled();
  await expect(page.locator('#time-label')).toHaveText('05/2025');
  await expect(page.locator('#legend')).toContainText('Tháng 5/2025');
  await page.locator('#seg-mode button[data-mode="khu-vuc"]').click();
  const bb = await page.locator('#map').boundingBox();
  await page.mouse.click(bb.x + bb.width * 0.47, bb.y + bb.height * 0.45);
  await expect(page.locator('#detail')).toBeVisible();
  await expect(page.locator('#d-point-body table.mini tbody tr')).toHaveCount(6);
  await expect(page.locator('#btn-csv')).toHaveAttribute('href', /\/api\/xuat\?thong_so=no2/);
  expect(loi).toEqual([]);
});

test('Thống kê: biểu đồ và bảng xếp hạng 24 khu vực', async ({ page }) => {
  const loi = theoDoiLoi(page);
  await page.goto(BASE + 'thong-ke.html');
  await expect(page.locator('#rank-table tbody tr')).toHaveCount(24);
  await page.selectOption('#f-quan', { index: 3 });
  await expect(page.locator('#page-title')).not.toContainText('Toàn thành phố');
  await expect(page.locator('#summary dt').first()).toHaveText('Trung bình 2020–2025');
  expect(loi).toEqual([]);
});

test('So sánh: ba bản đồ và bảng chênh lệch sắp xếp được', async ({ page }) => {
  const loi = theoDoiLoi(page);
  await page.goto(BASE + 'so-sanh.html');
  await expect(page.locator('#diff-table tbody tr')).toHaveCount(24);
  await expect(page.locator('#map3 path.leaflet-interactive').first()).toBeVisible();
  await page.locator('#diff-table th[data-k="ten"]').click();
  await expect(page.locator('#diff-table th[data-k="ten"]')).toHaveAttribute('aria-sort', 'ascending');
  expect(loi).toEqual([]);
});

test('Phương pháp: quy trình 8 bước và bảng nguồn dữ liệu', async ({ page }) => {
  const loi = theoDoiLoi(page);
  await page.goto(BASE + 'phuong-phap.html');
  await expect(page.locator('.steps li')).toHaveCount(8);
  await expect(page.locator('#src-table tbody tr').first()).toContainText('Sentinel-5P');
  await expect(page.locator('#param-table tbody tr')).toHaveCount(6);
  expect(loi).toEqual([]);
});

test('Quản trị: từ chối đăng nhập sai', async ({ page }) => {
  const loi = theoDoiLoi(page);
  await page.goto(BASE + 'quan-tri.html');
  await page.fill('#u', 'admin');
  await page.fill('#p', 'sai-mat-khau');
  await page.click('#login-btn');
  await expect(page.locator('#login-err')).not.toBeEmpty();
  expect(loi.filter((m) => !/401/.test(m))).toEqual([]);
});

test('Quản trị: mở form lớp, hộp xác nhận xóa, đăng xuất', async ({ page }) => {
  test.skip(!process.env.AIRHCM_TEST_TOKEN, 'Cần token thử LOCAL được cấp riêng; không dùng tài khoản mặc định.');
  const loi = theoDoiLoi(page);
  await page.goto(BASE + 'quan-tri.html');
  await page.evaluate(token => localStorage.setItem('khk_token', token), process.env.AIRHCM_TEST_TOKEN);
  await page.reload();
  await expect(page.locator('#view-admin')).toBeVisible();
  await expect(page.locator('#sysinfo')).toContainText('Bản ghi thống kê');
  await page.click('#add-layer');
  await expect(page.locator('#drawer')).toHaveClass(/is-open/);
  await page.click('#drawer-cancel');
  await page.locator('[data-del]').first().click();
  await expect(page.locator('.dialog')).toBeVisible();
  await page.locator('.dialog [data-a="no"]').click();
  await expect(page.locator('.dialog')).toHaveCount(0);
  await page.click('#logout');
  await expect(page.locator('#view-login')).toBeVisible();
  expect(loi.filter((m) => !/401/.test(m))).toEqual([]);
});
