const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const output = process.env.CITY_OUT || 'artifacts/city-night-road-shades';
const urls = [
  process.env.CITY_URL || 'http://127.0.0.1:1438/experiments/light-pollution/',
  pathToFileURL(path.resolve('dist/light-pollution/index.html')).href
];
const shades = ['无遮挡', '顶罩', '半遮光', '全遮光'];

async function verify(page, url) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const offline = url.startsWith('file:');
  if (offline) await page.route(/^https?:/, route => route.abort());
  await page.goto(url);
  await page.waitForFunction(() => document.body.dataset.ready === 'true');
  await page.evaluate(() => {
    scenePreview.setTrafficOptions({paused:true});
    scenePreview.setMediaOptions({paused:true});
    scenePreview.setTime(0);
  });

  const marker = page.locator('.marker[data-id="road"]');
  await marker.click();
  const buttons = page.locator('#panel-body .shade-choices button');
  assert.deepEqual(await buttons.allTextContents(), shades);
  for (const icon of await buttons.locator('img').all()) await icon.evaluate(image => image.decode());
  const brightness = page.getByRole('group', {name:'路灯亮度'});
  assert.deepEqual(await brightness.getByRole('radio').count(), 3);
  const settle = () => page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const stats = () => page.evaluate(() => scenePreview.stats());
  const initial = await stats();
  const light = label => brightness.getByRole('radio', {name:label, exact:true}).check();
  const samples = () => page.evaluate(() => {
    const {emitter:[x,y],foot:[,ground]} = scenePreview.fixtures().find(lamp => lamp.id === 'road-3');
    const h = ground-y;
    const probes = [[0,-.32],[.32,0],[.32,-.24],[.32,.24],[.45,.45],
      [0,.5],[.25,.95],[.38,1],[.62,1]];
    return probes.map(([dx,dy]) => scenePreview.pixel(
      Math.round(x+dx*h), Math.round(y+dy*h)).slice(0,3).reduce((sum,c) => sum+c,0));
  });

  const rearLampBase = () => page.evaluate(() => {
    const {foot:[x,y]} = scenePreview.fixtures().find(lamp => lamp.id === 'road-5');
    return scenePreview.pixel(Math.round(x), Math.round(y-2)).slice(0,3).reduce((sum,c) => sum+c,0);
  });
  const deltas = [];
  for (const [index, shade] of shades.entries()) {
    const button = page.getByRole('button', {name:shade, exact:true});
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'), 'true');
    await light('关闭');
    await settle();
    const dark = await samples();
    const darkRearBase = shade === '顶罩' ? await rearLampBase() : null;
    await light('中亮');
    await settle();
    const middle = await samples();
    await light('极亮');
    await settle();
    const bright = await samples();
    if (darkRearBase !== null) {
      assert(await rearLampBase() > darkRearBase + 6,
        'the foreground cap halo reaches the rear lamp silhouette');
    }
    assert(bright.some((value, i) => value > middle[i] && middle[i] > dark[i]), shade + ' responds to all three brightness levels');
    deltas.push(bright.map((value, i) => value-dark[i]));

    await page.getByRole('button', {name:'查看局部',exact:true}).click();
    await settle();
    if (!offline) await page.screenshot({path:path.join(output,index+'-detail.png')});
    await page.getByRole('button', {name:'返回全景',exact:true}).click();
    await settle();
    assert.deepEqual(await samples(), bright, 'returning to the panorama restores the rendered lamp');
    assert.equal(await button.getAttribute('aria-pressed'), 'true');
  }

  const [open, cap, half, full] = deltas;
  assert(open[0] > 25 && open[2] > 25, 'unshielded halo reaches above the emitter');
  assert(cap[0] < open[0] / 4 && cap[2] > 20, 'cap blocks overhead light but retains diagonal spill');
  assert(half[2] < cap[2] / 4 && half[1] > 10, 'half cutoff retains lateral light and suppresses diagonal spill');
  assert(full[1] < half[1] / 4 && full[6] > 80 && full[7] > 50 && full[8] < full[7] / 5,
    'full cutoff suppresses lateral spill and lights the shared cone footprint');
  await page.evaluate(() => scenePreview.setTrafficLayers({body:false,ground:false,shadows:false,lamps:false}));
  const groundSamples = () => page.evaluate(() => {
    const fixtures = scenePreview.fixtures();
    const beside = (id, dx, dy) => {
      const {foot:[x,y]} = fixtures.find(lamp => lamp.id === id);
      return [x+dx,y+dy];
    };
    const points = [beside('road-10',-12,2), beside('road-10',0,14),
      beside('road-9',0,12), beside('road-12',0,7), beside('road-11',0,7),
      beside('road-15',0,7), [1620,1470]];
    return points.map(([x,y]) => scenePreview.pixel(Math.round(x),Math.round(y))
      .slice(0,3).reduce((sum,c) => sum+c,0));
  });
  await settle();
  const litRoad = await groundSamples();
  await page.locator('#road-gain').evaluate(input => {
    input.value = '0';
    input.dispatchEvent(new Event('input', {bubbles:true}));
  });
  await settle();
  const darkRoad = await groundSamples();
  const groundDelta = litRoad.map((value,i) => value-darkRoad[i]);
  assert(groundDelta.slice(0,-1).every(value => value > 100), 'foreground light lands beside each marked lamp foot');
  assert(groundDelta.at(-1) < groundDelta[0] / 5, 'the old isolated patch stays dim');
  console.log(JSON.stringify({url,deltas,groundDelta}));
  const final = await stats();
  await settle();
  const idle = await stats();
  assert.equal(final.uploads, initial.uploads);
  assert.equal(final.textureCount, initial.textureCount);
  assert.equal(idle.staticDraws, final.staticDraws);
  assert.equal(idle.errors, 0);
  assert.deepEqual(errors, []);
}

(async () => {
  fs.mkdirSync(output, {recursive:true});
  const browser = await chromium.launch({channel:'chrome'});
  try {
    for (const url of urls) {
      const page = await browser.newPage({viewport:{width:1920,height:1080}});
      try { await verify(page,url); } finally { await page.close(); }
    }
  } finally { await browser.close(); }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
