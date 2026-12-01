const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const browser = await chromium.launch(process.env.LUNAR_EDGE ? {channel:'msedge',headless:false} : {});
  try {
    const page = await browser.newPage({viewport:{width:1600,height:900},hasTouch:true,reducedMotion:'reduce'});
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
    const confirmTip = () => page.locator('dialog.operation-spotlight[open] .operation-spotlight__confirm').click();
    await confirmTip();
    for (let step=0;step<13;step++) await page.locator('#angle').press('ArrowRight');
    await page.locator('#confirmLight').click();
    await confirmTip();
    await page.locator('#start').click();
    await page.locator('[data-rim-candidate][data-side=right]').first().click();
    const trigger=page.locator('#manualCalculation'), grid=page.locator('#lunarManualGrid');
    const cells=page.locator('#manualLength'), angle=page.locator('#manualAngle');
    const calculate=page.locator('#manualConfirm'), result=page.locator('#manualResult');
    const top=page.locator('#top');
    const initialZoom=Number(await top.getAttribute('data-measure-zoom'));
    const autoHeight=page.locator('#sunOverlay [data-measure-label="height"]');
    await page.locator('#height').click();
    await page.waitForFunction(()=>document.querySelector('.view.side').dataset.measurePhase==='done');
    const autoValue=autoHeight.locator('tspan');
    assert.match(await autoValue.textContent(),/^=.+ km$/);
    await page.emulateMedia({reducedMotion:'no-preference'});
    for(const width of [1920,1280]){

      await page.setViewportSize({width,height:width*9/16});
      await trigger.click();
      await grid.waitFor({state:'visible'});
      await autoValue.waitFor({state:'hidden'});
      assert(await autoHeight.isVisible());
      const calculator=page.locator('#manualEntry');
      const calculatorBox=await calculator.boundingBox();
      const peak=await page.locator('#lunarBoundaryPicker [data-point="0"] circle').first().boundingBox();
      assert(calculatorBox.x>=peak.x+peak.width && calculatorBox.x+calculatorBox.width<=width);
      assert(Math.abs(calculatorBox.y+calculatorBox.height/2-peak.y-peak.height/2)<1);
      assert.equal(await calculator.getAttribute('data-tip-side'),'right');
      const sectionAnnotations=page.locator('#sunOverlay [data-section-point], #sunOverlay [data-measure-label]');
      for(const annotation of await sectionAnnotations.all()){
        const box=await annotation.boundingBox();
        assert(box && (
          box.x+box.width<=calculatorBox.x || box.x>=calculatorBox.x+calculatorBox.width ||
          box.y+box.height<=calculatorBox.y || box.y>=calculatorBox.y+calculatorBox.height
        ),'The calculator must leave the section annotations visible');
      }
      assert.equal(await page.locator('#manualGridHint').count(),0);
      assert.equal(await calculator.locator('h2').textContent(),'高度计算器');
      assert.match(await calculator.locator('.manual-equation > span').nth(1).textContent(),/^L × tan α$/);
      const close=await page.locator('#manualCancel').boundingBox();
      assert(Math.abs(close.width-close.height)<1,'Close control must be round');
      const styles=await page.evaluate(()=>{
        const style=id=>getComputedStyle(document.getElementById(id));
        return {
          result:style('manualResult').color,
          panel:style('manualEntry').color,
          submitSize:style('manualConfirm').fontSize,
          footerSize:style('manualCalculation').fontSize,
          submitFill:style('manualConfirm').backgroundImage,
          footerFill:style('manualCalculation').backgroundImage,
          align:style('manualResult').textAlign,
          radius:style('manualConfirm').borderTopLeftRadius,
          equationFont:style('manualResult').fontFamily,
          placeholderFits:['manualLength','manualAngle'].every(id=>{
            const input=document.getElementById(id);
            const css=style(id);
            const canvas=document.createElement('canvas').getContext('2d');
            canvas.font=`${css.fontSize} ${css.fontFamily}`;
            return css.appearance==='textfield' && canvas.measureText(input.placeholder).width
              <= input.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight);
          }),
        };
      });
      assert.equal(styles.result,styles.panel);
      assert.equal(styles.radius,'999px');
      assert.match(styles.equationFont,/Cambria Math/);
      assert(styles.placeholderFits);
      assert.equal(styles.align,'left');
      assert.equal(styles.submitSize,styles.footerSize);
      assert.match(styles.submitFill,/gradient/);
      assert.equal(styles.footerFill,'none');
      assert.equal(await page.locator('[data-rim-circle], [data-rim-candidate]').count(),0);
      assert.equal(await page.locator('#lunarBoundaryPicker [data-point]').count(),2);
      const style=await grid.evaluate(el=>{const s=getComputedStyle(el);return [s.maskImage,s.animationName,parseFloat(s.backgroundSize)];});
      assert.match(style[0],/radial-gradient/);
      assert.equal(style[1],'lunar-grid-scan');
      const zoom=Number(await top.getAttribute('data-measure-zoom'))/initialZoom;
      assert(zoom>1);
      assert(Math.abs(style[2]/zoom-32)<4);
      const divisions=await page.locator('[data-fractional-grid] line').evaluateAll(lines=>lines.map(line=>Number(line.getAttribute('x1'))));
      assert.equal(divisions.length,9);
      for(let i=1;i<divisions.length;i++)assert(Math.abs(Math.abs(divisions[i]-divisions[i-1])-style[2]/10)<.01);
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
      assert.equal(await result.textContent(),(2.5*cellKm)+' km');
      assert.deepEqual(await page.evaluate(()=>window.keyboardRequests.slice(-3)),['manualLength','manualLength','manualAngle']);
      assert.deepEqual(await calculator.boundingBox(),calculatorBox);
      assert.equal(await page.locator('dialog[open], #lunarManualDialog').count(),0);
      await angle.fill('35');
      assert.equal(await result.textContent(),'');
      await page.locator('#manualCancel').click();
      await grid.waitFor({state:'hidden'});
      await autoValue.waitFor({state:'visible'});
      assert(await page.locator('[data-rim-circle]').isVisible());
      assert(await page.locator('[data-rim-candidate]').first().isVisible());
      assert.equal(Number(await top.getAttribute('data-measure-zoom')),initialZoom);
    }
    await page.emulateMedia({reducedMotion:'reduce'});
    await trigger.click();
    await grid.waitFor({state:'visible'});
    assert.equal(await grid.evaluate(el=>getComputedStyle(el).animationName),'none');
    await cells.fill('2');
    await page.locator('#previousStep').click();
    await grid.waitFor({state:'hidden'});
    await page.locator('[data-rim-candidate][data-side=right]').first().click();
    await page.locator('#height').click();
    await page.waitForFunction(()=>document.querySelector('.view.side').dataset.measurePhase==='done');
    assert.deepEqual(errors,[]);
    console.log('PASS inline formula, validation, mouse/touch keyboard requests, grid pitch, mask, scan, reopen, back and automatic measurement');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
