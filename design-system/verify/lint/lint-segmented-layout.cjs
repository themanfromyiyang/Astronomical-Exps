const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { mkdirSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { inspectInteraction } = require('./lint-interaction-states.cjs');
const { clickFoucaultCity } = require('./lint-page-rules.cjs');
const { inspectPalette, pages: brandPages } = require('./lint-brand-palette.cjs');
const { inspectStepper, stepperHosts } = require('./lint-brand-stepper.cjs');
const { inspectTooltips, acknowledgeSpotlight } = require('./lint-brand-tooltip.cjs');

const { measure, segmentProblems } = require('./segmented-controls.cjs');
const { inspectRoundedGeometry } = require('./lint-rounded-geometry.cjs');
const { inspectButtonType } = require('./lint-button-type.cjs');

const root = resolve(__dirname, '../../..');
const { designViewport, layoutPx, experiments: experimentList } = require('../../spec/standards.json');
const ruleCatalog = require('../../spec/rules.json');
const { viewports, toleranceCssPx: tolerance } = ruleCatalog['LAYOUT-001'];
const experiments = experimentList.map(([id]) => id);

async function startServer(server) {
  return new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => reject(new Error('Local server startup timeout')), 15000);
    server.once('error', reject);
    server.once('exit', code => reject(new Error('Local server exited: ' + code)));
    server.stdout.on('data', chunk => {
      output += chunk;
      const url = output.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (url) {
        clearTimeout(timer);
        resolve(url[0]);
      }
    });
  });
}

async function inspectEclipseLayout(page, lunar) {
  return page.evaluate(({ lunar, tolerance, edge, baseWidth }) => {
    const stage = document.querySelector('#stage').getBoundingClientRect();
    const heading = document.querySelector('#experimentTitle');
    const title = heading.getBoundingClientRect();
    const style = getComputedStyle(heading);
    const safetyInset = stage.width * edge / baseWidth;
    const problems = [];
    if (style.backgroundColor !== 'rgba(0, 0, 0, 0)' || style.backgroundImage !== 'none') {
      problems.push('标题存在背景');
    }
    const text = document.createRange();
    text.selectNodeContents(heading);
    const textLeft = text.getBoundingClientRect().left;
    if (Math.abs(textLeft - stage.left - safetyInset) > tolerance ||
        Math.abs(title.top - stage.top - safetyInset) > tolerance) {
      problems.push('标题文字未贴齐左上安全线');
    }
    const info = document.querySelector('#sweepReference').getBoundingClientRect();
    if (!lunar && (!info.width || Math.abs(info.left - textLeft) > tolerance || info.top < title.bottom)) {
      problems.push('信息按钮未对齐标题文字左侧');
    }
    const buttons = [...document.querySelectorAll('#observationCameras button')]
      .filter(button => button.getBoundingClientRect().width);
    const expected = lunar ? '侧视 / 正视' : '日食观察 / 侧视 / 正视';
    if (buttons.map(button => button.textContent.trim()).join(' / ') !== expected) {
      problems.push('视角文字选项缺失或顺序错误');
    }
    for (const button of buttons) {
      text.selectNodeContents(button);
      const label = text.getBoundingClientRect();
      const box = button.getBoundingClientRect();
      if (label.left < box.left || label.right > box.right ||
          label.top < box.top || label.bottom > box.bottom) {
        problems.push('视角文字超出按钮：' + button.textContent);
      }
    }
    return problems;
  }, { lunar, tolerance, edge: layoutPx.edge, baseWidth: designViewport.width });
}

