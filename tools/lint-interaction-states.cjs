const assert = require('node:assert/strict');
const { checkRecovery, inspectPageRules } = require('./lint-page-rules.cjs');
const { inspectTooltips, acknowledgeSpotlight } = require('./lint-brand-tooltip.cjs');
const boxDimensions = ['x', 'y', 'width', 'height'];

function coordinate(box, dimension) {
  if (dimension === 'right') return box.x + box.width;
  if (dimension === 'bottom') return box.y + box.height;
  return box[dimension];
}

// Register the controls and observable endpoints here. The runner owns the
// sequence, geometry comparison, and reporting for every experiment.
const scenarios = {
  'foucault-pendulum': async page => {
    const trigger = page.locator('#paramButton');
    const dialog = page.locator('#parameterDialog');
    await page.locator('.city[data-id=shanghai]').click();
    return {
      name: '单摆参数开合', anchors: [trigger],
      forward: () => trigger.click(), back: () => page.keyboard.press('Escape'),
      a: () => dialog.waitFor({ state: 'hidden' }),
      b: () => dialog.waitFor({ state: 'visible' })
    };
  },
  'lunar-crater-height': async (page, record) => {
    const forward = page.locator('#confirmLight');
    const back = page.locator('#previousStep');
    await page.locator('#lightPanel [data-nudge="5"]').click();
    return {
      name: '光照与辅助轮廓往返',
      anchors: [
        ...['light', 'start', 'measure', 'height'].map(step =>
          page.locator(`.measurement-steps [data-step="${step}"]`)),
        page.locator('#confirmLight:visible, #start:visible')
      ],
      forward: async () => {
        await checkLunarInlineEditor(page, 'angle', record);
        await forward.click();
        await page.locator('#rimRadius').waitFor();
        await inspectAndAcknowledgeSpotlight(page, 'rimRadius', record);
        await checkLunarInlineEditor(page, 'rimRadius', record);
      }, back: () => back.click(),
      a: () => forward.waitFor({ state: 'visible' }),
      b: () => page.locator('#start').waitFor({ state: 'visible' })
    };
  },
  'meteor-impact': async page => {
    await page.locator('#start').click({ timeout: 30000 });
    for (const name of ['陨石大小', '实验 1', '小 20 m', '实验 2', '大 300 m']) {
      await page.getByRole('button', { name, exact: true }).click();
    }
    const nodes = page.locator('.story-stage-progress li');
    const steps = ['factors', 'settings', 'observe'].map(step =>
      nodes.and(page.locator(`[data-step="${step}"]`)));
    return {
      name: '实验进度节点与阶段返回',
      anchors: steps.flatMap(step => [step, step.locator('b')]),
      forward: () => page.locator('#fire').click(),
      back: () => nodes.and(page.locator('[data-step="settings"]')).click(),
      a: () => page.locator('#story[data-stage="settings"] #fire:enabled').waitFor(),
      b: () => page.locator('#story[data-stage="observe"] #result-views').waitFor()
    };
  },
  'earth-circumference': async page => {
    const tabs = page.getByRole('tablist', { name: '主视图模式' });
    const orbit = tabs.getByRole('tab', { name: '公转观测', exact: true });
    const earth = tabs.getByRole('tab', { name: '自转观测', exact: true });
    await orbit.click();
    return {
      name: '公转与自转观测往返', anchors: [orbit, earth],
      forward: () => earth.click(), back: () => orbit.click(),
      a: () => page.locator('#stage[data-view-mode="orbit"]').waitFor(),
      b: () => page.locator('#stage[data-view-mode="earth"]').waitFor()
    };
  },
  'light-pollution': async page => {
    await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 90000 });
    const trigger = page.getByRole('button', { name: '调光', exact: true });
    const panel = page.locator('#global-dimming-panel');
    return {
      name: '全局调光开合', anchors: [trigger],
      forward: () => trigger.click(), back: () => trigger.click(),
      a: () => panel.waitFor({ state: 'hidden' }),
      b: () => panel.getByRole('group', { name: '照明档位' }).waitFor()
    };
  },
  'solar-lunar-eclipses': async page => {
    await page.locator('[data-event=lunar]').click();
    const oblique = page.locator('#observationOblique');
    const level = page.locator('#observationSide');
    const settled = camera => page.locator(
      `#scene[data-observation-camera="${camera}"][data-camera-transition="false"]`).waitFor();
    await oblique.click();
    await settled('oblique');
    return {
      name: '月食侧视与正视往返', anchors: [page.locator('#observationCameras'), oblique, level],
      forward: () => level.click(), back: () => oblique.click(),
      a: () => settled('oblique'), b: () => settled('level'),
      inFlight: () => page.locator('#scene[data-camera-transition="true"]').waitFor(),
      verifyNoLateReturn: () => page.waitForFunction(async () => {
        const scene = document.querySelector('#scene');
        const end = performance.now() + 1600;
        while (performance.now() < end) {
          if (scene.dataset.observationCamera !== 'oblique' || scene.dataset.cameraTransition !== 'false') {
            throw Error('旧镜头转场在返回后重新生效');
          }
          await new Promise(requestAnimationFrame);
        }
        return true;
      })
    };
  },
  'newton-telescope': async page => {
    const stepper = page.locator('.newton-stepper');
    const button = id => stepper.locator(`[data-step="${id}"]`);
    const objective = page.locator('.newton-objective[open]');
    const confirm = objective.locator('.newton-objective__confirm');
    const current = id => button(id).and(stepper.locator('[aria-current="step"]')).waitFor();
    const dismissObjective = async () => {
      await confirm.click();
      await objective.waitFor({ state: 'hidden' });
      await page.locator('#course-progress').evaluate(async node => {
        await Promise.all(node.getAnimations().map(animation => animation.finished));
      });
    };
    await dismissObjective();
    await page.locator('.operation-spotlight[open] .newton-install-gesture').waitFor();
    const enter = async id => {
      await button(id).click();
      await current(id);
      await dismissObjective();
    };
    return {
      name: '实验进度节点往返',
      anchors: ['mirrors', 'assembly', 'observation'].map(button),
      forward: () => enter('observation'), back: () => enter('mirrors'),
      a: () => current('mirrors'), b: () => current('observation')
    };
  },
  'rocket-launch': async page => {
    await page.locator('#chapters > button').filter({ hasText: '速度与轨道' }).click();
    const steps = page.locator('#steps');
    const cannon = steps.locator('button').filter({ hasText: '高山大炮' });
    const vertical = steps.locator('button').filter({ hasText: '垂直发射' });
    return {
      name: '速度与轨道子页往返', anchors: [cannon, vertical],
      forward: () => vertical.click(), back: () => cannon.click(),
      a: () => cannon.and(steps.locator('[aria-current=step]')).waitFor(),
      b: () => vertical.and(steps.locator('[aria-current=step]')).waitFor()
    };
  }
};

