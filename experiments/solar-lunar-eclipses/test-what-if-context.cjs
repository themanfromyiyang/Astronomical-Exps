const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    await page.goto((process.env.TEST_ORIGIN || 'http://127.0.0.1:9951') + '/experiments/solar-lunar-eclipses/');
    await page.locator('#solarCategory[aria-expanded="true"]').waitFor();
    let moonTipSeen = false;
    const toggle = page.locator('#whatIfToggle'), handle = page.locator('#moonHandle'), scene = page.locator('#scene');
    const read = () => scene.evaluate(el => ({
      phi:Number(el.dataset.phi), ground:el.dataset.observerGround, sky:JSON.parse(el.dataset.observerSky),
      marker:el.dataset.selectedMarker, camera:el.dataset.observationCamera,
      moon:JSON.parse(el.dataset.moonCenter), earth:JSON.parse(el.dataset.earthCenter)
    }));

    for (const kind of ['total', 'annular']) {
      await page.locator(`[data-event=${kind}]`).click();
      await page.locator('#observerCandidates button').nth(1).click();
      await page.locator('#observationOblique').click();
      await page.waitForFunction(() => document.querySelector('#scene').dataset.cameraTransition === 'false');
      const before = await read();
      assert.notEqual(before.phi, Math.PI); assert.match(before.marker, /观察点 B/);

      const introPhases = await page.evaluateHandle(() => {
        const stage = document.querySelector('#stage');
        const phases = [];
        const observer = new MutationObserver(() => phases.push(stage.dataset.whatIfPhase));
        observer.observe(stage, {attributes:true, attributeFilter:['data-what-if-phase']});
        return {phases, observer};
      });
      await toggle.click();
      const info = page.getByRole('dialog', {name:'两个 400 倍'});
      await info.waitFor();
      assert.deepEqual(await introPhases.evaluate(record => {
        record.observer.disconnect();
        return record.phases;
      }), ['enter', 'measure', 'info']);
      await introPhases.dispose();
      assert.match(await info.innerText(), /太阳直径约是月球直径的 400 倍.*距离 d 的 400 倍/);
      assert.equal(await page.getByRole('button', {name:'我知道了'}).isVisible(), false);
      assert(await handle.isHidden());
      await page.getByRole('button', {name:'关闭说明'}).click();
      const confirm = page.getByRole('button', {name:'我知道了'});
      if (!moonTipSeen) {
        await confirm.press('Enter');
        moonTipSeen = true;
      }
      await handle.waitFor();
      const control = page.locator('#moonControl');
      assert.equal(await control.getAttribute('data-selected'), 'false');
      await page.waitForFunction(() => {
        const d=document.querySelector('#scene').dataset;
        return document.querySelector('#stage').dataset.whatIf === 'true' && d.cameraTransition === 'false';
      });
      const axial = await read();
      assert.equal(axial.phi, Math.PI, 'if mode starts at new moon on the Sun–Earth axis');
      assert.equal(axial.camera, 'level', 'if mode always uses the dedicated level view');
      assert.equal(axial.marker, '', 'if mode has no selected A/B/C marker');
      assert(axial.sky.sep < 1e-6, 'central surface observer sees Sun and Moon on the same axis');
      assert(axial.sky.altitude > 0, 'central surface observer is on the sunlit side');

      assert.equal(await page.locator('#distanceRange, #distanceSteps').count(), 0);
      const left = page.getByRole('button', {name:'月球向左移动'});
      const right = page.getByRole('button', {name:'月球向右移动'});
      const positions = await scene.evaluateHandle(el => {
        const frames = [];
        const observer = new MutationObserver(() => frames.push(JSON.parse(el.dataset.moonCenter).x));
        observer.observe(el, {attributes:true, attributeFilter:['data-moon-center']});
        return {frames, observer};
      });
      await left.click();
      assert.equal(await control.getAttribute('data-selected'), 'true');
      await page.locator('#moonControl:not([data-moving])').waitFor();
      assert.equal(await handle.getAttribute('aria-valuenow'), '103');
      const endX = (await read()).moon.x;
      assert(await positions.evaluate(({frames, observer}, {startX, endX}) => {
        observer.disconnect();
        return frames.some(x => x < startX && x > endX);
      }, {startX:axial.moon.x, endX}), 'a click renders an intermediate position');
      await positions.dispose();
      await right.click();
      await page.locator('#moonControl:not([data-moving])').waitFor();
      await page.waitForFunction(x => Math.abs(JSON.parse(document.querySelector('#scene').dataset.moonCenter).x - x) < .01, axial.moon.x);
      assert.equal(await handle.getAttribute('aria-valuenow'), '100');

      const box = await handle.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 - 24, box.y + box.height / 2, {steps:4});
      await page.mouse.up();
      assert.equal(await handle.evaluate(el => el === document.activeElement), true);
      assert(Number(await handle.getAttribute('aria-valuenow')) > 100, 'dragging left increases the ratio');

      const near = Number(await handle.getAttribute('aria-valuemin'));
      const far = Number(await handle.getAttribute('aria-valuemax'));
      assert(near < 84 && far > 112, 'both hypothetical limits extend beyond the former range');
      await handle.press('Home');
      assert(await right.isDisabled(), 'the right arrow is disabled at the nearest position');
      await page.waitForFunction(radius => JSON.parse(document.querySelector('#scene').dataset.observerSky).moonR > radius, axial.sky.moonR);
      await handle.press('End');
      assert(await left.isDisabled(), 'the left arrow is disabled at the farthest position');
      await page.waitForFunction(() => Number(document.querySelector('#moonHandle').getAttribute('aria-valuenow')) > 100);
      await page.waitForFunction(original => {
        const d=document.querySelector('#scene').dataset, moon=JSON.parse(d.moonCenter),earth=JSON.parse(d.earthCenter);
        return Math.abs(Math.hypot(moon.x-earth.x,moon.y-earth.y,moon.depth-earth.depth)-original)>.01;
      },Math.hypot(axial.moon.x-axial.earth.x,axial.moon.y-axial.earth.y,axial.moon.depth-axial.earth.depth));
      const adjusted = await read();
      assert(adjusted.sky.sep < 1e-6, 'changing Earth–Moon distance preserves axial alignment');
      const distance = value => Math.hypot(value.moon.x-value.earth.x,value.moon.y-value.earth.y,value.moon.depth-value.earth.depth);
      assert.notEqual(distance(adjusted),distance(axial),'distance control changes the displayed distance');

      await toggle.click();
      await handle.waitFor({state:'hidden'});
      await page.waitForFunction((phi) => {
        const d=document.querySelector('#scene').dataset;
        return Number(d.phi) === phi && document.querySelector('#stage').dataset.whatIf === 'false' && d.cameraTransition === 'false';
      }, before.phi);
      const after = await read();
      assert.equal(after.phi, before.phi, 'exit restores the original phase');
      assert.equal(after.ground, before.ground, 'exit restores the original ground location');
      assert.match(after.marker, /观察点 B/, 'exit restores the selected site');

      await toggle.click();
      await page.waitForFunction(() => {
        const d=document.querySelector('#scene').dataset;
        return d.cameraTransition === 'false' && Number(JSON.parse(d.observerSky).sep) < 1e-6;
      });
      assert.equal((await read()).sky.sep < 1e-6, true, 're-entry returns to the axial observer');
      await page.getByRole('button', {name:'关闭说明'}).click();
      assert.equal(await control.getAttribute('data-selected'), 'false');
      await toggle.click();
      await handle.waitFor({state:'hidden'});
      await page.waitForFunction(phi => Number(document.querySelector('#scene').dataset.phi) === phi, before.phi);
    }
    console.log('PASS if mode uses the axial sunlit observer and restores the prior scene on exit.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