async function main() {
  let server, browser;
  const samples = [], failures = [], coverage = [], errors = [], interactions = [], ruleChecks = [];
  const brandChecks = [];
  const strictPalette = process.argv.includes('--brand-colors');
  const scopeIndex = process.argv.indexOf('--page-scenarios');
  const scoped = scopeIndex >= 0;
  const selected = new Set();
  if (scoped) {
    const { selectPages } = require('./lint-new-pages.cjs');
    for (const file of selectPages(process.argv.slice(scopeIndex + 1))) {
      const match = file.match(/^experiments\/([^/]+)\//);
      if (match && (experiments.includes(match[1]) || match[1] === 'ui-controls-demo')) selected.add(match[1]);
    }
    if (!selected.size) {
      console.log('目标网页无已登记的实验专项场景。');
      return;
    }
  }
  const included = experiment => !scoped || selected.has(experiment);
  const preview = process.env.SEGMENTED_LINT_URL;
  if (strictPalette && preview) {
    throw new Error('lint:brand requires the eight default experiment entries. Unset SEGMENTED_LINT_URL.');
  }
  let activeCheck = 'starting the local server';
  try {
    let base = process.env.BASE_URL;
    if (!base && !preview) {
      server = spawn(process.env.PYTHON || 'python', ['tools/serve.py', '--port', '0'],
        { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] });
      base = await startServer(server);
    }
    const channel = process.env.BROWSER_CHANNEL;
    async function openExperiment(page, experiment) {
      page.setDefaultTimeout(12000);
      await page.goto(preview || base + '/experiments/' + experiment + '/');
      if (!preview && ['lunar-crater-height', 'earth-circumference', 'light-pollution'].includes(experiment)) {
        await page.waitForURL(url => url.pathname !== '/experiments/' + experiment + '/');
      }
      await page.evaluate(async () => { await document.fonts.ready; });
      if (!preview && experiment === 'lunar-crater-height') {
        await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--stage-scale') !== '');
      }
      if (!preview && stepperHosts[experiment]) {
        await page.locator(stepperHosts[experiment]).waitFor({ state: 'attached' });
      }
    }
    let page;
    async function collectButtonType(experiment, viewport, state) {
      const result = await inspectButtonType(page, experiment);
      if (result.buttons.length) ruleChecks.push({ rule: 'button-typography', experiment, viewport, state, ...result });
    }
    async function collectTooltips(experiment, viewport, state, required = false) {
      const tips = await inspectTooltips(page);
      if (required && !tips.length) ruleChecks.push({ rule: 'brand-tooltip', experiment, viewport, state, problems: [] });
      for (const tip of tips) {
        ruleChecks.push({ rule: 'brand-tooltip', experiment, viewport, state, ...tip });
      }
    }
    async function collect(experiment, viewport, state) {
      if (experiment === 'solar-lunar-eclipses') {
        const problems = await inspectEclipseLayout(page, state === 'lunar');
        ruleChecks.push({ rule: 'eclipse-observation-layout', experiment, viewport, state, problems });
      }
      ruleChecks.push({ rule: 'rounded-geometry', experiment, viewport, state, ...await inspectRoundedGeometry(page) });
      if (!preview) {
        await collectButtonType(experiment, viewport, state);
        brandChecks.push({ experiment, viewport, state, ...await inspectPalette(page, brandPages[experiment]) });
      }
      if (strictPalette) await collectTooltips(experiment, viewport, state);
      if (!preview && stepperHosts[experiment]) {
        const result = await inspectStepper(page, stepperHosts[experiment], viewport);
        if (result.visible || result.problems.length) {
          ruleChecks.push({ rule: 'brand-stepper', experiment, viewport, state, ...result });
        }
      }
      const groups = await measure(page);
      coverage.push({ experiment, viewport, state, controls: groups.length });
      for (const group of groups) {
        const row = { experiment, viewport, state, ...group };
        samples.push(row);
        const problems = segmentProblems(group, tolerance);
        if (problems.length) failures.push({ ...row, problems });
      }
    }
    async function inspectLights(experiment, viewport) {
      await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 90000 });
      const dimming = page.getByRole('button', { name: '调光', exact: true });
      await dimming.click();
      const dimmingPanel = page.locator('#global-dimming-panel');
      await dimmingPanel.waitFor({ state: 'visible' });
      await collect(experiment, viewport, '全局调光');
      await dimming.click();
      await dimmingPanel.waitFor({ state: 'hidden' });
      const markerIds = await page.evaluate(() => lightingUI.items().map(item => item.id));
      for (const id of markerIds) {
        await page.evaluate(() => lightingUI.close());
        await page.locator('.marker[data-id="' + id + '"]').click();
        await collect(experiment, viewport, id);
        const endRadios = page.locator('aside .lighting-step-bar input[type=radio]:visible');
        if (await endRadios.count() > 1) {
          await endRadios.first().check();
          await collect(experiment, viewport, id + ' / first');
          await endRadios.last().check();
          await collect(experiment, viewport, id + ' / last');
        }
        const detail = page.locator('#detail');
        if (await detail.isVisible()) {
          await detail.click();
          await collect(experiment, viewport, id + ' / alternate');
        }
      }
    }
    const sizes = preview ? [designViewport] : viewports;
    for (const viewport of sizes) {
      const { width } = viewport;

      for (const experiment of preview ? ['light-pollution'] : experiments.filter(included)) {
        console.log('[layout]', experiment, viewport.width + '×' + viewport.height);
        // Closing a page releases its context. Restart Chromium as well so
        // WebGL renderer and GPU processes cannot accumulate across experiments.
        activeCheck = `${experiment} ${width} launching Chromium (${channel || 'Playwright default'})`;
        browser = await chromium.launch(channel ? { channel } : {});
        activeCheck = `${experiment} ${width} layout`;
        page = await browser.newPage({ reducedMotion: 'reduce', viewport });
        try {
          await openExperiment(page, experiment);
          await collect(experiment, viewport, '入口');
          await acknowledgeSpotlight(page);
          if (experiment === 'light-pollution') await inspectLights(experiment, viewport);
          if (experiment === 'foucault-pendulum') {
            await clickFoucaultCity(page, 'singapore');
            await collect(experiment, viewport, '已选新加坡，仍在第 1 步');
            await page.locator('#paramButton').click();
            await collect(experiment, viewport, '参数');
          }
          if (experiment === 'newton-telescope') {
            const stepper = page.locator('.newton-stepper');
            for (const [id, label] of [['mirrors', '镜片认识'], ['assembly', '望远镜组装'], ['observation', '天体观测']]) {
              const step = stepper.locator(`[data-step="${id}"]`);
              if (id !== 'mirrors') await step.click();
              await step.and(stepper.locator('[aria-current="step"]')).waitFor();
              await page.locator('.newton-objective[open] .newton-objective__confirm').click();
              await page.locator('.newton-objective[open]').waitFor({ state: 'hidden' });
              if (id === 'mirrors') {
                await page.locator('.operation-spotlight[open] .newton-install-gesture').waitFor();
              }
              await collect(experiment, viewport, label);
              await acknowledgeSpotlight(page);
            }
          }
          if (experiment === 'solar-lunar-eclipses') {
            for (const kind of ['annular', 'lunar']) {
              await page.locator('[data-event=' + kind + ']').click();
              await collect(experiment, viewport, kind);
            }
          }
          if (experiment === 'rocket-launch') {
            const chapters = page.locator('#chapters [role=button]');
            // The first chapter has no substeps. Each subsequent lesson
            // rebuilds both the upper-right link and the current page actions.
            for (let index = 1; index < await chapters.count(); index++) {
              await acknowledgeSpotlight(page);
              await chapters.nth(index).click();
              const steps = page.locator('#steps button');
              for (const step of await steps.all()) {
                await acknowledgeSpotlight(page);
                await step.click();
                const state = await step.textContent();
                await collectButtonType(experiment, viewport, state);
              }
            }
            await collect(experiment, viewport, '部件认识');
          }
          if (experiment === 'meteor-impact') {
            await page.locator('#start').click({timeout: 30000});
            for (const label of ['陨石大小', '实验 1', '小 20 m', '实验 2', '大 300 m']) {
              await page.getByRole('button', {name: label, exact: true}).click();
            }
            const observations = page.locator('#observations');
            const fire = page.locator('#fire');
            const observe = async () => {
              await observations.waitFor({ state: 'hidden' });
              await fire.click();
              await page.locator('#left .observed-result').waitFor({ state: 'visible', timeout: 30000 });
              await fire.waitFor({ state: 'hidden' });
            };
            await observe();
            await collect(experiment, viewport, '撞击结果');
            await page.locator('#retry').click();
            await observe();
            await page.getByRole('button', { name: '继续实验', exact: true }).click();
            await page.locator('#story[data-stage="factors"] #factors').waitFor({ state: 'visible' });
            await page.locator('#factors').getByRole('button', { name: '陨石大小', exact: true }).waitFor({ state: 'visible' });
            await page.locator('#observations').waitFor({ state: 'hidden' });
            await collect(experiment, viewport, '继续实验 → 选择研究因素');
          }
          if (experiment === 'lunar-crater-height') {
            await page.locator('#lightPanel [data-nudge="5"]').click();
            await page.locator('#confirmLight').click();
            await collect(experiment, viewport, '辅助轮廓');
            await acknowledgeSpotlight(page);
          }
        } catch (error) {
          if (!browser.isConnected()) throw error;
          errors.push({ experiment, viewport, message: error.message });
        } finally {
          await page.close();
        }
        activeCheck = `${experiment} ${width} interaction states`;
        const interactionPage = await browser.newPage({ viewport });
        try {
          await openExperiment(interactionPage, experiment);
          await inspectInteraction(interactionPage, experiment, viewport, tolerance, interactions, ruleChecks);
        } catch (error) {
          if (!browser.isConnected()) throw error;
          errors.push({ experiment, viewport, rule: 'interaction-states', message: error.message });
        } finally {
          await interactionPage.close();
        }
        await browser.close();
        browser = undefined;
      }
      if (strictPalette && included('ui-controls-demo')) {
        const demo = 'ui-controls-demo';
        activeCheck = `${demo} ${width} operation tooltip`;
        browser = await chromium.launch(channel ? { channel } : {});
        page = await browser.newPage({ reducedMotion: 'reduce', viewport });
        try {
          await openExperiment(page, demo);
          const trigger = page.locator('#show-operation-tip');
          await trigger.click();
          await page.locator('dialog.operation-spotlight[open]').waitFor();
          await collectTooltips(demo, viewport, '遮罩操作提示');
          await acknowledgeSpotlight(page);
          await trigger.click();
          await page.locator('.experiment-operation-tip:visible').waitFor();
          await collectTooltips(demo, viewport, '轻量操作提示');
        } catch (error) {
          if (!browser.isConnected()) throw error;
          errors.push({ experiment: demo, viewport, rule: 'brand-tooltip', message: error.message });
        } finally {
          await page.close();
          await browser.close();
          browser = undefined;
        }
      }
    }
  } catch (error) {
    const hint = browser && !browser.isConnected()
      ? ' Chromium disconnected. Rerun with DEBUG=pw:browser for browser process logs.' : '';
    throw new Error(`Layout checks stopped at ${activeCheck}.${hint}`, { cause: error });
  } finally {
    try {
      await browser?.close();
    } finally {
      server?.kill();
    }
  }
  if (!preview) {
    for (const [id, rule] of Object.entries(ruleCatalog)) {
      if (!rule.reportRule || (rule.brandOnly && !strictPalette)) continue;
      const targets = rule.experiments === 'all' ? experiments : rule.experiments;
      for (const experiment of targets.filter(included)) {
        for (const viewport of viewports) {
          const recorded = ruleChecks.some(check => check.rule === rule.reportRule &&
            check.experiment === experiment && check.viewport.width === viewport.width &&
            check.viewport.height === viewport.height && (!rule.requireVisible || check.visible));
          if (!recorded) errors.push({ experiment, viewport, rule: id, message: 'Missing coverage for ' + rule.reportRule });
        }
      }
    }
  }
  const report = { rule: 'segmented-control-geometry', toleranceCssPx: tolerance,
    coverage, samples, failures, interactions, ruleChecks, brandChecks, errors };
  const directory = resolve(root, 'artifacts');
  mkdirSync(directory, { recursive: true });
  const file = resolve(directory, scoped ? 'segmented-layout-pages.json' :
    preview ? 'segmented-layout-preview.json' : 'segmented-layout.json');
  writeFileSync(file, JSON.stringify(report, null, 2) + '\n');
  for (const finding of failures) {
    console.error(finding.experiment, finding.viewport.width, finding.state, finding.name,
      finding.problems.join(', '), 'left=' + finding.left.toFixed(2), 'right=' + finding.right.toFixed(2));
  }
  const ruleFailures = ruleChecks.filter(check => check.problems.length);
  for (const check of ruleFailures) {
    console.error(check.experiment, check.viewport.width, check.rule, check.state, check.problems.join('；'));
  }
  let anchorViolations = 0;
  for (const run of interactions) {
    for (const finding of run.violations) {
      anchorViolations++;
      console.error(run.experiment, run.viewport.width, run.name, finding.phase, finding.scope,
        finding.anchor, finding.dimension, finding.delta.toFixed(2) + ' CSS px');
    }
  }
  for (const error of errors) console.error(error.experiment, error.viewport.width, error.message);
  const paletteFailures = brandChecks.flatMap(({ experiment, state, failures }) => failures.map(issue => ({ experiment, state, ...issue })));
  const colorMismatches = brandChecks.flatMap(({ experiment, state, mismatches }) => mismatches.map(issue => ({ experiment, state, ...issue })));
  const distinctMismatches = new Map(colorMismatches.map(issue => [JSON.stringify(issue), issue]));
  for (const issue of paletteFailures) console.error('brand-palette:', JSON.stringify(issue));
  if (strictPalette) {
    for (const issue of distinctMismatches.values()) console.error('brand-control-color:', JSON.stringify(issue));
  }
  console.log(brandChecks.length + ' palette samples, ' + paletteFailures.length + ' token violations, ' +
    distinctMismatches.size + ' distinct control color findings (see brandChecks in report).');
  console.log(samples.length + ' controls measured, ' + interactions.length + ' interaction runs, ' +
    failures.length + ' layout violations, ' + anchorViolations + ' anchor violations, ' +
    ruleChecks.length + ' page rule checks, ' + ruleFailures.length + ' failed, ' +
    errors.length + ' errors. ' + file);
  // Some individual pages have no horizontal segmented controls. Coverage of
  // each selected experiment's registered rules is verified above per viewport.
  if (failures.length || anchorViolations || ruleFailures.length || errors.length || (!scoped && !samples.length) || paletteFailures.length || (strictPalette && distinctMismatches.size)) process.exitCode = 1;
}
main().catch(error => { console.error(error); process.exitCode = 1; });