const additionalScenarios = {
  'lunar-crater-height': [
    async page => {
      const outline = page.locator('#start');
      const back = page.locator('#previousStep');
      const currentStep = step => page.locator(`.measurement-steps [data-step="${step}"][aria-current="step"]`).waitFor();
      const selectPeak = () => page.getByRole('button', { name: '选择右侧山峰 A', exact: true }).first().click();
      return {
        name: '环形山主副按钮跨阶段点击区',
        anchors: [page.locator('#start:visible, #height:visible'), back],
        a: () => currentStep('start'),
        b: async () => {
          await currentStep('height');
          await page.locator('#height').click({ trial: true });
        },
        forward: async confirm => {
          await outline.click();
          await confirm('measure', () => currentStep('measure'), '选点前');
          await selectPeak();
        },
        back: async confirm => {
          await back.click();
          await confirm('measure', () => currentStep('measure'), '返回选点');
          await back.click();
        }
      };
    },
    async page => {
      // The preceding scenario ends with a peak selected.
      const manual=page.locator('#manualCalculation');
      const calculator=page.locator('#manualEntry[data-tip-side=right]');
      const automaticValue=page.locator('#sunOverlay [data-measure-label="height"] tspan');
      await page.locator('#height').click();
      await page.waitForFunction(()=>document.querySelector('.view.side').dataset.measurePhase==='done');
      return {
        name:'手动数格打开、取消与重新进入',
        anchors:[manual,page.locator('#previousStep'),page.locator('#height')],
        forward:()=>manual.click(),back:()=>page.locator('#manualCancel').click(),
        a:async ()=>{
          await calculator.waitFor({state:'hidden'});
          await automaticValue.waitFor({state:'visible'});
        },
        b:async ()=>{
          await calculator.waitFor({state:'visible'});
          await page.locator('#lunarManualGrid').waitFor({state:'visible'});
          const peak=page.locator('#lunarBoundaryPicker [data-point="0"] circle').first();
          const [anchor, panel]=await Promise.all([peak.boundingBox(), calculator.boundingBox()]);
          assert.ok(panel.x>=anchor.x+anchor.width);
          assert.ok(Math.abs(panel.y+panel.height/2-anchor.y-anchor.height/2)<=1);
          await automaticValue.waitFor({state:'hidden'});
          assert.equal(await calculator.locator('#manualLength').inputValue(),'');
        }
      };
    }
  ],
  'solar-lunar-eclipses': [
    async page => {
      const solar = page.locator('#solarCategory');
      const lunar = page.locator('[data-event=lunar]');
      const disclosure = page.locator('.eclipse-event-disclosure');
      const settled = expanded => async () => {
        await solar.and(page.locator(`[aria-expanded="${expanded}"]`)).waitFor();
        await disclosure.evaluate(async node => {
          await Promise.all(node.getAnimations().map(animation => animation.finished));
        });
      };
      await solar.click();
      return {
        name: '食象类别折叠锚点',
        anchors: [page.locator('#observationModes'), lunar],
        fixedAnchors: [['right', 'y']],
        forward: () => lunar.click(), back: () => solar.click(),
        a: settled(true), b: settled(false)
      };
    },
    async page => {
      await page.locator('#solarCategory').click();
      await page.locator('#solarCategory[aria-expanded="true"]').waitFor();
      await page.locator('.eclipse-event-disclosure').evaluate(async node => {
        await Promise.all(node.getAnimations().map(animation => animation.finished));
      });
      const toggle = page.locator('#whatIfToggle');
      const cameras = page.locator('#observationCameras');
      const moon = page.locator('#moonHandle');
      const left = page.locator('#moonLeft');
      const right = page.locator('#moonRight');
      const observerTabs = page.locator('#observerCandidates');
      const aperture = page.locator('#observer .observation-aperture');
      const cameraSettled = camera => page.locator(
        `#scene[data-observation-camera="${camera}"][data-camera-transition="false"]`).waitFor();
      const layout = async active => {
        const bounds = await page.locator('#stage').boundingBox();
        const button = await toggle.boundingBox();
        const window = await aperture.boundingBox();
        const scale = bounds.width / 1920;
        const aligned = [
          window.x - bounds.x, bounds.y + bounds.height - window.y - window.height,
          bounds.x + bounds.width - button.x - button.width, button.y - bounds.y
        ].every(gap => Math.abs(gap - 48 * scale) <= 1);
        if (!aligned || await page.locator('.observer-caption').count()) {
          throw Error('if 按钮或地面圆窗未对齐安全线，或仍显示食相说明');
        }
        if (active) {
          const [moonBox, leftBox, rightBox] = await Promise.all(
            [moon, left, right].map(control => control.boundingBox())
          );
          if (!moonBox || !leftBox || !rightBox ||
              leftBox.x + leftBox.width >= moonBox.x || rightBox.x <= moonBox.x + moonBox.width ||
              leftBox.x < bounds.x || rightBox.x + rightBox.width > bounds.x + bounds.width ||
              [leftBox, rightBox].some(box => Math.abs(box.y + box.height / 2 - moonBox.y - moonBox.height / 2) > 1)) {
            throw Error('月球移动按钮未在月球两侧对齐，或超出舞台');
          }
          if (await observerTabs.isVisible() || await observerTabs.getByRole('button').count() ||
              await page.locator('#scene').getAttribute('data-observer-candidates') !== '[]' ||
              await page.locator('#scene').getAttribute('data-selected-marker') !== '') {
            throw Error('假想模式仍显示选点控件或地球标记');
          }
          return;
        }
        const tabs = await observerTabs.boundingBox();
        const options = await observerTabs.getByRole('button').allTextContents();
        if (!tabs || tabs.x <= window.x + window.width ||
            Math.abs(tabs.y + tabs.height / 2 - window.y - window.height / 2) > 1 ||
            options.join('') !== 'ABC' ||
            await observerTabs.locator('[aria-pressed="true"]').innerText() !== 'B') {
          throw Error('地面视窗的选点位置、顺序或恢复状态不符合要求');
        }
      };
      await observerTabs.getByRole('button', { name: '选择观察点 B', exact: true }).click();
      let returnCamera = 'oblique';
      await cameras.locator('#observationOblique').click();
      await cameraSettled(returnCamera);
      const settled = active => () => page.waitForFunction(active => {
        const stage = document.querySelector('#stage');
        const controls = [...stage.querySelectorAll('[data-hide-in-what-if]')];
        return stage.dataset.whatIf === String(active) &&
          getComputedStyle(document.querySelector('#whatIfFrame')).opacity === (active ? '1' : '0') &&
          controls.every(node => node.inert === active) &&
          (active ? controls.every(node => getComputedStyle(node).visibility === 'hidden') :
            getComputedStyle(document.querySelector('#experimentTitle')).visibility === 'visible' &&
            document.querySelector('#moonControl').hidden &&
            document.querySelector('#moonHandle').getAttribute('aria-valuenow') === '100');
      }, active);
      return {
        name: '假想模式显隐、月球移动与按钮锚点',
        anchors: [toggle, aperture],
        forward: () => toggle.click(),
        back: async () => {
          if (await page.locator('#stage').getAttribute('data-what-if-phase') === 'ready') {
            await left.click();
            await page.locator('#moonControl:not([data-moving])').waitFor();
            assert.equal(await moon.getAttribute('aria-valuenow'), '103');
            await right.click();
            await page.locator('#moonControl:not([data-moving])').waitFor();
            assert.equal(await moon.getAttribute('aria-valuenow'), '100');
            await left.click();
          }
          await toggle.click();
          await settled(false)();
          await cameraSettled(returnCamera);
          returnCamera = returnCamera === 'oblique' ? 'solar' : 'oblique';
          await cameras.locator(returnCamera === 'oblique' ? '#observationOblique' : '#observationSolar').click();
          await cameraSettled(returnCamera);
        },
        a: async () => { await settled(false)(); await cameraSettled(returnCamera); await layout(false); },
        b: async () => {
          await settled(true)();
          await cameraSettled('level');
          const info = page.getByRole('dialog', { name: '两个 400 倍' });
          await info.waitFor();
          assert.equal(await moon.isVisible(), false);
          assert.equal(await page.getByRole('button', { name: '我知道了' }).isVisible(), false);
          await info.getByRole('button', { name: '关闭说明' }).click();
          assert.equal(await page.locator('#moonControl').getAttribute('data-selected'), 'false');
          assert.equal(await moon.getAttribute('aria-valuenow'), '100');
          await layout(true);
        },
        inFlight: () => toggle.and(page.locator('[aria-pressed="true"]')).waitFor(),
        verifyNoLateReturn: async () => {
          await page.locator('#whatIfNote').waitFor({ state: 'hidden' });
          await settled(false)();
        }
      };
    }
  ],
  'rocket-launch': async (page, record) => {
    const cannon = page.locator('#steps button').filter({ hasText: '高山大炮' });
    await cannon.click();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const fire = page.locator('#velocity-fire');
    const pause = page.locator('#velocity-pause');
    const adjust = page.locator('#velocity-adjust');
    const speed = page.locator('#velocity-speed');
    const initialSpeed = await speed.inputValue();
    const playback = page.locator('#app.orbit-playing');
    const playing = () => playback.waitFor();
    return {
      name: '高山大炮暂停锚点与播放往返', anchors: [pause],
      forward: async confirm => {
        await fire.click();
        await playing();
        await pause.click();
        await confirm('paused', () => pause.getByText('继续', { exact: true }).waitFor(), 'B / paused');
        await pause.click();
      },
      back: async confirm => {
        await confirm('complete', () => adjust.waitFor({ timeout: 45000 }), 'B / complete');
        await adjust.click();
        await checkRecovery(record, {
          state: '高山大炮 / 返回调速',
          expected: { speed: initialSpeed, speedVisible: true, speedEnabled: true, canStart: true,
            startLabel: '开始', pauseEnabled: false, adjustVisible: false, playing: false },
          read: async () => ({
            speed: await speed.inputValue(), speedVisible: await speed.isVisible(),
            speedEnabled: await speed.isEnabled(), canStart: await fire.isEnabled() && await fire.isVisible(),
            startLabel: await fire.innerText(), pauseEnabled: await pause.isEnabled(),
            adjustVisible: await adjust.isVisible(), playing: await playback.isVisible()
          })
        });
      },
      a: () => page.locator('#velocity-speed').waitFor(),
      b: playing
    };
  }
};

