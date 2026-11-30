const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    await page.goto((process.env.TEST_ORIGIN || 'http://127.0.0.1:9951') + '/experiments/solar-lunar-eclipses/');
    const toggle = page.locator('#whatIfToggle');
    const handle = page.locator('#moonHandle');
    const bite = () => page.locator('#sky').evaluate(async canvas => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const {width:w,height:h}=canvas, pixels=canvas.getContext('2d').getImageData(0,0,w,h).data;
      const radius=Math.min(w,h)*70/352-2;
      let x=0,y=0,count=0;
      for(let row=0;row<h;row++)for(let col=0;col<w;col++){
        const dx=col+.5-w/2, dy=h/2-row-.5;
        if(dx*dx+dy*dy<radius*radius && pixels[(row*w+col)*4]<90){x+=dx;y+=dy;count++;}
      }
      return {x,y,count};
    });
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
      await page.locator('#restartEvent').click();
      for(let phase=0;phase<5;phase++){
        await page.locator('#continuousPlay').click();
        await page.waitForFunction(i=>{
          const {phi,contacts}=document.querySelector('#scene').dataset;
          return Math.abs(Number(phi)-JSON.parse(contacts)[i].phi)<1e-7 &&
            document.querySelector('#continuousPlay').getAttribute('aria-pressed')==='false';
        },phase);
        const original=await snapshot(), photographed=await bite();
        for(const key of ['ArrowLeft','ArrowRight']){
          await toggle.click();
          assert.deepEqual((await snapshot()).sky,original.sky);
          for(let step=1;step<=5;step++){
            await handle.press(key);
            const current=await bite();
            if(phase>0 && phase<4){
              assert(photographed.y>0,`${kind} phase ${phase}: upper photographic bite`);
              assert(current.count>0 && current.y>0 && current.x*photographed.x+current.y*photographed.y>0,
                `${kind} phase ${phase}: bite flipped at ${key} step ${step}`);
            }
          }
          await handle.press('Escape');
          await page.waitForFunction(url=>document.querySelector('#sky').toDataURL()===url,original.sky);
        }
        console.log('PASS B-site distance changes',kind,phase+1);
      }
    }
    console.log('PASS what-if preserves event time, selected site and framing across entry, distance changes and exit.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
