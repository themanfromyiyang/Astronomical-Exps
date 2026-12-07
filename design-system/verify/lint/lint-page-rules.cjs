const { designViewport, layoutPx } = require('../../spec/standards.json');
const assert = require('node:assert/strict');

async function clickFoucaultCity(page, id) {
  // Clicking the SVG group via a locator can scroll the clipped stage before the click.
  // Use the displayed hit circle, as a whiteboard user would.
  const city = page.locator(`.city[data-id="${id}"]`);
  const selector = `.city[data-id="${id}"] .hit`;
  const measure = ({ selector, id, diagnostic }) => {
    const node = document.querySelector(selector);
    if (!node) return;
    const box = node.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const target = document.elementFromPoint(x, y);
    const hit = target?.closest('.city')?.dataset.id;
    if (diagnostic || hit === id) return { x, y, hit, tag: target?.tagName };
  };
  let point;
  try {
    // The stage can still be rotating or returning from the parameters view.
    point = await (await page.waitForFunction(measure, { selector, id })).jsonValue();
  } catch (error) {
    const last = await page.evaluate(measure, { selector, id, diagnostic: true });
    throw new Error('City ' + id + ' unreachable: ' + JSON.stringify(last), { cause: error });
  }
  await page.mouse.click(point.x, point.y);
  await city.and(page.locator('.selected')).waitFor();
}

async function checkRecovery(record, { state, read, expected }) {
  const actual = await read();
  const problems = Object.keys(expected).filter(key => !Object.is(actual[key], expected[key]));
  record({ rule: 'state-recovery', state, actual, expected, problems });
}

const right = box => box.x + box.width;
const bottom = box => box.y + box.height;
const contains = (outer, inner, tolerance) =>
  inner.x >= outer.x - tolerance && inner.y >= outer.y - tolerance &&
  right(inner) <= right(outer) + tolerance && bottom(inner) <= bottom(outer) + tolerance;

function overlap(box, cover, tolerance) {
  if ('radius' in box) {
    const x = Math.max(cover.x - box.cx, box.cx - right(cover), 0);
    const y = Math.max(cover.y - box.cy, box.cy - bottom(cover), 0);
    return Math.hypot(x, y) < box.radius - tolerance;
  }
  return Math.min(right(box), right(cover)) - Math.max(box.x, cover.x) > tolerance &&
    Math.min(bottom(box), bottom(cover)) - Math.max(box.y, cover.y) > tolerance;
}

function checkProtectedContent(record, { state, frame, subjects, covers, tolerance }) {
  const problems = [];
  for (const { name, box } of subjects) {
    if (!contains(frame, box, tolerance)) problems.push(name + ' 超出画面');
    for (const cover of covers) {
      if (overlap(box, cover.box, tolerance)) problems.push(name + ' 被 ' + cover.name + ' 遮挡');
    }
  }
  record({ rule: 'protected-content', state, subjects, covers, problems });
}

function checkAlignedRow(record, { state, expected, group, items, tolerance }) {
  const problems = [];
  const labels = items.map(item => item.label);
  if (labels.join('|') !== expected.join('|')) problems.push('条目缺失、重复或顺序不符');
  for (const [index, item] of items.entries()) {
    if (!item.visible || !item.value || !contains(group, item.box, tolerance) || item.clipped) {
      problems.push(item.label + ' 隐藏、无读数或裁切');
    }
    if (Math.abs(item.box.y - items[0].box.y) > tolerance ||
        Math.abs(item.box.width - items[0].box.width) > tolerance ||
        Math.abs(item.box.height - items[0].box.height) > tolerance ||
        Math.abs(item.labelTop - items[0].labelTop) > tolerance ||
        Math.abs(item.valueTop - items[0].valueTop) > tolerance) {
      problems.push(item.label + ' 与同组条目未对齐');
    }
    if (index > 0 && item.box.x < right(items[index - 1].box) - tolerance) {
      problems.push(item.label + ' 与前项重叠');
    }
    if (index > 1 && Math.abs(item.box.x - right(items[index - 1].box) -
        (items[1].box.x - right(items[0].box))) > tolerance) {
      problems.push(item.label + ' 前间距不一致');
    }
  }
  record({ rule: 'aligned-group', state, expected, items, problems });
}

