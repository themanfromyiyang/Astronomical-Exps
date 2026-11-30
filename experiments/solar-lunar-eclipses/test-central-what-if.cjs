const assert = require('node:assert/strict');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({viewport:{width:1600,height:900}});
    await page.goto((process.env.TEST_ORIGIN || 'http://127.0.0.1:9951')+'/experiments/solar-lunar-eclipses/');
    const sky = page.locator('#sky'), handle=page.locator('#moonHandle'), toggle=page.locator('#whatIfToggle');
    const image = () => sky.evaluate(async canvas => {
      await new Promise(done => requestAnimationFrame(()=>requestAnimationFrame(done)));
      const tiny=document.createElement('canvas'); tiny.width=tiny.height=96;
      const ctx=tiny.getContext('2d'); ctx.drawImage(canvas,0,0,96,96);
      const pixels=ctx.getImageData(0,0,96,96).data, red=[];
      let x=0,y=0,outer=0,inner=0,dim=0;
      for(let i=0;i<pixels.length;i+=4){
        const dx=i/4%96+.5-48,dy=48-(Math.floor(i/384)+.5),r=Math.hypot(dx,dy);
        red.push(pixels[i]);
        if(r<96*70/352){x+=dx*pixels[i];y+=dy*pixels[i];inner+=pixels[i];}
        if(r<96*70/352-2 && pixels[i]>30 && pixels[i]<105)dim++;
        if(r>22 && r<33)outer+=pixels[i];
      }
      return {red,x,y,outer,inner,dim};
    });
    for(const kind of ['total','annular']){
      await page.locator('[data-event='+kind+']').click();
      await page.locator('#observerCandidates button').first().click();
      await page.locator('#restartEvent').click();
      for(let frame=0;frame<=10;frame++){
        await page.locator('#continuousPlay').click();
        await page.waitForFunction(index=>{
          const play=document.querySelector('#continuousPlay'), scene=document.querySelector('#scene');
          if(Number(document.querySelector('#sky').dataset.solarPhotoFrame)!==index)return false;
          if([1,2,3,7,8,9].includes(index)){
            if(play.getAttribute('aria-pressed')==='true')play.click();
          }else{
            const node=[0,4,5,6,10].indexOf(index);
            if(Math.abs(Number(scene.dataset.phi)-JSON.parse(scene.dataset.contacts)[node].phi)>1e-7)return false;
          }
          return true;
        },frame);
        const original=await image(),phi=await page.locator('#scene').getAttribute('data-phi');
        for(const key of ['ArrowLeft','ArrowRight']){
          await toggle.click();
          assert.deepEqual(await image(),original,'entry preserves the photo');
          await handle.press(key);
          const first=await image();
          if(kind==='total' && frame!==5){
            // At first contact and last contact, the shallow bite must have
            // only a narrow antialiased edge even partway through the handoff.
            // A crossfade between two silhouettes leaves a wider dim patch.
            if(frame===0 || frame===10){
              await handle.press(key);
              assert((await image()).dim<20,'a shallow bite has a single opaque lunar edge');
            }
          }else{
            assert(Math.max(...first.red.map((v,i)=>Math.abs(v-original.red[i])))<=66,'first step is continuous');
          }
          if(frame===5){
            const region=kind==='total'?'outer':'inner';
            assert(original[region]>1000 && first[region]>=original[region]*.73,'retain corona or ring on first step');
          }
          const {earth,moon}=await page.locator('#scene').evaluate(scene=>({
            earth:JSON.parse(scene.dataset.earthCenter),moon:JSON.parse(scene.dataset.moonCenter)
          }));
          const direction=key==='ArrowRight'?1:-1;
          await page.mouse.move(moon.x,moon.y);
          await page.mouse.down();
          await page.mouse.move(moon.x+direction*.05*(moon.x-earth.x),
            moon.y+direction*.05*(moon.y-earth.y),{steps:4});
          await page.mouse.up();
          const bound=Number(await handle.getAttribute(direction>0?'aria-valuemax':'aria-valuemin'));
          assert(direction*(Number(await handle.getAttribute('aria-valuenow'))-100)>=Math.min(4,Math.abs(bound-100)),'drag changes distance');
          const model=await image();
          if(frame===2||frame===8)assert(model.x*original.x+model.y*original.y>0,'same illuminated side after handoff');
          assert.equal(await page.locator('#scene').getAttribute('data-phi'),phi);
          await handle.press('Escape');
          await page.waitForFunction(i=>Number(document.querySelector('#sky').dataset.solarPhotoFrame)===i,frame);
          assert.deepEqual(await image(),original,'exit restores photo');
        }
        console.log('PASS A',kind,'frame',frame);
      }
    }
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
