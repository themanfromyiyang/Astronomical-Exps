const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { inspectTooltips } = require('./lint-brand-tooltip.cjs');

async function main() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`
      <style>
        .experiment-info-tooltip { border-radius: 16px }
        .experiment-operation-tip, .operation-spotlight__card, #target { border-radius: 999px }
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
    const info = page.locator('.experiment-info-tooltip');
    await info.evaluate(node => { node.style.borderRadius = '999px'; });
    assert((await problems()).includes('info card must not have a 999px corner radius'));
    await info.evaluate(node => { node.style.borderRadius = ''; });
    const tip = page.locator('#tip');
    await tip.evaluate(node => { node.style.borderBottomRightRadius = '10px'; });
    assert((await problems()).includes('operation tip must have 999px corner radii'));
    await tip.evaluate(node => { node.style.borderBottomRightRadius = ''; });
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
    await page.evaluate(() => {
      const target = document.querySelector('#target');
      const { left, top, width, height } = target.getBoundingClientRect();
      target.dataset.operationSpotlightTarget = 'tip';
      const dialog = document.createElement('dialog');
      dialog.className = 'operation-spotlight';
      dialog.dataset.operationSpotlight = 'tip';
      dialog.setAttribute('aria-label', 'Adjust altitude');
      dialog.innerHTML = '<div class="operation-spotlight__aperture"></div><div class="operation-spotlight__card"><button style="border-radius: 999px">Confirm</button></div>';
      Object.assign(dialog.firstElementChild.style, {
        position: 'fixed', left: left + 'px', top: top + 'px',
        width: width + 'px', height: height + 'px',
        boxShadow: '0 0 0 200vmax rgb(0 0 0 / 68%)'
      });
      document.body.append(dialog);
      dialog.showModal();
    });
    assert.deepEqual(await problems(), []);
    const card = page.locator('.operation-spotlight__card');
    await card.evaluate(node => { node.style.borderRadius = '10px'; });
    assert((await problems()).includes('spotlight card must have 999px corner radii'));
    await card.evaluate(node => { node.style.borderRadius = ''; });
    const aperture = page.locator('.operation-spotlight__aperture');
    await aperture.evaluate(node => { node.style.translate = '30px'; });
    assert((await problems()).includes('spotlight aperture does not isolate its target rectangle'));
    await aperture.evaluate(node => { node.style.translate = ''; node.hidden = true; });
    assert((await problems()).includes('expected one visible spotlight aperture'));
    await aperture.evaluate(node => { node.hidden = false; });
    await aperture.evaluate(node => { node.style.boxShadow = 'none'; });
    assert((await problems()).includes('spotlight mask is missing'));
    await page.locator('.operation-spotlight button').evaluate(node => { node.hidden = true; });
    assert((await problems()).includes('expected one named spotlight confirmation button'));
    await page.locator('.operation-spotlight').evaluate(node => node.close());
    assert((await problems()).includes('orphaned spotlight target marker'));
    await page.locator('#target').evaluate(node => node.removeAttribute('data-operation-spotlight-target'));
    assert.deepEqual(await problems(), []);
    console.log('PASS tooltip card radii; wrong corners rejected, capsule controls and round confirmation accepted.');
    console.log('PASS valid spotlight; shifted or hidden aperture, missing confirmation and stale target rejected.');
    console.log('PASS valid info and operation; missing title, missing target, ordinary shadow and stale hidden association rejected.');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
