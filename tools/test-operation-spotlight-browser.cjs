const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { inspectTooltips } = require('../design-system/verify/lint/lint-brand-tooltip.cjs');
const BASE = new URL('/experiments/', process.env.BASE_URL || 'http://127.0.0.1:28208').href;
(async () => {
  const browser = await chromium.launch();
  let failures = 0;
  try {
    for (const width of [1920, 1280]) {
      for (const experiment of ['lunar-crater-height','earth-circumference','newton-telescope','rocket-launch','ui-controls-demo']) {
        const page = await browser.newPage({viewport: {width,height:width*9/16}, hasTouch:true, reducedMotion:'reduce'});
        page.setDefaultTimeout(7000);
        const modal = page.locator('dialog.operation-spotlight[open]');
        const checked = async () => {
          await modal.waitFor({ timeout: 15000 });
          const rows = await inspectTooltips(page);
          assert.deepEqual(rows.flatMap(row => row.problems), []);
          const row = rows.find(row => row.kind === 'spotlight');
          const button = modal.getByRole('button', { name: '\u6211\u77e5\u9053\u4e86', exact: true });
          assert.equal(await button.locator('svg').count(), 1);
          const box = await button.boundingBox();
          assert(Math.abs(box.width - box.height) <= 1, JSON.stringify(box));
          console.log(width, experiment, row.id, row.target, 'aperture',row.apertureBounds.width,row.apertureBounds.height,'target',row.targetBounds.width,row.targetBounds.height);
          return button;
        };
        const checkLightBulb = async (selector, timeout) => {
          const tip = page.locator(selector);
          await tip.waitFor({ timeout });
          const id = await tip.getAttribute('id');
          const row = (await inspectTooltips(page)).find(row => row.id === id && row.kind === 'operation' && row.visible);
          assert(row);
          assert.deepEqual(row.problems.filter(problem => problem.includes('bulb')), []);
          return row;
        };
        const ack = async (keyboard = false) => {
          const button = await checked();
          if (keyboard) await button.press('Enter');
          else await button.tap();
          await modal.waitFor({state:'hidden'});
          assert.equal(await page.locator('[data-operation-spotlight-target]').count(), 0);
        };
        try {
          await page.goto(BASE+experiment+'/',{waitUntil:'load'});
          if (experiment === 'lunar-crater-height') {
            const nudge = page.locator('#lightPanel [data-nudge="5"]');
            const angle = page.locator('#lightPanel input[type=range]');
            await checked();
            const initial = await angle.inputValue();
            const b = await nudge.boundingBox();
            await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
            await page.mouse.click(2,2);
            await page.keyboard.press('Escape');
            assert.equal(await angle.inputValue(), initial);
            await ack();
            await nudge.tap();
            assert.equal(Number(await angle.inputValue()), Number(initial)+5);
            assert.equal(await modal.count(),0);
            await checkLightBulb('.lunar-ready-tip:visible');
            await page.locator('#confirmLight').tap();
            await ack();
            await page.locator('#start').tap();
          } else if (experiment === 'earth-circumference') {
            await ack();
            await page.locator('.meridian-stepper input').fill('121');
            await page.locator('[data-apply-meridian]').tap();
            await ack();
            const point = await page.evaluate(() => {
              const scene = window.__globe;
              const camera = scene.camera();
              const rect = scene.stage.getBoundingClientRect();
              const scale = rect.width / 1600;
              const { normal } = scene.projectLatLon(scene.subsolarLat + 25, scene.selectedMeridian);
              return {x:rect.left+(camera.centre.x+normal[0]*camera.radius)*scale,
                y:rect.top+(camera.centre.y-normal[1]*camera.radius)*scale};
            });
            await page.mouse.click(point.x, point.y);
            await page.locator('.observation-tip-selected').click();
            await page.waitForFunction(() => window.__globe.measurements.snapshot().selected.saved);
            await page.locator('.stage-next').click();
            await ack();
            await page.locator('.geo-selected').press('Enter');
            await ack(true);
            await page.locator('.geo-subsolar').press('Enter');
            await page.locator('.meridian-measure-host[data-phase=done]').waitFor();
          } else if (experiment === 'newton-telescope') {
            await page.locator('.newton-objective__confirm').click();
            await modal.locator('.newton-install-gesture').waitFor();
            await ack();
            const mirror = await page.locator('[data-mirror=concave]').boundingBox();
            const clamp = await page.evaluate(() => {
              const viewport = document.getElementById('viewport');
              const rect = viewport.getBoundingClientRect();
              const scale = rect.width / viewport.clientWidth;
              const mount = Newton.app.telescope.lab.darkroom.art.mount;
              return { x: rect.left + mount.x * scale, y: rect.top + mount.y * scale };
            });
            await page.mouse.move(mirror.x + mirror.width / 2, mirror.y + mirror.height / 2);
            await page.mouse.down();
            await page.mouse.move(clamp.x, clamp.y, { steps: 12 });
            // A second dragover at the destination also works on engines that coalesce mouse moves.
            await page.mouse.move(clamp.x + 1, clamp.y);
            await checkLightBulb('.mirror-install-tip:visible');
            assert.equal(await modal.count(), 0);
            await page.mouse.up();
            await page.waitForFunction(() => Newton.course.get().mirrorMounted);
            await ack();
            await page.evaluate(() => Newton.course.setMirrorFocal(600));
            const dot = page.locator('.newton-focus-dot');
            const initial = await dot.getAttribute('aria-label');
            const b = await dot.boundingBox();
            await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
            await page.mouse.down();
            await page.mouse.move(b.x+b.width/2+75,b.y+b.height/2,{steps:8});
            await page.locator('.newton-focus-control[data-dragging]').waitFor({state:'attached'});
            assert.equal(await modal.count(),0);
            await page.mouse.up();
            await page.waitForFunction(before => document.querySelector('.newton-focus-dot').getAttribute('aria-label') !== before, initial);
          } else if (experiment === 'rocket-launch') {
            if (!await modal.isVisible()) await page.locator('#steps button').nth(1).click();
            await ack();
            await page.locator('.pump-control').waitFor();
            const pump = page.locator('.pump-control');
            const original = await pump.elementHandle();
            const b = await pump.boundingBox();
            await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
            await page.mouse.down();
            await page.waitForFunction(() => RocketBalloon.state.holding);
            assert.equal(await modal.count(),0);
            await page.mouse.up();
            await page.waitForFunction(() => RocketBalloon.state.pumpCount > 0);
            await page.locator('#chapters > button').last().click();
            assert.equal(await original.evaluate(node => node.isConnected),false);
            await page.locator('#chapters > button').first().click();
            if (!await pump.count()) await page.locator('#steps button').nth(1).click();
            await pump.waitFor();
            assert.equal(await modal.count(),0);
            await checkLightBulb('.balloon-operation-tip:visible');
            await page.locator('#chapters > button').nth(1).click();
            await page.getByRole('button', { name: '垂直发射', exact: true }).click();
            await ack();
            await page.locator('#chapters > button').last().click();
            await page.getByRole('button', { name: '分级分离', exact: true }).click();
            await page.locator('#separation-start').click({ timeout: 30000 });
            const pause = page.locator('#separation-pause');
            for (const label of ['助推器分离', '一级与二级分离', '整流罩分离', '载荷释放', '展开太阳翼']) {
              await page.getByRole('button', { name: label, exact: true }).waitFor({ timeout: 60000 });
              await page.waitForFunction(() => document.querySelector('#separation-pause').hasAttribute('data-operation-target'), null, { timeout: 15000 });
              const id = await pause.getAttribute('data-operation-target');
              assert((await pause.getAttribute('aria-describedby')).split(/\s+/).includes(id));
              const row = await checkLightBulb('#' + id);
              assert.deepEqual(row.problems, [], label);
              if (label === '助推器分离') {
                const wrongColor = 'rocket separation tip and pointer must use the brand highlight and 45% ink border';
                const tipSelector = '#' + id;
                for (const selector of [tipSelector, tipSelector + '::after']) {
                  const override = await page.addStyleTag({
                    content: selector + ' { background-color: var(--brand-22) !important; }'
                  });
                  try {
                    assert((await checkLightBulb(tipSelector)).problems.includes(wrongColor), selector);
                  } finally {
                    await override.evaluate(node => node.remove());
                  }
                }
              }
              const geometry = await page.locator('#' + id).evaluate(tip => {
                const box = tip.getBoundingClientRect();
                const stage = document.querySelector('#app').getBoundingClientRect();
                const target = document.querySelector('#separation-pause').getBoundingClientRect();
                const range = document.createRange();
                range.selectNodeContents(tip.querySelector('.experiment-operation-tip__message'));
                const lines = Array.from(range.getClientRects());
                const pointer = getComputedStyle(tip, '::after');
                const pointerX = box.left + (tip.clientLeft + parseFloat(pointer.left)) * box.width / tip.offsetWidth;
                return {
                  lines: lines.length,
                  textFits: lines.every(line => line.left >= box.left && line.right <= box.right &&
                    line.top >= box.top && line.bottom <= box.bottom),
                  inStage: box.left >= stage.left && box.right <= stage.right &&
                    box.top >= stage.top && box.bottom <= stage.bottom,
                  pointsAtButton: pointer.content !== 'none' && pointerX >= target.left && pointerX <= target.right &&
                    (tip.dataset.tipSide === 'above' ? box.bottom <= target.top : box.top >= target.bottom)
                };
              });
              assert.deepEqual(geometry, { lines: 1, textFits: true, inStage: true, pointsAtButton: true }, label + ' ' + JSON.stringify(geometry));
              await pause.click();
              await page.locator('#' + id).waitFor({ state: 'detached' });
            }
          } else {
            const trigger = page.locator('#show-operation-tip');
            await page.locator('[data-brand-option=analysis]').click();
            await trigger.click();
            await checked();
            assert.equal(await modal.locator('.operation-spotlight__card').evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(241, 206, 210)');
            await ack();
            await trigger.click();
            await checkLightBulb('.experiment-operation-tip:visible');
            assert.equal(await modal.count(),0);
          }
          console.log('PASS',width,experiment);
        } catch(error) {
          failures++;
          console.log('FAIL',width,experiment,error.message);
          console.log(await page.locator('button:visible').evaluateAll(nodes=>nodes.slice(0,25).map(n=>[n.id,n.textContent.trim(),n.getAttribute('aria-label')])));
        } finally { await page.close(); }
      }
    }
  } finally { await browser.close(); }
  process.exitCode = failures ? 1 : 0;
})().catch(error=>{console.error(error);process.exitCode=1;});