async function checkReachability(record, { state, target, verify }) {
  const box = await target.boundingBox();
  const point = box && { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  let hit;
  const problems = [];
  try {
    await target.click();
    await verify();
  } catch (error) {
    hit = point && await target.page().evaluate(({ x, y }) => {
      const node = document.elementFromPoint(x, y);
      const control = node?.closest('button, [role="button"], [id]') ?? node;
      return control && { tag: control.tagName, id: control.id, classes: control.getAttribute('class') };
    }, point);
    problems.push(error.message);
  }
  record({ rule: 'operation-reachable', state, target: String(target), point, hit, problems });
}

const scenarios = {
  'foucault-pendulum': async (page, tolerance, record) => {
    const readouts = page.locator('#hallReadouts');
    await page.keyboard.press('Escape');
    await readouts.waitFor();
    const measureReadouts = async () => {
      await readouts.locator('.metric-value.is-changing').first().waitFor({ state: 'hidden' });
      return readouts.evaluate(node => {
        const box = el => el.getBoundingClientRect().toJSON();
        const items = [...node.querySelectorAll('.metric')].map(metric => {
          const label = metric.querySelector('dt');
          const value = metric.querySelector('output');
          const rect = box(metric);
          return {
            label: label?.textContent.trim(), value: value?.textContent.trim(),
            box: rect, labelTop: label && box(label).top, valueTop: value && box(value).top,
            visible: rect.width > 0 && rect.height > 0 && getComputedStyle(metric).visibility === 'visible',
            clipped: [label, metric.querySelector('.metric-value-group')].some(el => {
              if (!el) return false;
              const style = getComputedStyle(metric);
              const scale = rect.width / metric.offsetWidth;
              return box(el).right > rect.right - parseFloat(style.paddingRight) * scale + 1;
            })
          };
        });
        return { group: box(node), items };
      });
    };
    const data = await measureReadouts();
    const [latitude, ...metrics] = data.items;
    const state = '上海观测';
    checkAlignedRow(record, { state, expected: ['偏转周期', '偏转速度', '单摆周期'], group: data.group, items: metrics, tolerance });
    const rail = page.locator('.latitude-overlay .lat-label');
    const buttons = await page.locator('.globe-turn').evaluateAll(nodes =>
      nodes.map(node => ({ name: node.id, box: node.getBoundingClientRect().toJSON() })));
    const ticks = await rail.evaluateAll(nodes => nodes.filter(node => node.getClientRects().length)
      .map(node => ({ name: node.textContent, box: node.getBoundingClientRect().toJSON() })));
    const frame = await page.locator('#stage').boundingBox();
    checkProtectedContent(record, {
      state, frame, tolerance, subjects: [{ name: '观测读数', box: data.group }, ...ticks], covers: buttons
    });
    const problems = [];
    if (!latitude || latitude.label !== '当前纬度' || !latitude.visible || !latitude.value || latitude.clipped ||
        !contains(data.group, latitude.box, tolerance) || bottom(latitude.box) > metrics[0]?.box.y + tolerance ||
        Math.abs(latitude.box.x - metrics[0]?.box.x) > tolerance ||
        Math.abs(right(latitude.box) - right(metrics.at(-1)?.box ?? latitude.box)) > tolerance) {
      problems.push('当前纬度应完整显示在三列读数上方并与两端对齐');
    }
    if (buttons.some(button => button.box.y < bottom(data.group) - tolerance)) {
      problems.push('地球仪旋转按钮应位于读数面板下方');
    }
    const expectedPanelTop = frame.y + frame.width * layoutPx.edge / designViewport.width;
    if (Math.abs(data.group.y - expectedPanelTop) > tolerance) {
      problems.push('读数面板应对齐舞台顶部安全线');
    }
    record({ rule: 'readout-panel', state, latitude, buttons, problems });
    for (const [id, name, latitudeValue] of [['singapore', '新加坡', '1.35'], ['south', '南极', '90.00']]) {
      await clickFoucaultCity(page, id);
      await page.waitForFunction(value => document.querySelector('#observationLatitude').textContent === value &&
        document.querySelector('#precessionReadout').getAttribute('aria-busy') === 'false', latitudeValue);
      const sample = await measureReadouts();
      if (['x', 'y', 'width', 'height'].some(key => Math.abs(sample.group[key] - data.group[key]) > tolerance)) {
        record({ rule: 'readout-panel', state: name, initial: data.group, actual: sample.group, problems: ['切换地点后读数面板应保持位置和尺寸'] });
      }
      checkAlignedRow(record, {
        state: name, group: sample.group, items: sample.items.slice(1), tolerance,
        expected: ['偏转周期', '偏转速度', '单摆周期']
      });
      if (id === 'south') {
        // Read the miniature's painted pixels. The transparent canvas extends beyond the subject.
        const painted = await page.locator('#globeObservatory').evaluate(canvas => {
          const box = canvas.getBoundingClientRect();
          const { width, height } = canvas;
          const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data;
          let first = height;
          let last = -1;
          for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
              if (pixels[(y * width + x) * 4 + 3] <= 12) continue;
              first = Math.min(first, y);
              last = y;
              break;
            }
          }
          if (last === -1) return null;
          return {
            top: box.top + first * box.height / height,
            bottom: box.top + (last + 1) * box.height / height
          };
        });
        record({
          rule: 'miniature-clearance', state: name, painted, panelBottom: bottom(sample.group),
          problems: !painted || painted.top < bottom(sample.group) + 4 || painted.bottom > bottom(frame) - 4
            ? ['小傅科摆应完整显示在读数面板与舞台底边之间'] : []
        });
      }
    }
    const toggle = page.getByRole('switch', { name: '显示全部地点的摆动轨迹' });
    const miniature = page.locator('#globeObservatory');
    const tips = page.locator('.city-trail-tip:visible');
    const switchBox = await toggle.boundingBox();
    const overviewProblems = [];
    if (await toggle.getAttribute('aria-checked') !== 'false' || await tips.count() || !await miniature.isVisible()) {
      overviewProblems.push('默认应显示单点微缩摆');
    }
    for (let index = 0; index < 2; index++) {
      await toggle.click();
      await page.waitForFunction(() => {
        const cities = [...document.querySelectorAll('.city[data-id]')];
        const visiblePreviews = [...document.querySelectorAll('.city-trail-tips:not([display="none"]) .city-trail-tip:not([display="none"])')];
        return cities.length > 0 && cities.every(city => !city.classList.contains('hidden') &&
          visiblePreviews.some(preview => preview.dataset.city === city.dataset.id));
      });
      const front = await page.locator('.city:not(.hidden)').evaluateAll(nodes => nodes.map(node => node.dataset.id).sort());
      const placements = await tips.evaluateAll(nodes => nodes.map(node => {
        const city = document.querySelector(`.city[data-id="${node.dataset.city}"] .dot`);
        const marker = city.getBoundingClientRect();
        const disc = node.querySelector('.city-trail-disc').getBoundingClientRect();
        const offset = disc.left + disc.width / 2 - marker.left - marker.width / 2;
        return { city: node.dataset.city, offset };
      }));
      const previews = placements.map(placement => placement.city).sort();
      if (placements.some(placement => Math.abs(placement.offset) > tolerance)) {
        overviewProblems.push('轨迹圆窗应与各自地点点位纵向对齐');
      }
      if (front.join('|') !== previews.join('|') || await miniature.isVisible() ||
          await toggle.getAttribute('aria-checked') !== 'true') {
        overviewProblems.push('进入总览应为所有地点显示一张轨迹提示');
      }
      if (index === 0) {
        const northTip = tips.filter({ has: page.locator('.city-trail-bob') }).and(page.locator('[data-city="north"]'));
        const initial = await northTip.evaluate(node => ({
          path: node.querySelector('path').getAttribute('d'),
          x: node.querySelector('.city-trail-bob').getAttribute('cx'),
          y: node.querySelector('.city-trail-bob').getAttribute('cy')
        }));
        if (!initial.path || initial.x === null || initial.y === null) {
          overviewProblems.push('总览轨迹和摆球应同时绘制');
        } else if (!await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)) {
          await page.waitForFunction(({path, x, y}) => {
            const tip = document.querySelector('.city-trail-tip[data-city="north"]');
            const ball = tip.querySelector('.city-trail-bob');
            return tip.querySelector('path').getAttribute('d') !== path &&
              (ball.getAttribute('cx') !== x || ball.getAttribute('cy') !== y);
          }, initial);
        }
      }
      await toggle.click();
      await tips.first().waitFor({ state: 'hidden' });
      await miniature.waitFor();
      const selected = await page.locator('.city.selected').getAttribute('data-id');
      const current = await toggle.boundingBox();
      if (selected !== 'south' || await toggle.getAttribute('aria-checked') !== 'false' ||
          Object.keys(switchBox).some(key => Math.abs(current[key] - switchBox[key]) > tolerance)) {
        overviewProblems.push('切回单点应保留南极选择及开关位置');
      }
    }
    record({ rule: 'trail-overview-toggle', state: '地点轨迹切换', problems: overviewProblems });
  },
  'solar-lunar-eclipses': async (page, tolerance, record) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('#solarCategory').click();
    let firstWindow;
    for (const event of ['total', 'annular', 'lunar']) {
      await page.locator(`[data-event="${event}"]`).click();
      if (event !== 'lunar') await page.locator('#observerCandidates button').nth(1).click();
      await page.locator('#observer').waitFor();
      const windowGeometry = await page.locator('#observer .observation-aperture').evaluate(aperture => {
        const frame = aperture.getBoundingClientRect();
        const canvas = aperture.querySelector('canvas').getBoundingClientRect();
        const style = getComputedStyle(aperture);
        return { x: frame.x, y: frame.y, width: frame.width, height: frame.height, canvasWidth: canvas.width,
          canvasHeight: canvas.height, radius: style.borderRadius, overflow: style.overflow };
      });
      const { width, height, canvasWidth, canvasHeight, radius, overflow } = windowGeometry;
      const problems = [];
      if (Math.abs(width - height) > tolerance || Math.abs(canvasWidth - canvasHeight) > tolerance ||
          radius !== '50%' || overflow !== 'hidden' || Math.max(canvasWidth - width, canvasHeight - height) > tolerance) {
        problems.push('The ground observation aperture and its canvas must be square with circular clipping.');
      }
      firstWindow ??= windowGeometry;
      if (['x', 'y', 'width', 'height'].some(key => Math.abs(windowGeometry[key] - firstWindow[key]) > tolerance)) {
        problems.push('The ground observation aperture moved or resized between eclipse categories.');
      }
      record({ rule: 'ground-observation-aperture', state: event, geometry: windowGeometry, problems });
      for (const [id, camera] of [['observationOblique', 'oblique'], ['observationSide', 'level']]) {
        await page.locator('#' + id).click();
        const scene = page.locator(`#scene[data-observation-camera="${camera}"][data-camera-transition="false"]`);
        await scene.waitFor();
        const phases = JSON.parse(await scene.getAttribute('data-contacts'));
        assert(phases.length >= 3, `${event} 缺少可检查的食相阶段`);
        for (const index of [0, Math.floor(phases.length / 2), phases.length - 1]) {
          const { phi, name } = phases[index];
          // Solar observation hides the phase rail. Use its existing angle
          // input to set the same deterministic observation sample.
          await page.locator('#moon').evaluate((input, angle) => {
            input.value = (angle * 180 / Math.PI + 360) % 360;
            input.dispatchEvent(new Event('input', { bubbles: true }));
          }, phi);
          await page.waitForFunction(angle => {
            const delta = Number(document.querySelector('#scene').dataset.phi) - angle;
            return Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) < .001;
          }, phi);
          const geometry = await scene.evaluate(canvas => {
            const frame = canvas.getBoundingClientRect().toJSON();
            const sx = frame.width / 1600, sy = frame.height / 900;
            const box = (x, y, w, h) => ({ x: frame.x + x * sx, y: frame.y + y * sy, width: w * sx, height: h * sy });
            const subjects = [['地球', 'earth'], ['月球', 'moon']].map(([name, key]) => {
              const { x, y } = JSON.parse(canvas.dataset[key + 'Center']);
              const radius = Number(canvas.dataset[key + 'Radius']);
              return { name, box: { ...box(x - radius, y - radius, 2 * radius, 2 * radius),
                cx: frame.x + x * sx, cy: frame.y + y * sy, radius: radius * sx } };
            });
            const context = document.createElement('canvas').getContext('2d');
            context.font = '600 24px ' + getComputedStyle(document.querySelector('#stage')).fontFamily;
            for (const { x, y, label } of JSON.parse(canvas.dataset.shadowLabels ?? '[]')) {
              const width = context.measureText(label).width;
              subjects.push({ name: label, box: box(x - width / 2, y - 13, width, 26) });
            }
            const cover = document.querySelector('#observer').getBoundingClientRect().toJSON();
            return { frame, subjects, covers: [{ name: '地面视角窗口', box: cover }] };
          });
          checkProtectedContent(record, { state: `${event} / ${camera} / ${name}`, ...geometry, tolerance });
        }
      }
    }
  },
  'light-pollution': async (page, tolerance, record) => {
    const road = page.locator('.marker[data-id="road"]');
    const detail = page.locator('#detail');
    const panel = page.getByRole('complementary', { name: '光源调节面板' });
    for (const exit of ['返回全景', '关闭面板']) {
      await road.click();
      await detail.click();
      await detail.getByText('返回全景', { exact: true }).waitFor();
      if (exit === '返回全景') await detail.click();
      else await page.locator('#close-panel').click();
      await checkReachability(record, {
        state: `路灯特写 → ${exit} → 重开体育场`,
        target: page.locator('.marker[data-id="stadium"]'),
        verify: () => panel.getByRole('heading', { name: '体育场照明', exact: true }).waitFor()
      });
      if (await panel.isVisible()) await page.locator('#close-panel').click();
    }
  }
};

