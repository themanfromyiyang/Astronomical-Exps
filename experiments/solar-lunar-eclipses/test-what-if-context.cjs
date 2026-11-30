const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    await page.goto((process.env.TEST_ORIGIN || 'http://127.0.0.1:9951') + '/experiments/solar-lunar-eclipses/');
    const toggle = page.locator('#whatIfToggle');
    const handle = page.locator('#moonHandle');
    const snapshot = () => page.locator('#scene').evaluate(async scene => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const { phi, observerGround, moonCenter, cameraFront, selectedMarker } = scene.dataset;
      return { phi, observerGround, moonCenter, cameraFront, selectedMarker, sky:document.querySelector("#sky").toDataURL(), shadowAxis:scene.dataset.shadowAxis };
    });
    for (const kind of ['total', 'annular']) {
      await page.locator(`[data-event=${kind}]`).click();
      await page.locator('#observerCandidates button').nth(1).click();
      await page.waitForFunction(()=>document.querySelector('#sky').hasAttribute('data-solar-photo-frame'));
      const before = await snapshot();
      assert.notEqual(Number(before.phi), Math.PI);
      assert.match(before.selectedMarker, /观察点 B/);
      for (const closeWithEscape of [false, true]) {
        await toggle.click();
        await handle.waitFor();
        assert.deepEqual(await snapshot(),before,'unlock preserves scene and ground image');
        await page.waitForTimeout(650);
        assert.deepEqual(await snapshot(),before,'no delayed automatic alignment');
        const moon=JSON.parse(before.moonCenter);
        const earth=JSON.parse(await page.locator('#scene').getAttribute('data-earth-center'));
        await page.mouse.move(moon.x,moon.y);
        await page.mouse.down();
        await page.mouse.move(moon.x+(moon.x-earth.x)*.1,moon.y+(moon.y-earth.y)*.1,{steps:6});
        await page.mouse.up();
        const after=await snapshot();
        const dragged=JSON.parse(after.moonCenter);
        const scale=Math.min(1.1,Number(await handle.getAttribute("aria-valuemax"))/100);
        for(const key of ['x','y','depth']){
          assert(Math.abs(dragged[key]-earth[key]-scale*(moon[key]-earth[key]))<2,'drag follows the current Earth–Moon line');
        }
        assert.notEqual(after.sky,before.sky,'ground view responds to dragging');
        for(const [key,attr,direction] of [['Home','aria-valuemin','ArrowLeft'],['End','aria-valuemax','ArrowRight']]){
          await handle.press(key);
          const endpoint=await snapshot();
          assert.equal(await handle.getAttribute('aria-valuenow'),await handle.getAttribute(attr));
          await handle.press(direction);
          assert.deepEqual(await snapshot(),endpoint,'input beyond the limit stays at the endpoint');
          if(process.env.ECLIPSE_CAPTURE_DIR)await page.screenshot({path:process.env.ECLIPSE_CAPTURE_DIR+'/'+kind+'-'+key+'.png'});
        }
        if (closeWithEscape) await handle.press('Escape');
        else await toggle.click();
        await handle.waitFor({state:'hidden'});
        await page.waitForFunction(center=>document.querySelector('#scene').dataset.moonCenter===center,before.moonCenter);
        assert.deepEqual(await snapshot(), before);
      }
    }
    console.log('PASS what-if preserves event time, selected site and framing across entry, distance changes and exit.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
