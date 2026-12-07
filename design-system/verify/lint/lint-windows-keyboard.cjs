const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const path = require('node:path');
const { once } = require('node:events');

const root = path.resolve(__dirname, '../../..');
const selector = 'input[type=number], input[data-numeric], input[data-longitude], input[inputmode=numeric], input[inputmode=decimal]';
const experiments = ['lunar-crater-height', 'earth-circumference', 'foucault-pendulum',
  'newton-telescope', 'meteor-impact', 'rocket-launch', 'solar-lunar-eclipses', 'light-pollution'];

function hideKeyboard() {
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-File',
    path.join(root, 'tools', 'show-touch-keyboard.ps1'), '-Hide'], { windowsHide: true, timeout: 10000 });
}

async function inspect(page, experiment, frame = page, fieldsSelector = selector) {
  const seen = new Set(), tested = new Set();
  async function checkFields() {
    const fields = frame.locator(fieldsSelector);
    for (const [index, field] of (await fields.all()).entries()) {
      const label = await field.evaluate(el => el.id || el.getAttribute('aria-label') || el.outerHTML);
      const key = experiments.includes(experiment) ? label : index + ' ' + label;
      seen.add(key);
      if (tested.has(key) || !await field.isVisible() || !await field.isEditable()) continue;
      assert.match(await field.getAttribute('inputmode') || '', /^(numeric|decimal)$/, key);
      hideKeyboard();
      const [response] = await Promise.all([
        page.waitForResponse(r => r.url().endsWith('/windows-touch-keyboard') && r.request().method() === 'POST'),
        field.click()
      ]);
      assert.equal(response.status(), 204, experiment + '/' + key + ': Windows pane did not open');
      assert(await field.evaluate(el => el === document.activeElement), key + ': lost input focus');
      execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-File',
        path.join(root, 'tools', 'check-touch-keyboard-layout.ps1')], { windowsHide: true, timeout: 15000 });
      tested.add(key);
      console.log('PASS', experiment, key);
    }
  }
  await checkFields();
  if (experiment === 'lunar-crater-height') {
    const confirmTip = () => page.locator('dialog.operation-spotlight[open] .operation-spotlight__confirm').click();
    await confirmTip();
    await page.locator('#angle').dblclick();
    await checkFields();
    await page.locator('#angleNumber').press('Escape');
    await page.locator('#angle').press('ArrowRight');
    await page.locator('#confirmLight').click();
    await confirmTip();
    await page.locator('#rimRadius').dblclick();
    await checkFields();
    await page.locator('#rimRadiusNumber').press('Escape');
    await page.locator('#start').click();
    await page.locator('[data-rim-candidate]').first().click();
    await page.locator('#manualCalculation').click();
    await checkFields();
    assert(tested.has('manualLength') && tested.has('manualAngle'));
  }
  if (experiment === 'foucault-pendulum') {
    await page.keyboard.down('Control');
    await page.locator('#debugButton').click();
    await page.keyboard.up('Control');
    await checkFields();
  }
  if (experiment === 'newton-telescope') {
    await page.locator('.newton-objective__confirm').click();
    await page.keyboard.down('Control');
    await page.locator('#developer-launch').waitFor();
    await page.keyboard.up('Control');
    await page.locator('#developer-launch').click();
    for (const tab of ['layout', 'content', 'effects']) {
      await page.locator('#dev-tab-' + tab).click();
      if (tab === 'content') await page.locator('[data-mount=concave]').click();
      await checkFields();
    }
  }
  assert.deepEqual([...seen].filter(key => !tested.has(key)), [], experiment + ': missing UI coverage');
  return tested.size;
}

async function main() {
  assert.equal(process.platform, 'win32', 'Requires an interactive Windows desktop and Microsoft Edge');
  const server = spawn(process.env.PYTHON || 'python', ['-u', 'tools/serve.py', '--port', '0'],
    { cwd: root, stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
  let browser;
  try {
    const [line] = await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => {
      throw new Error('Preview failed to start');
    })]);
    const origin = new URL(line.toString().trim()).origin;
    browser = await chromium.launch({ channel: 'msedge', headless: false });
    let total = 0;
    for (const experiment of experiments) {
      const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
      page.setDefaultTimeout(12000);
      await page.goto(origin + '/experiments/' + experiment + '/');
      if (['lunar-crater-height', 'earth-circumference', 'light-pollution'].includes(experiment)) {
        await page.waitForURL(url => !url.pathname.endsWith('/' + experiment + '/'));
      }
      await page.waitForLoadState('load');
      await page.waitForFunction(() => document.documentElement.dataset.windowsKeyboard === 'native');
      await page.bringToFront();
      total += await inspect(page, experiment);
      await page.close();
    }
    console.log('Verified Windows keyboard for', total, 'numeric fields across eight experiment entries.');
  } finally {
    try { await browser?.close(); } finally { server.kill(); }
  }
}

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { inspect, selector };