async function checkButtonTextPadding(record, { state, button, minimum }) {
  await button.waitFor({ state: 'visible' });
  const measured = await button.evaluate(element => {
    const outer = element.getBoundingClientRect();
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const bounds = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim()) continue;
      range.selectNodeContents(node);
      bounds.push(...Array.from(range.getClientRects()).filter(rect => rect.width && rect.height));
    }
    if (!bounds.length) return null;
    return {
      left: Math.min(...bounds.map(rect => rect.left)) - outer.left,
      right: outer.right - Math.max(...bounds.map(rect => rect.right)),
      top: Math.min(...bounds.map(rect => rect.top)) - outer.top,
      bottom: outer.bottom - Math.max(...bounds.map(rect => rect.bottom))
    };
  });
  const problems = [];
  if (!measured) problems.push('未测得按钮文字');
  else {
    for (const side of ['left', 'right']) {
      if (measured[side] < minimum - 1) {
        problems.push(side + ' 文字留白 ' + measured[side].toFixed(1) + ' px，小于 ' + minimum + ' px');
      }
    }
    if (measured.top < -1 || measured.bottom < -1) problems.push('文字超出按钮上下边界');
  }
  record({ rule: 'button-text-padding', state, measured, minimum, problems });
}

async function inspectPageRules(page, experiment, tolerance, record) {
  await scenarios[experiment]?.(page, tolerance, record);
}

module.exports = { checkButtonTextPadding, checkRecovery, clickFoucaultCity, inspectPageRules };
