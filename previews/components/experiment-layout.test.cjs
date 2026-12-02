const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function assertBrandControls(page, selectors, scenario) {
  const controls = await page.evaluate(({ primary, secondary, stepper }) => {
    const read = selector => {
      const element = document.querySelector(selector);
      if (!element || !element.getClientRects().length) return null;
      const style = getComputedStyle(element);
      return {
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        height: element.getBoundingClientRect().height,
        background: style.backgroundImage
      };
    };
    return { primary: read(primary), secondary: read(secondary), stepper: read(stepper) };
  }, selectors);
  const { primary, secondary, stepper } = controls;
  assert(primary && secondary && stepper, `${scenario}: both actions and the current step must be visible`);
  assert.equal(primary.fontSize, secondary.fontSize, `${scenario}: action font size`);
  assert.equal(primary.fontWeight, secondary.fontWeight, `${scenario}: action font weight`);
  assert(Math.abs(primary.height - secondary.height) < 0.5, `${scenario}: action heights ${primary.height} and ${secondary.height}`);
  assert.match(primary.background, /(?:linear|radial)-gradient\(/, `${scenario}: primary action must have a gradient`);
  assert.equal(stepper.background, primary.background, `${scenario}: current step and primary action must share the rendered gradient`);
  return primary.background;
}

async function assertLunarQuantitySelector(page, panelId, primarySelector) {
  const panel = page.locator(panelId);
  const slider = panel.getByRole('slider');
  const increase = panel.locator('[data-nudge="5"]');
  const decrease = panel.locator('[data-nudge="-5"]');
  const { min, max } = await slider.evaluate(input => ({ min: +input.min, max: +input.max }));
  const highlight = await page.locator(primarySelector).evaluate(button => getComputedStyle(button).backgroundImage);
  assert.match(highlight, /linear-gradient\(/);

  const colors = await panel.evaluate(element => {
    const buttons = [...element.querySelectorAll('[data-nudge]')].map(button => {
      const style = getComputedStyle(button);
      return { nudge: +button.dataset.nudge, image: style.backgroundImage, color: style.backgroundColor };
    });
    const fill = element.querySelector('.lunar-stepped-fill');
    const track = element.querySelector('.lunar-stepped-bar');
    return { buttons, fill: getComputedStyle(fill).backgroundImage, track: getComputedStyle(track).backgroundColor };
  });
  assert.equal(colors.track, 'color(srgb 0.116667 0.348039 0.428627)', `${panelId}: track uses the dark brand mix`);
  for (const { nudge, image, color } of colors.buttons) {
    if (nudge > 0) {
      assert.equal(image, highlight, `${panelId}: +${nudge} uses the brand highlight`);
    } else {
      assert.equal(image, 'none', `${panelId}: ${nudge} has a solid background`);
      assert.equal(color, 'rgb(21, 45, 55)', `${panelId}: ${nudge} uses the dark brand surface`);
    }
  }
  assert.equal(colors.fill, highlight, `${panelId}: fill uses the brand highlight`);

  const checkValue = async expected => {
    assert.equal(Number(await slider.inputValue()), expected, `${panelId}: slider value`);
    const clip = await panel.locator('.lunar-stepped-fill').evaluate(fill => getComputedStyle(fill).clipPath);
    const inset = /^inset\(0(?:px|%)(?: (?:([\d.]+)%|0px)(?: 0(?:px|%)){0,2})?(?= round |\))/.exec(clip);
    assert(inset, `${panelId}: unexpectedly clipped fill ${clip}`);
    const filledPercent = 100 - Number(inset[1] ?? 0);
    const expectedPercent = 100 * (expected - min) / (max - min);
    assert(Math.abs(filledPercent - expectedPercent) < 0.1,
      `${panelId}: value ${expected} should fill ${expectedPercent}% (got ${filledPercent}%)`);
    for (const button of colors.buttons) {
      assert.equal(await panel.locator(`[data-nudge="${button.nudge}"]`).isDisabled(),
        button.nudge < 0 ? expected === min : expected === max,
        `${panelId}: ${button.nudge} disabled state at ${expected}`);
    }
  };

  await slider.press('Home');
  await checkValue(min);
  await increase.click();
  await checkValue(min + 5);
  await slider.press('End');
  await checkValue(max);
  await decrease.click();
  await checkValue(max - 5);
  await slider.press('Home');
  await checkValue(min);
}

(async () => {
  fs.mkdirSync(path.resolve(__dirname, '../../artifacts'), { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });

  const base = process.env.BASE_URL || 'http://127.0.0.1:8793';
  await page.goto(base + '/previews/components/experiment-layout.html');
  const inspect = () => page.evaluate(() => {
    const rect = selector => {
      const node = document.querySelector(selector);
      const box = node.getBoundingClientRect();
      return {
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
        right: box.right,
        bottom: box.bottom
      };
    };
    const stage = rect('#layout-stage');
    const scale = stage.width / 1920;
    const title = document.querySelector('.experiment-layout__title');
    const style = getComputedStyle(title);
    return {
      stage,
      scale,
      title: rect('.experiment-layout__title'),
      titleStyle: {
        fontSize: parseFloat(style.fontSize) / scale,
        fontWeight: style.fontWeight,
        lineHeight: parseFloat(style.lineHeight) / scale,
        letterSpacing: parseFloat(style.letterSpacing) / scale
      },
      status: rect('.experiment-layout__status'),
      actions: rect('.experiment-layout__actions'),
      primary: rect('#layout-primary-action'),
      secondary: rect('#layout-secondary-action'),
      primaryFormat: document.getElementById('layout-primary-action').dataset.format || null,
      progressHidden: document.getElementById('demo-stage-progress').hidden,
      topActionHidden: document.getElementById('layout-top-action').hidden,
      primaryIcon: getComputedStyle(document.querySelector('#layout-primary-action .experiment-action__icon')).display,
      secondaryIcon: getComputedStyle(document.querySelector('#layout-secondary-action .experiment-action__icon')).display,
      overflow: document.documentElement.scrollWidth > innerWidth
    };
  });

  const initial = await inspect();
  const close = (actual, expected, message) => assert(Math.abs(actual - expected) <= 1, `${message}: ${actual} != ${expected}`);
  close((initial.title.x - initial.stage.x) / initial.scale, 48, 'title left inset');
  close((initial.title.y - initial.stage.y) / initial.scale, 48, 'title top inset');
  close(initial.titleStyle.fontSize, 48, 'title font size');
  assert.equal(initial.titleStyle.fontWeight, '500');
  close(initial.titleStyle.lineHeight, 57.6, 'title line height');
  close(initial.titleStyle.letterSpacing, 1, 'title letter spacing');
  assert((initial.status.x - initial.title.right) / initial.scale >= 32, 'title and right status must have at least 32px of clearance');
  close((initial.stage.right - initial.actions.right) / initial.scale, 48, 'action right inset');
  close((initial.stage.bottom - initial.actions.bottom) / initial.scale, 48, 'action bottom inset');
  close(initial.primary.height / initial.scale, 64, 'primary action height');
  close(initial.secondary.height / initial.scale, 64, 'secondary action height');
  close((initial.primary.x - initial.secondary.right) / initial.scale, 16, 'action gap');
  assert.equal(initial.progressHidden, false);
  assert.equal(initial.topActionHidden, true);
  assert.equal(initial.overflow, false);

  const demoControls = {
    primary: '#layout-primary-action',
    secondary: '#layout-secondary-action',
    stepper: '#demo-stage-progress [aria-current="step"]'
  };
  const dataTheme = page.getByRole('button', { name: 'Data 08 · 蓝青' });
  const analysisTheme = page.getByRole('button', { name: 'Analysis 05 · 紫' });
  assert.equal(await dataTheme.getAttribute('aria-pressed'), 'true');
  const dataGradient = await assertBrandControls(page, demoControls, 'Layout Demo / Data 08');
  await analysisTheme.click();
  assert.equal(await analysisTheme.getAttribute('aria-pressed'), 'true');
  const analysisGradient = await assertBrandControls(page, demoControls, 'Layout Demo / Analysis 05');
  assert.notEqual(analysisGradient, dataGradient, 'Changing brand themes must change the rendered gradient');
  await dataTheme.click();
  assert.equal(await dataTheme.getAttribute('aria-pressed'), 'true');
  assert.equal(await assertBrandControls(page, demoControls, 'Layout Demo / restored Data 08'), dataGradient);

  await page.getByRole('button', { name: '跨页导航' }).click();
  assert.equal(await page.locator('#demo-stage-progress').isHidden(), true);
  assert.equal(await page.locator('#layout-top-action').isVisible(), true);
  assert.equal(
    await page.evaluate(() => document.getElementById('layout-top-action').classList.contains('experiment-action--secondary')),
    true
  );
  assert.equal(
    await page.evaluate(() => Math.abs(
      document.getElementById('layout-top-action').getBoundingClientRect().height -
      document.getElementById('layout-primary-action').getBoundingClientRect().height
    ) < 1),
    true,
    'top action and bottom primary must share height'
  );

  for (const target of ['primary', 'secondary']) {
    for (const format of ['label', 'icon', 'icon-label']) {
      await page.locator(`[data-action-target="${target}"][data-format="${format}"]`).click();
      const variants = await inspect();
      const button = target === 'primary' ? variants.primary : variants.secondary;
      const icon = target === 'primary' ? variants.primaryIcon : variants.secondaryIcon;
      close(button.height / variants.scale, 64, `${target} ${format} height`);
      if (format === 'icon') {
        close(button.width / variants.scale, 64, `${target} icon-only width`);
        assert.notEqual(icon, 'none');
      } else if (format === 'label') {
        assert.equal(icon, 'none');
      } else {
        assert.notEqual(icon, 'none');
      }
    }
  }

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(50);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth), true);

  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.locator('#layout-guides').uncheck();
  assert.equal(await page.locator('.layout-guide').isVisible(), false);
  await page.screenshot({ path: path.resolve(__dirname, '../../artifacts/experiment-layout.png') });

  await page.setViewportSize({ width: 390, height: 760 });
  await page.waitForTimeout(50);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth), true);

  await page.goto(pathToFileURL(path.resolve(__dirname, 'experiment-layout.html')).href);
  assert.equal(await page.locator('.experiment-layout__title').innerText(), '地球周长实验');

  await page.setViewportSize({ width: 1920, height: 1080 });
  // Keep the moving spotlight button still in this geometry and color check.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(base + '/experiments/lunar-crater-height/');
  const guide = page.locator('dialog.operation-spotlight[open]');
  const acknowledge = guide.getByRole('button', { name: '我知道了' });
  await acknowledge.waitFor({ state: 'visible' });
  const acknowledgeBox = await acknowledge.boundingBox();
  assert.equal(acknowledgeBox.width, acknowledgeBox.height, 'spotlight confirmation stays circular');
  assert(acknowledgeBox.width >= 44, 'spotlight confirmation has a touch-sized hit area');
  for (const [selector, color] of [
    ['.measurement-steps .active b', 'rgb(38, 130, 161)'],
    ['.operation-spotlight[open] .operation-spotlight__card', 'rgb(248, 225, 155)'],
  ]) {
    const control = page.locator(selector);
    await control.waitFor({ state: 'visible' });
    assert.equal(await control.evaluate(el => getComputedStyle(el).backgroundColor), color, selector);
  }
  await acknowledge.click();
  await guide.waitFor({ state: 'hidden' });
  await assertLunarQuantitySelector(page, '#lightPanel', '#confirmLight');
  const angle = page.locator('#angle');
  await angle.press('Home');
  for (let increment = 0; increment < 8; increment++) await angle.press('ArrowRight');
  await page.locator('#confirmLight').click();
  await page.locator('.measurement-steps [data-step="start"][aria-current="step"]').waitFor();
  await assertBrandControls(page, {
    primary: '#start',
    secondary: '#previousStep',
    stepper: '.measurement-steps [aria-current="step"]'
  }, 'Lunar crater / outline');
  await guide.getByText('调节辅助圆贴合坑缘').waitFor({ state: 'visible' });
  await acknowledge.click();
  await guide.waitFor({ state: 'hidden' });
  await assertLunarQuantitySelector(page, '#rimPanel', '#start');

  assert.deepEqual(errors, []);
  await browser.close();
  console.log('PASS experiment-layout safe area, title, top status slot, action hierarchy/forms, responsive reflow and file://');
  console.log('PASS brand control parity and current-step gradients in both Layout Demo themes and the lunar crater outline stage');
  console.log('PASS lunar crater quantity selector colors, fill and limits for sun altitude and guide circle size');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
