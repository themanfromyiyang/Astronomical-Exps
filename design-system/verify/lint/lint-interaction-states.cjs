const { designViewport, layoutPx } = require('../../spec/standards.json');
const assert = require('node:assert/strict');
const { checkButtonTextPadding, checkRecovery, clickFoucaultCity, inspectPageRules } = require('./lint-page-rules.cjs');
const { inspectTooltips, acknowledgeSpotlight, checkNewtonMountTooltips } = require('./lint-brand-tooltip.cjs');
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
    await clickFoucaultCity(page, 'shanghai');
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
    const history = page.getByRole('button', { name: '实验记录', exact: true });
    const checkFooter = async (panel, actions) => {
      const controls = page.locator(`${panel} :is(.lunar-stepped-bar, [data-nudge])`).or(actions);
      const baseline = coordinate(await history.boundingBox(), 'bottom');
      for (const control of await controls.all()) {
        const box = await control.boundingBox();
        const label = await control.getAttribute('aria-label') || await control.getAttribute('id') || await control.innerText();
        assert.ok(box && Math.abs(coordinate(box, 'bottom') - baseline) <= 1,
          `${panel}: “${label}” must align its bottom edge with the experiment records button`);
      }
    };
    await page.locator('#lightPanel [data-nudge="5"]').click();
    return {
      name: '光照与辅助轮廓往返',
      anchors: [
        ...['light', 'start', 'measure', 'height'].map(step =>
          page.locator(`.measurement-steps [data-step="${step}"]`)),
        page.locator('#confirmLight:visible, #start:visible'),
        history
      ],
      forward: async () => {
        await checkLunarInlineEditor(page, 'angle', record);
        await forward.click();
        await page.locator('#rimRadius').waitFor();
        await inspectAndAcknowledgeSpotlight(page, 'rimRadius', record);
        await checkLunarInlineEditor(page, 'rimRadius', record);
      }, back: () => back.click(),
      a: async () => {
        await forward.waitFor({ state: 'visible' });
        await checkFooter('#lightPanel', forward);
      },
      b: async () => {
        const confirmOutline = page.locator('#start');
        await confirmOutline.waitFor({ state: 'visible' });
        await checkFooter('#rimPanel', confirmOutline.or(back));
      }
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
      back: async () => {
        await page.locator('#space-split').waitFor({ state: 'hidden' });
        await nodes.and(page.locator('[data-step="settings"]')).click();
        await page.locator('#observations').waitFor({ state: 'hidden' });
      },
      a: () => page.locator('#story[data-stage="settings"] #fire:enabled').waitFor(),
      b: () => page.locator('#story[data-stage="observe"] #result-views').waitFor()
    };
  },
  'earth-circumference': async page => {
    const tabs = page.getByRole('tablist', { name: '主视图模式' });
    const orbit = tabs.getByRole('tab', { name: '公转观测', exact: true });
    const earth = tabs.getByRole('tab', { name: '自转观测', exact: true });
    const title = page.locator('.experiment-heading');
    const progress = page.locator('.astro-stage-progress');
    const orbitViewport = page.locator('.orbit-viewport');
    const date = orbitViewport.locator('.orbit-current-date');
    const longitude = page.getByRole('group', { name: '经度步进' });
    let firstLongitudeBox;
    async function checkLayout(mode) {
      const stage = page.locator(`#stage[data-view-mode="${mode}"]`);
      await stage.waitFor();
      await date.evaluate(node => Promise.all(node.getAnimations().map(animation => animation.finished)));
      const frame = await stage.boundingBox();
      const scale = frame.width / designViewport.width;
      const edge = layoutPx.edge * scale;
      const height = layoutPx['action-height'] * scale;
      const [titleBox, progressBox, dateBox, tabsBox, orbitBox, earthBox] =
        await Promise.all([title, progress, date, tabs, orbit, earth].map(item => item.boundingBox()));
      function aligned(actual, expected, label) {
        assert.ok(Math.abs(actual - expected) <= 1, `${label}: ${actual} vs ${expected}`);
      }
      for (const box of [titleBox, progressBox])
        aligned(box.y - frame.y, edge, 'First-step top inset');
      aligned(titleBox.x - frame.x, edge, 'Title left inset');
      aligned(frame.x + frame.width - progressBox.x - progressBox.width, edge, 'Progress right inset');
      const insets = await orbitViewport.evaluate(node => {
        const style = getComputedStyle(node);
        return ['--orbit-left', '--orbit-right', '--orbit-top', '--orbit-bottom']
          .map(name => parseFloat(style.getPropertyValue(name)));
      });
      const [left, right, top, bottom] = insets.map(value => value * frame.width / 1600);
      aligned(dateBox.x + dateBox.width / 2, frame.x + (frame.width + left - right) / 2, 'Date centered in orbit viewport');
      aligned(frame.y + frame.height - dateBox.y - dateBox.height - bottom, 24 * frame.width / 1600, 'Date viewport bottom inset');
      assert.ok(dateBox.y >= frame.y + top);
      aligned(dateBox.height, height, 'Date badge height');
      aligned(frame.x + frame.width - tabsBox.x - tabsBox.width, edge, 'Footer right inset');
      aligned(frame.y + frame.height - tabsBox.y - tabsBox.height, edge, 'Footer bottom inset');
      for (const box of [orbitBox, earthBox]) {
        aligned(box.height, height, 'View tab height');
        aligned(box.width, height, 'View tab width');
      }
      if (mode === 'earth') {
        const box = await longitude.boundingBox();
        aligned(box.y + box.height, tabsBox.y + tabsBox.height, 'Longitude and outer tab bottom');
        aligned(box.height, orbitBox.height, 'Longitude and view tab height');
        const longitudeStyles = await longitude.evaluate(node => ({
          grain: Boolean(node.querySelector('.meridian-grain, [filter]')),
          background: getComputedStyle(node).backgroundColor,
          items: Array.from(node.children, child => {
            const { width, height } = child.getBoundingClientRect();
            const style = getComputedStyle(child);
            return { width, height, button: child.matches('button'),
              radius: style.borderTopLeftRadius, border: style.borderTopWidth,
              step: child.matches('[data-longitude-step]'), fontSize: parseFloat(style.fontSize),
              backgroundImage: style.backgroundImage };
          })
        }));
        assert.equal(longitudeStyles.grain, false);
        assert.equal(longitudeStyles.background, 'rgba(0, 0, 0, 0)');
        assert.equal(longitudeStyles.items.length, 6);
        for (const item of longitudeStyles.items) {
          assert.equal(item.backgroundImage, 'none');
          aligned(parseFloat(item.border) * frame.width / 1600, 2 * scale, 'Longitude border');
          if (item.button) {
            aligned(item.width, item.height, 'Round longitude button');
            assert.equal(item.radius, '50%');
          }
          if (item.step) aligned(item.fontSize * frame.width / 1600, 19 * scale, 'Longitude step font');
        }
        const input = longitude.getByRole('textbox');
        const initialValue = await input.inputValue();
        for (const value of ['-180', '180']) {
          await input.fill(value);
          const text = await input.evaluate(node => {
            const style = getComputedStyle(node);
            const unit = node.nextElementSibling;
            const unitBox = unit.getBoundingClientRect();
            const fieldBox = node.parentElement.getBoundingClientRect();
            const context = document.createElement('canvas').getContext('2d');
            context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
            return { value: node.value, unit: unit.textContent, fontSize: parseFloat(style.fontSize),
              weight: style.fontWeight, fits: node.scrollWidth <= node.clientWidth &&
                context.measureText(node.value).width <= node.clientWidth &&
                unitBox.right <= fieldBox.right && unitBox.bottom <= fieldBox.bottom };
          });
          assert.equal(text.value, value);
          assert.equal(text.unit, '°');
          assert.equal(text.weight, '600');
          aligned(text.fontSize * frame.width / 1600, 24 * scale, 'Longitude input font');
          assert.ok(text.fits, `Longitude must fit: ${value}°`);
          const current = await longitude.boundingBox();
          aligned(current.y + current.height, tabsBox.y + tabsBox.height, 'Longitude limit bottom alignment');
        }
        await input.fill(initialValue);
        firstLongitudeBox ??= box;
        for (const dimension of boxDimensions)
          aligned(box[dimension], firstLongitudeBox[dimension], `Longitude return ${dimension}`);
      } else {
        assert.equal(await longitude.isVisible(), false);
      }
      await page.locator('#timeline, .local-time-card').evaluateAll(controls =>
        controls.forEach(control => {
          if (control.getClientRects().length) throw new Error('Legacy time controls must stay hidden');
        }));
    }
    await orbit.click();
    return {
      name: '公转与自转观测往返', anchors: [title, progress, tabs, orbit, earth],
      forward: () => earth.click(), back: () => orbit.click(),
      a: () => checkLayout('orbit'), b: () => checkLayout('earth')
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
  'newton-telescope': async (page, record) => {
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
    for (const row of await inspectTooltips(page)) {
      if (row.kind === 'spotlight') record({ rule: 'brand-tooltip', state: '首次安装引导', ...row });
    }
    await checkNewtonMountTooltips(page, async state => {
      for (const row of await inspectTooltips(page)) {
        if (row.kind === 'operation' && row.visible) record({ rule: 'brand-tooltip', state, ...row });
      }
    });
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
    await page.locator('#chapters [role=button]').filter({ hasText: '速度与轨道' }).click();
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
  'earth-circumference': async page => {
    const stage = page.locator('#stage');
    const trigger = page.locator('.observation-tip-selected');
    const panel = page.locator('.observation-panel');
    const back = page.getByRole('button', { name: '返回选取观测点' });
    const next = page.getByRole('button', { name: '下一步：计算地球周长' });
    const decrease = panel.getByRole('button', { name: '缩短杆长' });
    const increase = panel.getByRole('button', { name: '增长杆长' });
    const slider = panel.getByRole('slider');
    const rods = [decrease, panel.locator('.rod-length-bar'), increase];
    await page.getByRole('button', { name: '确认经线' }).click();
    await page.locator('#stage[data-meridian-state="confirmed"]').waitFor();
    await acknowledgeSpotlight(page);
    const point = await stage.evaluate(node => {
      const scene = window.__globe;
      const { centre, radius } = scene.camera();
      const { normal } = scene.projectLatLon(scene.subsolarLat + 25, scene.selectedMeridian);
      const frame = node.getBoundingClientRect();
      const scale = frame.width / node.offsetWidth;
      return { x: frame.x + (centre.x + normal[0] * radius) * scale,
        y: frame.y + (centre.y - normal[1] * radius) * scale };
    });
    await page.mouse.click(point.x, point.y);
    await trigger.waitFor();
    let initialBoxes;
    return {
      name: '观测正午夹角进入与返回',
      anchors: [page.locator('.experiment-heading'), page.locator('.astro-stage-progress')],
      forward: () => trigger.click(), back: () => back.click(),
      a: async () => {
        await panel.waitFor({ state: 'hidden' });
        await trigger.waitFor();
        assert.equal(await page.locator('.earth-stage-actions').isVisible(), false);
      },
      b: async () => {
        await panel.waitFor();
        await next.waitFor();
        const frame = await stage.boundingBox();
        const scale = frame.width / designViewport.width;
        const [panelBox, backBox, nextBox, ...rodBoxes] = await Promise.all(
          [panel, back, next, ...rods].map(control => control.boundingBox()));
        const closeTo = (actual, expected, label) =>
          assert.ok(Math.abs(actual - expected) <= 1, `${label}: ${actual} vs ${expected}`);
        closeTo(panelBox.y - frame.y, layoutPx['content-top'] * scale, 'Observation panel top');
        for (const box of [panelBox, nextBox])
          closeTo(frame.x + frame.width - box.x - box.width, layoutPx.edge * scale, 'Right inset');
        closeTo(frame.y + frame.height - nextBox.y - nextBox.height, layoutPx.edge * scale, 'Action bottom inset');
        closeTo(nextBox.x - backBox.x - backBox.width, layoutPx['action-gap'] * scale, 'Action gap');
        closeTo(backBox.y, nextBox.y, 'Action alignment');
        for (const box of [backBox, nextBox, ...rodBoxes])
          closeTo(box.height, layoutPx['action-height'] * scale, 'Control height');
        for (const [index, box] of rodBoxes.entries()) {
          closeTo(box.y, rodBoxes[0].y, 'Rod control alignment');
          if (index) assert.ok(box.x >= rodBoxes[index - 1].x + rodBoxes[index - 1].width);
        }
        const viewportBox = await panel.locator('.observation-viewport').boundingBox();
        const viewport = panel.locator('.observation-viewport');
        const pole = viewport.locator('#site-pole');
        const readouts = ['#altitude-label', '#shadow-result', '#rod-label'].map(id => viewport.locator(id));
        async function measurePreview() {
          const labelBoxes = [];
          for (const label of readouts) {
            assert.ok((await label.textContent()).trim());
            assert.match(await label.evaluate(node => getComputedStyle(node).fontFamily), /Alibaba PuHuiTi 3/);
            const box = await label.boundingBox();
            assert.ok(box && box.x >= viewportBox.x && box.y >= viewportBox.y &&
              box.x + box.width <= viewportBox.x + viewportBox.width &&
              box.y + box.height <= viewportBox.y + viewportBox.height, 'Readout must fit the observation viewport');
            for (const previous of labelBoxes) {
              assert.ok(box.x >= previous.x + previous.width || previous.x >= box.x + box.width ||
                box.y >= previous.y + previous.height || previous.y >= box.y + box.height,
              'Observation readouts must not overlap');
            }
            labelBoxes.push(box);
          }
          return pole.boundingBox();
        }
        const boxes = [panelBox, backBox, nextBox, ...rodBoxes];
        initialBoxes ??= boxes;
        for (const [index, box] of boxes.entries())
          for (const dimension of boxDimensions)
            closeTo(box[dimension], initialBoxes[index][dimension], `Observation return ${dimension}`);
        const rodLength = Number(await slider.inputValue());
        const originalRod = await measurePreview();
        await decrease.click();
        assert.equal(Number(await slider.inputValue()), rodLength - 10);
        await readouts[1].waitFor();
        const shorterRod = await measurePreview();
        closeTo(shorterRod.x, originalRod.x, 'Rod contact horizontal position');
        closeTo(shorterRod.y + shorterRod.height, originalRod.y + originalRod.height, 'Rod contact baseline');
        closeTo(shorterRod.width, originalRod.width, 'Rod thickness');
        closeTo(shorterRod.x + shorterRod.width / 2, viewportBox.x + viewportBox.width / 2, 'Rod centered on sand');
        assert.ok(shorterRod.height < originalRod.height);
        await increase.click();
        assert.equal(Number(await slider.inputValue()), rodLength);
      }
    };
  },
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
        anchors: [page.locator('#observationModes'), lunar, page.locator('#whatIfToggle')],
        fixedAnchors: [['right', 'y']],
        forward: () => lunar.click(), back: () => solar.click(),
        a: settled(true), b: settled(false)
      };
    },
    async (page, record) => {
      await page.locator('#solarCategory').click();
      await page.locator('#solarCategory[aria-expanded="true"]').waitFor();
      await page.locator('.eclipse-event-disclosure').evaluate(async node => {
        await Promise.all(node.getAnimations().map(animation => animation.finished));
      });
      const toggle = page.locator('#whatIfToggle');
      const confirmMoonTip = page.getByRole('button', { name: '我知道了', exact: true });
      let moonTipAcknowledged = false;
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
        const scale = bounds.width / designViewport.width;
        const aligned = [
          window.x - bounds.x, bounds.y + bounds.height - window.y - window.height,
          bounds.x + bounds.width - button.x - button.width, button.y - bounds.y
        ].every(gap => Math.abs(gap - layoutPx.edge * scale) <= 1);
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
          if (!moonTipAcknowledged) {
            await confirmMoonTip.waitFor();
            await inspectAndAcknowledgeSpotlight(page, '假想模式月球操作提示', record);
            await confirmMoonTip.waitFor({ state: 'hidden' });
            moonTipAcknowledged = true;
          } else {
            assert.equal(await confirmMoonTip.isVisible(), false);
          }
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
    await speed.fill('16.7');
    const initialSpeed = await speed.inputValue();
    await page.evaluate(() => document.fonts.ready);
    const minimum = 16 * page.viewportSize().width / designViewport.width;
    const checkLabel = (state, button) => checkButtonTextPadding(record, {
      state: '高山大炮 / ' + state, button, minimum
    });
    const playback = page.locator('#app.orbit-playing');
    const playing = () => playback.waitFor();
    return {
      name: '高山大炮主操作锚点与播放往返',
      anchors: [page.locator(':is(#velocity-fire, #velocity-pause, #velocity-adjust):visible')],
      forward: async confirm => {
        await checkLabel('开始', fire);
        await fire.click();
        await playing();
        await checkLabel('暂停', pause);
        await pause.click();
        await confirm('paused', () => pause.getByText('继续', { exact: true }).waitFor(), 'B / paused');
        await checkLabel('继续', pause);
        await pause.click();
      },
      back: async confirm => {
        await confirm('complete', () => adjust.waitFor({ timeout: 45000 }), 'B / complete');
        await checkLabel('调整初速度', adjust);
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