async function checkLunarInlineEditor(page, id, record) {
  const slider = page.locator('#' + id);
  const editor = page.locator('#' + id + 'Number');
  const bar = slider.locator('..');
  const box = async () => JSON.stringify(await bar.boundingBox());
  const expected = { value: await slider.inputValue(), box: await box(), editing: false };
  for (let attempt = 0; attempt < 2; attempt++) {
    await slider.dblclick();
    await checkRecovery(record, {
      state: id + ' / 双击输入',
      expected: { ...expected, editing: true },
      read: async () => ({ value: await editor.inputValue(), box: await box(), editing: await editor.isVisible() })
    });
    await editor.press('Escape');
    await checkRecovery(record, {
      state: id + ' / 取消输入',
      expected,
      read: async () => ({ value: await slider.inputValue(), box: await box(), editing: await editor.isVisible() })
    });
  }
}

async function measure(anchors) {
  return Promise.all(anchors.map(async anchor => {
    const locator = anchor.expandedWith ? anchor.locator : anchor;
    const box = await locator.boundingBox();
    assert(box?.width > 0 && box.height > 0, `固定控件缺失或不可见: ${locator}`);
    const expanded = await anchor.expandedWith?.boundingBox();
    if (!expanded) return box;
    const x = Math.min(box.x, expanded.x);
    const y = Math.min(box.y, expanded.y);
    return {
      x, y,
      width: Math.max(coordinate(box, 'right'), coordinate(expanded, 'right')) - x,
      height: Math.max(coordinate(box, 'bottom'), coordinate(expanded, 'bottom')) - y
    };
  }));
}

