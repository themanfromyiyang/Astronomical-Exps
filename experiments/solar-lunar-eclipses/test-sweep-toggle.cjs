const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' });
    const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:9951';
    await page.goto(process.env.ECLIPSE_URL || origin + '/experiments/solar-lunar-eclipses/');
    const sweep = visible => page.locator(`#scene[data-sweep-visible="${visible}"]`).waitFor();
    await sweep(true);
    const reference = page.getByRole('button', { name: '日食扫掠参考' });
    const tip = page.getByRole('dialog', { name: '日食扫掠示意' });
    const initialBox = await reference.boundingBox();
    await reference.click();
    await tip.waitFor();
    const link = tip.getByRole('link', { name: /NADC/ });
    assert.equal(await link.getAttribute('href'), 'https://nadc.china-vo.org/eclipse/detail?date=2027%208%202&mode=3d');
    assert.equal(await link.getAttribute('target'), '_blank');
    await tip.getByRole('button', { name: '关闭扫掠参考' }).click();
    await tip.waitFor({ state: 'hidden' });
    assert.deepEqual(await reference.boundingBox(), initialBox);
    await reference.click();
    await tip.waitFor();
    await page.keyboard.press('Escape');
    await tip.waitFor({ state: 'hidden' });
    assert.equal(await page.locator('#sweepToggle, #sweepLegend').count(), 0);
    await page.locator('[data-event=annular]').click();
    await page.locator('#scene[data-reference-case="annular"][data-sweep-visible="true"]').waitFor();
    await page.locator('#whatIfToggle').click();
    await sweep(false);
    await page.getByRole('button', { name: '关闭说明' }).click();
    await page.getByRole('button', { name: '我知道了' }).press('Enter');
    await page.locator('#whatIfToggle').click();
    await sweep(true);
    await page.locator('[data-category=lunar]').click();
    await sweep(false);
    await page.locator('#solarCategory').click();
    await sweep(true);
    console.log('PASS default solar sweep, no controls, isolated from hypothetical and lunar views.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
