const { test, expect } = require('@playwright/test');
const path = require('path');

const BASE = process.env.BASE_URL || 'http://localhost:3000/';
const THU_MUC = path.join(require('os').tmpdir(), 'airhcm-tests', 'screenshots');

const TRANG = [
  ['01-tong-quan', 'index.html'],
  ['02-ban-do', 'ban-do.html'],
  ['02-ban-do-3d', 'air-workspace.html'],
  ['02-tra-cuu', 'tra-cuu.html'],
  ['03-thong-ke', 'thong-ke.html'],
  ['04-so-sanh', 'so-sanh.html'],
  ['04-du-bao', 'du-bao.html'],
  ['05-phuong-phap', 'phuong-phap.html'],
  ['06-quan-tri', 'quan-tri.html'],
];

const KHO = [
  ['desktop', { width: 1440, height: 900 }],
  ['mobile', { width: 390, height: 844 }],
];

async function cho(page) {
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1200);
}

for (const [ten, viewport] of KHO) {
  test.describe(ten, () => {
    test.use({ viewport });

    for (const [so, url] of TRANG) {
      test(`chụp ${so}`, async ({ page }) => {
        await page.goto(BASE + url);
        await cho(page);
        await page.screenshot({ path: path.join(THU_MUC, `${so}-${ten}.png`), fullPage: true });
      });
    }

    test('chụp bản đồ khi bấm quận', async ({ page }) => {
      await page.goto(BASE + 'ban-do.html');
      await cho(page);
      const bb = await page.locator('#map').boundingBox();
      await page.mouse.click(bb.x + bb.width * 0.47, bb.y + bb.height * 0.45);
      await expect(page.locator('#detail')).toBeVisible();
      await cho(page);
      await page.screenshot({ path: path.join(THU_MUC, `02-ban-do-tuongtac-${ten}.png`), fullPage: true });
    });

    test('chụp bản đồ lưới', async ({ page }) => {
      await page.goto(BASE + 'ban-do.html');
      await cho(page);
      if (await page.locator('#toggle-filters').getAttribute('aria-expanded') === 'false') await page.locator('#toggle-filters').click();
      await page.locator('#seg-mode button[data-mode="luoi"]').click();
      await cho(page);
      await page.screenshot({ path: path.join(THU_MUC, `02-ban-do-luoi-${ten}.png`), fullPage: true });
    });

    test('chụp bản đồ lưới theo tháng', async ({ page }) => {
      await page.goto(BASE + 'ban-do.html');
      await cho(page);
      if (await page.locator('#toggle-filters').getAttribute('aria-expanded') === 'false') await page.locator('#toggle-filters').click();
      await page.locator('#seg-mode button[data-mode="luoi"]').click();
      await page.selectOption('#sel-year', '2024');
      await page.selectOption('#sel-month', '3');
      await cho(page);
      await page.screenshot({ path: path.join(THU_MUC, `02-ban-do-luoi-thang-${ten}.png`), fullPage: true });
    });

    test('chụp quản trị sau đăng nhập', async ({ page }) => {
      test.skip(!process.env.AIRHCM_TEST_TOKEN, 'Cần token kiểm thử LOCAL được cấp riêng.');
      await page.goto(BASE + 'quan-tri.html');
      await page.evaluate(token => localStorage.setItem('khk_token', token), process.env.AIRHCM_TEST_TOKEN);
      await page.reload();
      await expect(page.locator('#view-admin')).toBeVisible();
      await cho(page);
      await page.screenshot({ path: path.join(THU_MUC, `06-quan-tri-tuongtac-${ten}.png`), fullPage: true });
    });
  });
}
