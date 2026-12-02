const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const urls = [
  process.env.CITY_URL || 'http://127.0.0.1:7549/experiments/light-pollution/',
  pathToFileURL(path.resolve('dist/light-pollution/index.html')).href
];

async function verify(page, url) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  if (url.startsWith('file:')) await page.route(/^https?:/, route => route.abort());
  await page.goto(url);
  await page.waitForFunction(() => document.body.dataset.ready === 'true');
  await page.evaluate(() => {
    scenePreview.setTrafficOptions({paused:true});
    scenePreview.setMediaOptions({paused:true});
  });
  const settle = () => page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const stats = () => page.evaluate(() => scenePreview.stats());
  const pixels = () => page.evaluate(() => [[1040,855],[890,735],[1098,568]].map(
    point => scenePreview.pixel(...point).slice(0,3).reduce((sum, value) => sum+value, 0)
  ));
  const panel = page.getByRole('group', {name:'体育场照明时段'});
  const useOnly = panel.getByRole('radio', {name:'使用时打开'});
  const overnight = panel.getByRole('radio', {name:'通宵打开'});
  const marker = page.locator('.marker[data-id="stadium"]');
  await marker.click();
  assert.equal(await page.locator('#panel-body').getByRole('radio').count(), 2);
  assert(await overnight.isChecked());
  await settle();
  const full = await pixels();
  const initial = await stats();
  await useOnly.check();
  await settle();
  const off = await pixels();
  assert(full[1] > off[1]+50 && full[2] > off[2]+50, 'the pitch and floodlight turn off');
  await overnight.check();
  await settle();
  assert.deepEqual(await pixels(), full);

  const global = page.getByRole('button', {name:'调光', exact:true});
  const presets = page.getByRole('group', {name:'照明档位'});
  const setPreset = async name => {
    if (await global.getAttribute('aria-expanded') === 'false') await global.click();
    await presets.getByRole('radio', {name,exact:true}).check();
    await settle();
  };
  await setPreset('全暗');
  const dark = await pixels();
  await setPreset('必要照明');
  const essential = await pixels();
  assert(essential[0] > dark[0]+12 && essential[0] < full[0]-15, 'the exterior windows glow faintly');
  assert(essential[1] < full[1]-50 && essential[2] < full[2]-50, 'the pitch and floodlight stay dark');
  await marker.click();
  assert(await useOnly.isChecked());
  await overnight.check();
  await settle();
  assert((await pixels())[1] > essential[1]+50, 'the panel can turn the stadium back on');
  await useOnly.check();
  await settle();
  assert.deepEqual(await pixels(), essential, 'switching off restores perimeter-only lighting');
  await setPreset('全暗');
  assert.deepEqual(await pixels(), dark);
  await setPreset('极亮');
  await marker.click();
  assert(await overnight.isChecked());
  const final = await stats();
  await settle();
  assert.equal((await stats()).staticDraws, final.staticDraws);
  assert.equal(final.uploads, initial.uploads);
  assert.equal(final.errors, 0);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({url,full,off,essential,dark}));
}

(async () => {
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
