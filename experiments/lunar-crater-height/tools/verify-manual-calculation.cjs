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
    await page.goto(process.env.LUNAR_EXPERIMENT_URL || pathToFileURL(path.join(__dirname,'..','index.html')).href);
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
    const saved=()=>page.getByRole('button',{name:'已保存',exact:true}).waitFor();
    const history=page.getByRole('button',{name:'实验记录',exact:true});
    const dialog=page.getByRole('dialog',{name:'实验记录'});
    const closeHistory=dialog.getByRole('button',{name:'关闭实验记录'});
    const recordCards=dialog.getByRole('article');
    await history.click();
    assert(await dialog.getByText('暂无手动测量记录').isVisible());
    await closeHistory.click();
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
      const historyBox=await history.boundingBox();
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
      assert.equal(await page.locator('dialog[open]').count(),0);
      await saved();
      assert(await calculate.isDisabled());
      await history.click();
      assert(await dialog.isVisible());
      const dialogBox=await dialog.boundingBox();
      assert(dialogBox.x>=0 && dialogBox.y>=0 && dialogBox.x+dialogBox.width<=width
        && dialogBox.y+dialogBox.height<=width*9/16,'The records panel fits the stage');
      const card=recordCards.last();
      const screenshot=card.getByRole('img',{name:/目镜俯视图/});
      await screenshot.evaluate(async image => { await image.decode(); });
      assert.deepEqual(await screenshot.evaluate(image=>[image.naturalWidth,image.naturalHeight]),[512,512]);
      assert(await screenshot.evaluate(image => {
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=16;
        const ctx=canvas.getContext('2d');
        ctx.drawImage(image,0,0,16,16);
        const pixels=ctx.getImageData(0,0,16,16).data;
        return new Set(pixels.filter((_,index)=>index%4===0)).size>12;
      }),'Saved screenshot contains rendered terrain');
      assert(await screenshot.evaluate(image => {
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=512;
        const ctx=canvas.getContext('2d');
        ctx.drawImage(image,0,0);
        const pixels=ctx.getImageData(0,0,512,512).data;
        const yellow=(x,y)=>{
          const i=(y*512+x)*4;
          return pixels[i]>140 && pixels[i+1]>90 && pixels[i]-pixels[i+2]>65;
        };
        const countLines=vertical=>Array.from({length:300},(_,i)=>i+106).filter(a=>
          Array.from({length:280},(_,i)=>i+116).filter(b=>vertical?yellow(a,b):yellow(b,a)).length>80
        ).length;
        return countLines(true)>=3 && countLines(false)>=3;
      }),'Saved eyepiece keeps the horizontal and vertical grid');
      assert.match(await card.textContent(),/2\.5 格.+输入角 45°.+高度差约 /);
      const imageBox=await screenshot.boundingBox();
      const resultBox=await card.locator('strong').boundingBox();
      assert(resultBox.y>=imageBox.y+imageBox.height);
      assert.equal(await card.getByRole('link').count(),0);
      await closeHistory.click();
      assert(await history.evaluate(element=>document.activeElement===element));
      assert.deepEqual(await history.boundingBox(),historyBox);
      await angle.fill('35');
      assert.equal(await result.textContent(),'');
      if(width===1280){
        await calculate.click();
        await saved();
        await angle.fill('40');
        await calculate.click();
        await saved();
        await history.click();
        assert.equal(await recordCards.count(),1);
        assert.match(await recordCards.last().textContent(),/实验 4.*输入角 40°/);
        await dialog.getByRole('button',{name:'上一页'}).click();
        assert.equal(await recordCards.count(),3);
        await dialog.getByRole('button',{name:'下一页'}).click();
        await closeHistory.click();
      }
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
    await trigger.click();
    await cells.fill('2');
    await angle.fill('42');
    await calculate.click();
    await saved();
    await page.locator('#height').click();
    await page.waitForFunction(()=>document.querySelector('.view.side').dataset.measurePhase==='done');
    await page.reload();
    await confirmTip();
    await history.click();
    assert.equal(await recordCards.count(),3);
    await dialog.getByRole('button',{name:'下一页'}).click();
    assert.equal(await recordCards.count(),2);
    assert.match(await recordCards.last().textContent(),/实验 5.*输入角 42°/);
    assert.deepEqual(errors,[]);
    console.log('PASS inline formula, mouse/touch input, grid, restore, auto measurement, saved eyepiece grid, result placement, pagination and reload');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
