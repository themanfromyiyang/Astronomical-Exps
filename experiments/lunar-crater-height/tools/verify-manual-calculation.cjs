const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const browser = await chromium.launch(process.env.LUNAR_EDGE ? {channel:'msedge',headless:false} : {});
  try {
    const page = await browser.newPage({viewport:{width:1600,height:900},hasTouch:true});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      window.keyboardRequests = [];
      const keyboard = navigator.virtualKeyboard;
      if (!keyboard) return;
      const show = keyboard.show.bind(keyboard);
      keyboard.show = () => {
        window.keyboardRequests.push(document.activeElement.id);
        show();
      };
    });
    await page.goto(pathToFileURL(path.join(__dirname,'..','index.html')).href);
    await page.locator('#angle').press('ArrowRight');
    await page.locator('#confirmLight').click();
    await page.locator('#start').click();
    await page.locator('[data-rim-candidate][data-side=right]').first().click();
    const trigger=page.locator('#manualCalculation'), grid=page.locator('#lunarManualGrid');
    const cells=page.locator('#manualLength'), angle=page.locator('#manualAngle');
    const calculate=page.locator('#manualConfirm'), result=page.locator('#manualResult');
    for(const width of [1600,1280]){
      await page.setViewportSize({width,height:width*9/16});
      await trigger.click();
      assert(await grid.isVisible());
      const style=await grid.evaluate(el=>{const s=getComputedStyle(el);return [s.maskImage,s.animationName,parseFloat(s.backgroundSize)];});
      assert.match(style[0],/radial-gradient/);
      assert.equal(style[1],'lunar-grid-scan');
      assert(Math.abs(style[2]-32)<4);
      assert.equal(await cells.inputValue(),'');
      assert(await calculate.isDisabled());
      await cells.click();
      await cells.tap();
      await cells.fill('2.5');
      await angle.tap();
      await angle.fill('90');
      assert(await calculate.isDisabled());
      await angle.fill('45');
      await calculate.click();
      const cellKm=Number(await page.locator('#manualCellKm').textContent());
      assert.equal(await result.textContent(),'Δh ≈ '+(2.5*cellKm)+' km');
      assert.deepEqual(await page.evaluate(()=>window.keyboardRequests.slice(-3)),['manualLength','manualLength','manualAngle']);
      assert.equal(await page.locator('dialog').count(),0);
      await angle.fill('35');
      assert.equal(await result.textContent(),'');
      await page.locator('#manualCancel').click();
      assert(await grid.isHidden());
    }
    await page.emulateMedia({reducedMotion:'reduce'});
    await trigger.click();
    assert.equal(await grid.evaluate(el=>getComputedStyle(el).animationName),'none');
    await cells.fill('2');
    await page.locator('#previousStep').click();
    assert(await grid.isHidden());
    await page.locator('[data-rim-candidate][data-side=right]').first().click();
    await page.locator('#height').click();
    await page.waitForFunction(()=>document.querySelector('.view.side').dataset.measurePhase==='done');
    assert.deepEqual(errors,[]);
    console.log('PASS inline formula, validation, mouse/touch keyboard requests, grid pitch, mask, scan, reopen, back and automatic measurement');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
