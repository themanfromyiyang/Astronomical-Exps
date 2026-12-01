const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { inspectTooltips } = require('./lint-brand-tooltip.cjs');

async function main() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`
      <style>
        #target { box-shadow: 0 2px 4px black }
        #target[data-operation-target] { box-shadow: 0 0 0 3px blue }
        #target[data-operation-target].ordinary-shadow { box-shadow: 0 2px 4px black }
      </style>
      <aside class="experiment-info-tooltip" data-tooltip="info" role="dialog" aria-labelledby="title">
        <h2 id="title" class="experiment-info-tooltip__title">部件介绍</h2>
        <p class="experiment-info-tooltip__description">这是主镜。</p>
        <button class="brand-popup-close" aria-label="关闭介绍"></button>
      </aside>
      <div id="tip" class="experiment-operation-tip" data-tooltip="operation" role="status">
        <svg class="experiment-operation-tip__icon" data-operation-icon="adjust"
          aria-hidden="true" width="12" height="12"><circle cx="6" cy="6" r="5"></circle></svg>
        <span class="experiment-operation-tip__message">调节高度角</span>
      </div>
      <button id="target" aria-describedby="tip" data-operation-target="tip">高度角</button>`);
    const problems = async () => (await inspectTooltips(page)).flatMap(row => row.problems);
    assert.deepEqual(await problems(), []);
    await page.locator('#target').evaluate(node => node.classList.add('ordinary-shadow'));
    assert((await problems()).includes('target highlight is missing'));
    await page.locator('#target').evaluate(node => node.classList.remove('ordinary-shadow'));
    await page.locator('#title').evaluate(node => { node.hidden = true; });
    assert((await problems()).some(problem => problem.includes('nonempty title')));
    await page.locator('#title').evaluate(node => { node.hidden = false; });
    await page.locator('#target').evaluate(node => node.removeAttribute('data-operation-target'));
    assert((await problems()).some(problem => problem.includes('shared aria-describedby')));
    await page.locator('#tip').evaluate(node => { node.hidden = true; });
    assert((await problems()).some(problem => problem.includes('hidden operation')));
    await page.locator('#target').evaluate(node => node.removeAttribute('aria-describedby'));
    assert.deepEqual(await problems(), []);
    console.log('PASS valid info and operation; missing title, missing target, ordinary shadow and stale hidden association rejected.');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
