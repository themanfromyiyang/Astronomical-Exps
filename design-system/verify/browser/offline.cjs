const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { build } = require('../../build/export.cjs');

async function run() {
  const artifacts = path.resolve(__dirname, '../../artifacts/offline');
  const isolated = await fs.mkdtemp(path.join(os.tmpdir(), 'astronomical-offline-'));
  const loneFile = path.join(isolated, 'single.html');
  const fileUrl = pathToFileURL(loneFile).href;
  const report = { result: 'failed', entry: 'file:// (single copied file)', checks: [], unexpectedRequests: [] };
  let browser;
  try {
    await fs.mkdir(artifacts, { recursive: true });
    const exported = build();
    await fs.copyFile(exported.file, loneFile);
    assert.deepEqual(await fs.readdir(isolated), ['single.html']);
    report.bytes = exported.bytes;
    browser = await chromium.launch(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {});
    const context = await browser.newContext({ offline: true, viewport: { width: 1280, height: 720 } });
    const errors = [];
    await context.route('**/*', (route) => {
      const url = route.request().url();
      if (url === fileUrl || /^(blob:|data:|about:)/.test(url)) return route.continue();
      report.unexpectedRequests.push(url);
      return route.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(fileUrl);
    const view = page.frameLocator('#offline-view');
    await view.locator('.ramp').last().waitFor();
    assert.equal(await view.locator('.ramp span').count(), 12);
    await view.getByRole('navigation', { name: '规范栏目' }).getByRole('link', { name: '全局字体' }).click();
    await view.getByRole('button', { name: '字阶与行高' }).click();
    await view.locator('.type-row').last().waitFor();
    assert.equal(await view.locator('.type-row').count(), 8);
    const fontWeights = await view.locator('html').evaluate(async (html) => {
      const { fonts } = html.ownerDocument;
      await fonts.ready;
      return [...fonts].filter((face) => face.status === 'loaded').map((face) => face.weight).sort();
    });
    assert.deepEqual(fontWeights, ['300', '400', '500', '600']);
    await view.getByLabel('控件主题').selectOption('analysis');
    assert.equal(await view.locator('#themes').getAttribute('data-brand-theme'), 'analysis');
    report.checks.push('Navigation, typography roles, local font files and theme selection');

    await view.getByRole('link', { name: '图标总览' }).click();
    await view.getByRole('button', { name: '浏览图标样本' }).click();
    await view.locator('.icon').first().waitFor();
    const allCount = await view.locator('#icon-count').textContent();
    assert.match(allCount, /已登记 \d+ 项/);
    assert((await view.locator('.duotone use').first().evaluate((icon) => icon.getBBox().width)) > 0);
    await view.getByLabel('按格式筛选').selectOption('现有位图');
    assert.notEqual(await view.locator('#icon-count').textContent(), allCount);
    const thumbnail = view.locator('.icon img').first();
    await thumbnail.scrollIntoViewIfNeeded();
    assert((await thumbnail.evaluate(async (img) => { await img.decode(); return img.naturalWidth; })) > 0);
    report.checks.push('Inline two-tone symbol, inventory filtering and a decoded local preview');

    await view.getByRole('link', { name: '2D 控件' }).click();
    const layout = view.frameLocator('.layout-preview');
    const primary = layout.getByRole('button', { name: '开始观测' });
    await primary.waitFor();
    // Scrolling the surrounding catalog can move the iframe in the outer
    // viewport. Compare the action in the layout document's own viewport.
    const layoutBox = () => primary.evaluate((button) => {
      const { x, y, width, height } = button.getBoundingClientRect();
      return { x, y, width, height };
    });
    const baseline = await layoutBox();
    for (let cycle = 1; cycle <= 2; cycle++) {
      await layout.getByRole('button', { name: '参数面板' }).click();
      const panel = layout.getByRole('region', { name: '参数面板' });
      await panel.waitFor();
      assert.deepEqual(await layoutBox(), baseline);
      await panel.getByRole('button', { name: '关闭面板' }).click();
      await panel.waitFor({ state: 'hidden' });
      assert.deepEqual(await layoutBox(), baseline);
      await primary.click();
      assert.equal(await layout.getByRole('status').textContent(), '观测已开始 · 第 ' + cycle + ' 次');
    }
    await view.getByRole('link', { name: /独立打开样板/ }).click();
    await view.getByRole('button', { name: '开始观测' }).waitFor();
    await page.getByRole('link', { name: '返回 2D 控件' }).click();
    await view.getByRole('link', { name: /打开 2D 控件样张/ }).click();
    const strength = view.getByLabel(/颗粒强度/);
    await strength.press('End');
    assert.equal(await view.locator('#strength-value').textContent(), '32%');
    await view.getByRole('button', { name: '恢复默认' }).click();
    assert.equal(await view.locator('#strength-value').textContent(), '10%');
    await view.getByRole('button', { name: '弹窗与记录' }).click();
    await view.locator('[data-method="svg"]').getByRole('button', { name: '调整参数', exact: true }).click();
    const dialog = view.getByRole('dialog', { name: '调整单摆参数' });
    await dialog.waitFor();
    assert.equal(await dialog.getByRole('spinbutton').inputValue(), '67');
    await dialog.getByRole('button', { name: '确认并关闭' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await view.getByRole('link', { name: '页面布局规范' }).click();
    await view.locator('#rule-title').waitFor();
    await page.screenshot({ path: path.join(artifacts, 'controls.png') });
    report.checks.push('Embedded layout, repeated open/close and action, full preview and return, active 2D samples');

    assert.deepEqual(errors, []);
    assert.deepEqual(report.unexpectedRequests, []);
    report.result = 'passed';
    console.log('PASS: isolated offline HTML, all sections, fonts, icons and live controls with no external requests');
  } catch (error) {
    report.error = error.message;
    throw error;
  } finally {
    await browser?.close();
    await fs.unlink(loneFile).catch((error) => { if (error.code !== 'ENOENT') throw error; });
    await fs.rmdir(isolated);
    await fs.writeFile(path.join(artifacts, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
