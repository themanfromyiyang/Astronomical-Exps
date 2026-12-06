const assert = require('node:assert/strict');
const path = require('node:path');
const { fileURLToPath, pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../..');

async function main() {
  const browser = await chromium.launch(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {});
  try {
    const context = await browser.newContext({ offline: true, viewport: { width: 1280, height: 720 } });
    const blocked = [];
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === 'file:') {
        const relative = path.relative(root, fileURLToPath(url));
        if (/^(site|library)[\\/]/.test(relative) || relative === 'index.html') return route.continue();
      }
      if (url.protocol === 'data:') return route.continue();
      blocked.push(url.href);
      return route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
    await page.locator('.ramp').last().waitFor();
    assert.equal(await page.locator('.ramp span').count(), 12);
    await page.getByRole('navigation', { name: '规范栏目' }).getByRole('link', { name: '全局字体' }).click();
    await page.getByRole('button', { name: '字阶与行高' }).click();
    await page.locator('.type-sample').last().waitFor();
    const weights = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter(({ status }) => status === 'loaded').map(({ weight }) => weight).sort();
    });
    assert.deepEqual(weights, ['300', '400', '500', '600']);
    await page.getByRole('link', { name: '图标总览' }).click();
    await page.getByRole('button', { name: '浏览图标样本' }).click();
    await page.getByLabel('按格式筛选').selectOption('现有位图');
    const glyph = page.locator('.duotone use').first();
    assert((await glyph.evaluate((element) => element.getBBox().width)) > 0);
    const thumbnail = page.locator('.icon img').first();
    await thumbnail.scrollIntoViewIfNeeded();
    await thumbnail.evaluate((img) => img.decode());
    await page.getByRole('link', { name: '2D 控件' }).click();
    const layout = page.frameLocator('.layout-preview');
    await layout.getByRole('button', { name: '参数面板' }).click();
    await layout.getByRole('button', { name: '关闭面板' }).click();
    await layout.getByRole('button', { name: '开始观测' }).click();
    assert.match(await layout.getByRole('status').textContent(), /观测已开始/);
    await page.getByRole('link', { name: /打开 2D 控件样张/ }).click();
    await page.getByRole('button', { name: '弹窗与记录' }).click();
    await page.locator('[data-method="svg"]').getByRole('button', { name: '调整参数', exact: true }).click();
    await page.getByRole('dialog', { name: '调整单摆参数' }).waitFor();
    assert.deepEqual(blocked, []);
    assert.deepEqual(errors, []);
    console.log('PASS: design-system/index.html opens via file:// with live fonts, icons and controls; no server or dist access');
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
