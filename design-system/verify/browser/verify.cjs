const { checkIconCatalog } = require('./icon-catalog.cjs');
const assert = require('node:assert/strict');
const { mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const { root, serve } = require('../server.cjs');
const { designViewport, layoutPx, fontSizesPx, fontRoles } = require('../../spec/standards.json');
const rule = require('../../spec/rules.json')['LAYOUT-001'];

async function main() {
  const output = path.join(root, 'artifacts', 'latest');
  await mkdir(output, { recursive: true });
  const { server, url } = await serve(0);
  const report = { result: 'failed', sites: [], rules: [], whiteboard: 'not tested' };
  let browser;
  try {
    const options = process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {};
    browser = await chromium.launch(options);
    report.browser = browser.version();
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    await context.route('**/*', (route) => {
      if (new URL(route.request().url()).origin === url) return route.continue();
      errors.push('remote request: ' + route.request().url());
      return route.abort();
    });
    context.on('page', (page) => {
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('response', (response) => { if (response.status() >= 400) errors.push(response.status() + ' ' + response.url()); });
    });
    const page = await context.newPage();
    const open = async (pathname, locator, state = 'visible') => {
      await page.goto(url + '/' + pathname);
      await page.locator(locator).first().waitFor({ state });
      assert.equal(await page.locator('#page-status').count() ? await page.locator('#page-status').textContent() : '', '');
      report.sites.push(pathname);
    };
    async function checkCatalogLayout() {
      const geometry = await page.evaluate(() => {
        const stage = document.body.getBoundingClientRect();
        const title = document.querySelector('h1').getBoundingClientRect();
        const nav = document.querySelector('nav').getBoundingClientRect();
        return {
          width: stage.width, height: stage.height,
          left: title.left - stage.left, top: title.top - stage.top,
          right: stage.right - nav.right, navHeight: nav.height,
          scrollWidth: document.documentElement.scrollWidth,
          scrollHeight: document.documentElement.scrollHeight
        };
      });
      const unit = geometry.width / designViewport.width;
      for (const [key, size] of Object.entries({ height: designViewport.height, left: layoutPx.edge, top: layoutPx.edge, right: layoutPx.edge, navHeight: layoutPx['action-height'] })) {
        assert(Math.abs(geometry[key] - size * unit) <= rule.toleranceCssPx, page.url() + ': ' + key);
      }
      assert(geometry.scrollWidth <= page.viewportSize().width && geometry.scrollHeight <= page.viewportSize().height);
      assert.doesNotMatch(await page.locator('body').innerText(), /八个实验|按实验|experiments\//);
    }
    await open('', '.directory');
    assert.equal(new URL(page.url()).pathname, '/site/');
    assert.equal(await page.locator('.directory a').count(), 3);
    await page.locator('.ramp').last().waitFor();
    assert.equal(await page.locator('.ramp span').count(), 12);
    await checkCatalogLayout();
    await page.screenshot({ path: path.join(output, 'overview.png') });

    await open('site/typography.html', '#family');
    for (const [name, id] of [['字重', 'weights'], ['文字配色', 'ink'], ['字体家族', 'family'], ['字阶与行高', 'scale']]) {
      await page.getByRole('button', { name, exact: true }).click();
      assert.equal(await page.locator('.reading-panels > section:visible').getAttribute('id'), id);
      await checkCatalogLayout();
    }
    assert.equal(await page.locator('.type-row').count(), fontRoles.length);
    const sizes = await page.locator('.type-sample').evaluateAll(items => items.map(item => parseFloat(getComputedStyle(item).fontSize)));
    const fontScale = Math.min(page.viewportSize().width / designViewport.width, page.viewportSize().height / designViewport.height);
    fontRoles.forEach((role, i) => {
      const expected = fontSizesPx[role.sizeToken] * fontScale;
      assert(Math.abs(sizes[i] - expected) <= rule.toleranceCssPx, role.name + ': expected ' + expected + 'px, got ' + sizes[i]);
    });
    assert.deepEqual(await page.locator('.type-sample').evaluateAll((items) => items.map((item) => getComputedStyle(item).fontWeight)), fontRoles.map(role => String(role.fontWeight)));
    const fontWeights = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((font) => font.status === 'loaded').map((font) => String(font.weight)).sort();
    });
    assert.deepEqual(fontWeights, ['300', '400', '500', '600']);
    assert.equal(await page.getByText('选择观测点，读取刻度。', { exact: true }).evaluate((item) => getComputedStyle(item).lineHeight), (fontSizesPx['--type-leading'] * page.viewportSize().width / designViewport.width).toFixed(4) + 'px');
    const actionInks = await page.locator('.type-actions .brand-action').evaluateAll((items) => items.map((item) => getComputedStyle(item).color));
    assert.notEqual(actionInks[0], actionInks[1], 'main and secondary inks');
    const sheet = page.locator('#themes');
    const lightColor = await sheet.evaluate((node) => getComputedStyle(node).color);
    await page.getByLabel('取色试样').selectOption('dark');
    assert.notEqual(await sheet.evaluate((node) => getComputedStyle(node).color), lightColor);
    await page.getByLabel('控件主题').selectOption('analysis');
    assert.equal(await sheet.getAttribute('data-brand-theme'), 'analysis');
    await checkCatalogLayout();
    await page.screenshot({ path: path.join(output, 'typography.png') });

    await open('site/icons.html', '.icon');
    await checkIconCatalog(page);
    await checkCatalogLayout();
    await page.screenshot({ path: path.join(output, 'icons.png') });
    await open('site/controls.html', '#compact-components');
    await page.getByRole('button', { name: '布局样板' }).click();
    await page.frameLocator('.layout-preview').getByRole('button', { name: '开始观测' }).click();
    await page.getByRole('button', { name: '输入与读数' }).click();
    const angle = page.locator('[data-method="svg"]').getByRole('slider', { name: '太阳高度角', exact: true });
    await angle.press('ArrowRight');
    assert.equal(await angle.inputValue(), '36');
    await page.screenshot({ path: path.join(output, 'control-sliders.png') });
    for (const category of await page.locator('#specimen-sections button').all()) {
      await category.click();
      const picker = page.locator('#material-sample');
      const count = await picker.locator('option').count();
      assert(count > 0);
      for (let i = 0; i < count; i++) {
        await picker.selectOption(String(i));
        const expected = await picker.locator('option:checked').textContent();
        assert.deepEqual(await page.locator('.board h3').allTextContents(), [expected, expected]);
      }
    }
    await page.getByRole('button', { name: '弹窗与记录' }).click();
    await page.locator('[data-method="svg"]').getByRole('button', { name: '调整参数', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: '确认并关闭' }).click();
    await page.getByRole('button', { name: '布局样板' }).click();
    assert.match(await page.frameLocator('.layout-preview').getByRole('status').textContent(), /观测已开始/);
    await checkCatalogLayout();
    assert.equal(new URL(page.url()).pathname, '/site/controls.html');

    for (const viewport of rule.viewports) {
      await page.setViewportSize(viewport);
      await page.goto(url + '/' + rule.example);
      await page.evaluate(() => document.fonts.ready);
      const primary = page.getByRole('button', { name: '开始观测' });
      const secondary = page.getByRole('button', { name: '参数面板' });
      const panel = page.getByRole('region', { name: '参数面板' });
      const result = { id: 'LAYOUT-001', viewport, states: [] };
      report.rules.push(result);
      const baseline = await Promise.all([primary.boundingBox(), secondary.boundingBox()]);
      assert(baseline.every(Boolean));
      const expectedHeight = layoutPx['action-height'] * viewport.width / designViewport.width;
      assert(Math.abs(baseline[0].height - expectedHeight) <= rule.toleranceCssPx, 'main action height');
      const typeSize = (item) => item.evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
      result.fontSizes = { title: await typeSize(page.getByRole('heading', { level: 1 })), action: await typeSize(primary) };
      assert(Math.abs(result.fontSizes.title - fontSizesPx['--type-title'] * viewport.width / designViewport.width) <= rule.toleranceCssPx, 'title font scale');
      assert(Math.abs(result.fontSizes.action - fontSizesPx['--type-body'] * viewport.width / designViewport.width) <= rule.toleranceCssPx, 'action font scale');
      function note(phase, boxes) {
        result.states.push({ phase, primary: boxes[0], secondary: boxes[1] });
        boxes.forEach((box, index) => {
          assert(box, phase + ': action missing');
          for (const key of ['x', 'y', 'width', 'height']) {
            assert(Math.abs(box[key] - baseline[index][key]) <= rule.toleranceCssPx, phase + ': ' + key + ' changed');
          }
        });
      }
      note('initial', baseline);
      for (let cycle = 1; cycle <= 2; cycle++) {
        await secondary.click();
        await panel.waitFor();
        note('open-' + cycle, await Promise.all([primary.boundingBox(), secondary.boundingBox()]));
        if (cycle === 1) await page.screenshot({ path: path.join(output, 'layout-open-' + viewport.width + '.png') });
        await panel.getByRole('button', { name: '关闭面板' }).click();
        await panel.waitFor({ state: 'hidden' });
        note('closed-' + cycle, await Promise.all([primary.boundingBox(), secondary.boundingBox()]));
        await primary.click();
        const status = await page.getByRole('status').textContent();
        assert.equal(status, '观测已开始 · 第 ' + cycle + ' 次');
        result.states.at(-1).afterClick = status;
      }
      await page.screenshot({ path: path.join(output, 'layout-after-' + viewport.width + '.png') });
    }
    assert.deepEqual(errors, [], 'unexpected page errors or resource requests');
    report.result = 'passed';
    console.log('PASS: typography, icon inventory, control shelf and LAYOUT-001 at both viewports');
  } catch (error) {
    report.error = error.message;
    throw error;
  } finally {
    try {
      await browser?.close();
    } finally {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
