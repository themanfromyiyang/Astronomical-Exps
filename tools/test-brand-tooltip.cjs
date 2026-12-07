const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const { inspectTooltips } = require('../design-system/verify/lint/lint-brand-tooltip.cjs');

async function main() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`
      <style>
        .experiment-info-tooltip { border-radius: 16px }
        .experiment-operation-tip, .operation-spotlight__card, #target { border-radius: 999px }
        .operation-spotlight__confirm {
          width: 44px; height: 44px; border-radius: 50%; border: 2px solid black; background: beige;
        }
        .operation-spotlight__confirm svg { width: 24px; height: 24px }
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
        <span class="experiment-operation-tip__message">调节高度角</span>
      </div>
      <button id="target" aria-describedby="tip" data-operation-target="tip">高度角</button>`);
    await page.addScriptTag({ path: path.join(__dirname, '../shared/components/operation-tip.js') });
    const bulbMarkup = await page.locator('#tip').evaluate(node => {
      const fixture = new ExperimentUI.OperationTip(document.body, { icon: 'drag' });
      const svg = fixture.symbol.outerHTML;
      fixture.destroy();
      node.insertAdjacentHTML('afterbegin', svg);
      return svg;
    });
    const problems = async () => (await inspectTooltips(page)).flatMap(row => row.problems);
    assert.deepEqual(await problems(), []);
    const bulbProblem = 'expected one decorative shared bulb with the canonical SVG paths';
    const backgroundProblem = 'operation tooltip bulb must have a transparent background, no shadow and no border';
    const checkBulb = async icon => {
      await icon.evaluate(node => { node.dataset.operationIcon = 'drag'; });
      assert((await problems()).includes(bulbProblem));
      await icon.evaluate(node => { node.dataset.operationIcon = 'bulb'; });
      const firstPath = icon.locator('path').first();
      const originalPath = await firstPath.getAttribute('d');
      await firstPath.evaluate(node => node.setAttribute('d', 'M0 0h24v24z'));
      assert((await problems()).includes(bulbProblem));
      await firstPath.evaluate((node, value) => node.setAttribute('d', value), originalPath);
      await icon.evaluate(node => { node.style.background = 'beige'; node.style.borderRadius = '50%'; });
      assert((await problems()).includes(backgroundProblem));
      await icon.evaluate(node => { node.style.background = ''; node.style.border = '1px solid black'; });
      assert((await problems()).includes(backgroundProblem));
      await icon.evaluate(node => { node.style.border = ''; node.style.borderRadius = ''; });
      assert.deepEqual(await problems(), []);
    };
    await checkBulb(page.locator('#tip .experiment-operation-tip__icon'));
    await page.locator('#tip').evaluate(node => node.append(document.createElement('button')));
    assert((await problems()).includes('operation must have no title or interactive controls'));
    await page.locator('#tip button').evaluate(node => node.remove());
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
    await page.evaluate(bulb => {
      const target = document.querySelector('#target');
      const { left, top, width, height } = target.getBoundingClientRect();
      target.dataset.operationSpotlightTarget = 'tip';
      const dialog = document.createElement('dialog');
      dialog.className = 'operation-spotlight';
      dialog.dataset.operationSpotlight = 'tip';
      dialog.setAttribute('aria-label', 'Adjust altitude');
      dialog.innerHTML = '<div class="operation-spotlight__aperture"></div>' +
        '<div class="operation-spotlight__card">' + bulb +
        '<button class="operation-spotlight__confirm" aria-label="Confirm">' +
        '<svg viewBox="0 0 24 24"><path d="M2 12l3-3 4 4 9-9 3 3L9 19z"/></svg>' +
        '</button></div>';
      Object.assign(dialog.firstElementChild.style, {
        position: 'fixed', left: left + 'px', top: top + 'px',
        width: width + 'px', height: height + 'px',
        boxShadow: '0 0 0 200vmax rgb(0 0 0 / 68%)'
      });
      document.body.append(dialog);
      dialog.showModal();
    }, bulbMarkup);
    assert.deepEqual(await problems(), []);
    const card = page.locator('.operation-spotlight__card');
    await checkBulb(card.locator('.experiment-operation-tip__icon'));
    const confirm = card.locator('.operation-spotlight__confirm');
    const confirmationShape = 'spotlight confirmation must be a filled circle with a 2px border';
    await confirm.evaluate(node => { node.style.borderRadius = '0'; });
    assert((await problems()).includes(confirmationShape));
    await confirm.evaluate(node => { node.style.borderRadius = '999px'; node.style.width = '64px'; });
    assert((await problems()).includes(confirmationShape));
    await confirm.evaluate(node => { node.style.borderRadius = ''; node.style.width = ''; });
    const check = confirm.locator('path');
    const originalCheck = await check.getAttribute('d');
    await check.evaluate(node => node.removeAttribute('d'));
    assert((await problems()).includes('spotlight confirmation must contain the shared checkmark'));
    await check.evaluate((node, value) => node.setAttribute('d', value), originalCheck);
    assert.deepEqual(await problems(), []);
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
    console.log('PASS project bulb and confirmation icon rules; old or modified icons, fill, borders and malformed confirmations rejected.');
    console.log('PASS tooltip card radii; wrong corners rejected, capsule controls and round confirmation accepted.');
    console.log('PASS valid spotlight; shifted or hidden aperture, missing confirmation and stale target rejected.');
    console.log('PASS valid info and operation; missing title, missing target, ordinary shadow and stale hidden association rejected.');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