async function inspectScenario(prepare, page, experiment, viewport, tolerance, report, record) {
  const run = { experiment, viewport, phases: [], violations: [] };
  report.push(run);
  const scenario = await prepare(page, record);
  run.name = scenario.name;
  let baseline;
  const stateBaselines = new Map();
  async function confirm(state, wait, phase = state) {
    await wait();
    await inspectAndAcknowledgeSpotlight(page, phase, record);
    const boxes = await measure(scenario.anchors);
    run.phases.push({ phase, state, boxes });
    baseline ??= boxes;
    const previous = stateBaselines.get(state);
    if (!previous) stateBaselines.set(state, boxes);
    for (const [index, box] of boxes.entries()) {
      const fixed = scenario.fixedAnchors?.[index];
      const comparisons = [{
        scope: 'cross-state', reference: baseline[index], dimensions: fixed ?? boxDimensions
      }];
      if (fixed && previous) {
        comparisons.push({ scope: 'same-state', reference: previous[index], dimensions: boxDimensions });
      }
      for (const { scope, reference, dimensions } of comparisons) {
        for (const dimension of dimensions) {
          const delta = coordinate(box, dimension) - coordinate(reference, dimension);
          if (Math.abs(delta) > tolerance) {
            const anchor = scenario.anchors[index];
            const label = anchor.expandedWith ? `${anchor.locator} + ${anchor.expandedWith}` : String(anchor);
            run.violations.push({ phase, state, scope, anchor: label, dimension, delta });
          }
        }
      }
    }
  }
  await confirm('A', scenario.a);
  await scenario.forward(confirm);
  await confirm('B', scenario.b);
  await scenario.back(confirm);
  await confirm('A', scenario.a, 'A / return');
  await scenario.forward(confirm);
  await confirm('B', scenario.b, 'B / reenter');
  if (scenario.inFlight) {
    await scenario.back();
    await scenario.a();
    await scenario.forward();
    await scenario.inFlight();
    await scenario.back();
    await confirm('A', scenario.a, 'A / interrupt');
    await scenario.verifyNoLateReturn();
  }
}

async function inspectAndAcknowledgeSpotlight(page, state, record) {
  if (!await page.locator('dialog.operation-spotlight[open]').count()) return;
  for (const row of await inspectTooltips(page)) {
    if (row.kind === 'spotlight') record({ rule: 'brand-tooltip', state, ...row });
  }
  await acknowledgeSpotlight(page);
}

async function inspectInteraction(page, experiment, viewport, tolerance, report, ruleChecks = []) {
  const record = check => ruleChecks.push({ experiment, viewport, ...check });
  await inspectAndAcknowledgeSpotlight(page, '入口', record);
  await inspectScenario(scenarios[experiment], page, experiment, viewport, tolerance, report, record);
  for (const prepare of [].concat(additionalScenarios[experiment] ?? [])) {
    await inspectScenario(prepare, page, experiment, viewport, tolerance, report, record);
  }
  await inspectPageRules(page, experiment, tolerance, record);
}

module.exports = { inspectInteraction };
