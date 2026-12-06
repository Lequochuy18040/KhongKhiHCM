const { chromium } = require('@playwright/test');
const assert = require('assert');
(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto('http://localhost:3108/ban-do.html');
  await page.locator('.airbot-launch').click();
  const questions = [
    ['pm2.5','thong_tin'], ['pm25 la gi','thong_tin'], ['pm10','thong_tin'], ['no2','thong_tin'], ['co','thong_tin'], ['so2','thong_tin'], ['o3','thong_tin'],
    ['PM2.5 Quận 12 năm 2025','tu_van'], ['Năm 2024 thì sao?','tu_van'], ['So sánh hai năm','so_sanh'], ['hello','ngoai_pham_vi'], ['Em ăn cơm chưa','ngoai_pham_vi']
  ];
  for (let i = 0; i < questions.length; i++) {
    const [question, expected] = questions[i];
    await page.locator('#airbot-question').fill(question);
    const response = page.waitForResponse(r => r.url().endsWith('/api/airbot') && r.request().method() === 'POST');
    await page.locator('.airbot form').evaluate(f => f.requestSubmit());
    const result = await (await response).json();
    assert.equal(result.loai, expected, question);
    await page.locator('.airbot-log').evaluate(e => e.scrollTop = e.scrollHeight);
    await page.screenshot({ path: `${require('path').join(require('os').tmpdir(),'airhcm-tests','screenshots')}/airbot-question-${String(i+1).padStart(2,'0')}.png` });
  }
  await page.locator('.airbot-close').click();
  await page.locator('.airbot-launch').click();
  assert((await page.locator('.airbot-user').count()) === 12);
  await page.locator('.airbot-clear').click();
  assert((await page.locator('.airbot-user').count()) === 0);
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:require('path').join(require('os').tmpdir(),'airhcm-tests','screenshots') + '/airbot-mobile.png'});
  console.log('PASS 12 browser questions, close/reopen, reset, mobile screenshot');
  await browser.close();
})().catch(e => {console.error(e);process.exitCode=1});
