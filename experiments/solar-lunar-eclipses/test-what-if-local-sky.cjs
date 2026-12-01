const { chromium } = require('playwright');
const assert = require('node:assert/strict');

// Count illuminated pixels on the actual sky canvas against the local angular discs.
function sampleSky() {
  const canvas = document.querySelector('#sky');
  const { width, height } = canvas;
  const sky = JSON.parse(document.querySelector('#scene').dataset.observerSky);
  const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data;
  const radius = Math.min(width, height) * (70 / 352);
  const scale = radius / sky.sunR;
  let checked = 0, wrong = 0;
  for (let y = 1; y < height; y += 3) {
    for (let x = 1; x < width; x += 3) {
      const dx = x + .5 - width / 2, dy = y + .5 - height / 2;
      const solarEdge = Math.hypot(dx, dy) - radius;
      const lunarEdge = Math.hypot(dx - scale * sky.offsetX, dy + scale * sky.offsetY) - scale * sky.moonR;
      if (Math.abs(solarEdge) < 2 || Math.abs(lunarEdge) < 2) continue;
      const i = (y * width + x) * 4;
      const gold = pixels[i] > 150 && pixels[i] > pixels[i + 2] * 1.25;
      if (gold !== (sky.altitude > 0 && solarEdge < 0 && lunarEdge > 0)) wrong++;
      checked++;
    }
  }
  return {wrong, checked, photo:canvas.hasAttribute('data-solar-photo-frame'), moonRadius:sky.moonR, status:document.querySelector('#scene').dataset.referenceStatus};
}

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:1600,height:900}, reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto((process.env.TEST_ORIGIN || 'http://127.0.0.1:9951') + '/experiments/solar-lunar-eclipses/');
    await page.locator('#solarCategory[aria-expanded="true"]').waitFor();
    let moonTipSeen = false;
    const scene = page.locator('#scene'), toggle = page.locator('#whatIfToggle'), handle = page.locator('#moonHandle');
    const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    for (const preset of ['total','annular']) {
      await page.locator('[data-event=' + preset + ']').click();
      let centralStages;
      for (const [index, site] of ['A','B','C'].entries()) {
        await page.locator('#observerCandidates button').nth(index).click();
        await settle();
        const stages = JSON.parse(await scene.getAttribute('data-contacts'));
        assert.equal(stages.length, site === 'C' ? 0 : 5);
        if (site === 'A') centralStages = stages;
        for (const stage of stages.length ? stages : centralStages) {
          await page.locator('#moon').evaluate((input, phi) => {
            const originalStep = input.step;
            input.step = 'any'; // Seek to the exact precomputed contact rather than the nearest tenth of a degree.
            input.value = phi * 180 / Math.PI;
            input.dispatchEvent(new Event('input'));
            input.step = originalStep;
          }, stage.phi);
          await page.waitForFunction(phi => Math.abs(Number(document.querySelector('#scene').dataset.phi) - phi) < 1e-8, stage.phi);

          await toggle.click();
          await page.getByRole('button', {name:'关闭说明'}).click();
          const confirm = page.getByRole('button', {name:'我知道了'});
          if (!moonTipSeen) {
            await confirm.press('Enter');
            moonTipSeen = true;
          }
          const samples = {};
          for (const key of ['ArrowLeft','ArrowRight','Home','End']) {
            await handle.press(key);
            await page.locator('#moonControl:not([data-moving])').waitFor();
            await settle();
            const result = await page.evaluate(sampleSky);
            samples[key] = result;
            const context = [preset,site,stage.name,key,JSON.stringify(result)].join(' ');
            assert(!result.photo, context);
            assert(result.checked > 1000 && result.wrong === 0, context);
          }
          assert(samples.Home.moonRadius > samples.End.moonRadius);
          console.log(preset, site, stage.name, samples.Home.status, samples.End.status);
          await toggle.click();
          await page.waitForTimeout(180);
        }
        console.log(preset,site,'passed five instants at four distance settings');
      }
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});
