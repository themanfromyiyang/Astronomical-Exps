async function inspectTooltips(page) {
  const rows = await page.evaluate(() => {
    const info = '.experiment-info-tooltip[data-tooltip="info"]';
    const operation = '.experiment-operation-tip[data-tooltip="operation"]';
    const visible = node => Boolean(node?.getClientRects().length) &&
      getComputedStyle(node).visibility === 'visible';
    const cornerRadii = node => {
      const style = getComputedStyle(node);
      return [style.borderTopLeftRadius, style.borderTopRightRadius,
        style.borderBottomRightRadius, style.borderBottomLeftRadius];
    };
    const bulbPaths = [
      'M12 2a7 7 0 0 0-4.2 12.6c.5.4.8.9.9 1.4h6.6c.1-.6.4-1 .9-1.4A7 7 0 0 0 12 2z',
      'M9.5 17.4h5v1.6h-5zm.9 2.6h3.2v1.5h-3.2z',
    ];
    const checkPath = 'M2 12l3-3 4 4 9-9 3 3L9 19z';
    const transparent = color => color === 'transparent' || /^rgba\([^,]+,[^,]+,[^,]+,\s*0\)$/.test(color);
    const borderWidths = style => [
      style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth
    ];
    const inspectBulb = (container, report, mustBeVisible = true) => {
      const icons = [...container.querySelectorAll('.experiment-operation-tip__icon')];
      const icon = icons[0];
      if (icons.length !== 1 || (mustBeVisible && !visible(icon)) || !(icon instanceof SVGSVGElement) ||
          icon.dataset.operationIcon !== 'bulb' || icon.getAttribute('aria-hidden') !== 'true' ||
          icon.getAttribute('viewBox') !== '0 0 24 24' ||
          icon.children.length !== bulbPaths.length || !bulbPaths.every((path, index) =>
            icon.children[index].matches('path') && icon.children[index].getAttribute('d')?.trim() === path)) {
        report('expected one decorative shared bulb with the canonical SVG paths');
        return;
      }
      const style = getComputedStyle(icon);
      if (!transparent(style.backgroundColor) || style.backgroundImage !== 'none' ||
          style.boxShadow !== 'none' || borderWidths(style).some(width => width !== '0px')) {
        report('operation tooltip bulb must have a transparent background, no shadow and no border');
      }
    };
    const inspectConfirmation = (card, report) => {
      const buttons = [...card.querySelectorAll('button')];
      const button = buttons[0];
      if (buttons.length !== 1 || !visible(button) || !button.matches('.operation-spotlight__confirm')) {
        report('expected one visible spotlight confirmation control');
        return;
      }
      const { width, height } = button.getBoundingClientRect();
      const style = getComputedStyle(button);
      const fillsHalf = (radius, size) => radius.endsWith('%')
        ? parseFloat(radius) >= 50 : parseFloat(radius) >= size / 2 - .5;
      const isRound = cornerRadii(button).every(radius => {
        const [horizontal, vertical = horizontal] = radius.split(' ');
        return fillsHalf(horizontal, width) && fillsHalf(vertical, height);
      });
      if (Math.abs(width - height) > 1 || !isRound || transparent(style.backgroundColor) ||
          borderWidths(style).some(width => width !== '2px')) {
        report('spotlight confirmation must be a filled circle with a 2px border');
      }
      if ([style.borderTopColor, style.borderRightColor, style.borderBottomColor, style.borderLeftColor]
        .some(transparent)) {
        report('spotlight confirmation border must not be transparent');
      }
      const glyphs = [...button.querySelectorAll('svg path')];
      if (glyphs.length !== 1 || !visible(glyphs[0]) || glyphs[0].getAttribute('d')?.trim() !== checkPath) {
        report('spotlight confirmation must contain the shared checkmark');
      }
    };
    const tokens = (node, attr) => (node.getAttribute(attr) || '').split(/\s+/).filter(Boolean);
    const targets = [...document.querySelectorAll('[data-operation-target],[aria-describedby]')];
    const rows = [];
    const spotlights = [...document.querySelectorAll('dialog.operation-spotlight[data-operation-spotlight][open]')];
    const spotlightTargets = [...document.querySelectorAll('[data-operation-spotlight-target]')];
    for (const dialog of spotlights) {
      const id = dialog.dataset.operationSpotlight;
      const row = { kind: 'spotlight', id, visible: visible(dialog), problems: [] };
      const tip = document.getElementById(id);
      if (!tip?.matches(operation)) row.problems.push('spotlight must link to an operation tip');
      if (visible(tip)) row.problems.push('lightweight tip is visible under spotlight');
      if (!row.visible || !dialog.matches(':modal')) row.problems.push('spotlight must be visible and modal');
      if (spotlights.filter(node => node.dataset.operationSpotlight === id).length !== 1) {
        row.problems.push('expected one open spotlight per tip');
      }
      const card = dialog.querySelector('.operation-spotlight__card');
      if (!visible(card) || !cornerRadii(card).every(radius => radius === '999px')) {
        row.problems.push('spotlight card must have 999px corner radii');
      }
      if (visible(card)) {
        inspectBulb(card, problem => row.problems.push(problem));
        inspectConfirmation(card, problem => row.problems.push(problem));
      }
      const linkedTargets = spotlightTargets.filter(target => target.dataset.operationSpotlightTarget === id);
      const apertures = [...dialog.querySelectorAll('.operation-spotlight__aperture')];
      const target = linkedTargets[0];
      const aperture = apertures[0];
      if (linkedTargets.length !== 1 || !visible(target) || dialog.contains(target)) {
        row.problems.push('expected one separate visible spotlight target');
      } else if (apertures.length !== 1 || !visible(aperture)) {
        row.problems.push('expected one visible spotlight aperture');
      } else {
        let control = target.getBoundingClientRect();
        const hole = aperture.getBoundingClientRect();
        const apertureStyle = getComputedStyle(aperture);
        let padding = 8;
        let groupPadding;
        const decoration = target.matches('#table-mirror-page') && dialog.querySelector('.newton-install-gesture');
        if (decoration) {
          const scale = target.closest('.observatory').getBoundingClientRect().width / 1920;
          const apertureScale = hole.width / parseFloat(apertureStyle.width);
          const optics = [...target.querySelectorAll('[data-mirror] > img,[data-table-lens] > img')];
          const labels = [...target.querySelectorAll('[data-mirror] > span,[data-table-lens] > span')];
          if (optics.length !== 5 || labels.length !== 5 ||
              ![...optics, ...labels].every(visible)) {
            row.problems.push('installation spotlight must cover five visible specimens and labels');
          } else {
            const boxes = [...optics, ...labels].map(node => node.getBoundingClientRect());
            const left = Math.min(...boxes.map(box => box.left));
            const top = Math.min(...boxes.map(box => box.top));
            const right = Math.max(...boxes.map(box => box.right));
            const bottom = Math.max(...boxes.map(box => box.bottom));
            control = new DOMRect(left, top, right - left, bottom - top);
            groupPadding = padding = 16 * scale;
          }
          if (!cornerRadii(aperture).every(radius =>
              radius.endsWith('px') && Math.abs(parseFloat(radius) * apertureScale - 24 * scale) <= 1)) {
            row.problems.push('installation spotlight aperture must have scaled 24px corners');
          }
          const layers = ['.exp-gesture', '.exp-drag-trail'].map(selector => decoration.querySelector(selector));
          if (!layers.every(layer => visible(layer) && getComputedStyle(layer).pointerEvents === 'none')) {
            row.problems.push('installation spotlight requires a visible noninteractive gesture and trail');
          }
        }
        const globe = window.__globe;
        if (target === globe?.canvas) {
          const stage = globe.stage.getBoundingClientRect();
          const { centre, radius } = globe.camera();
          const scale = stage.width / 1600;
          control = new DOMRect(stage.left + (centre.x - radius) * scale,
            stage.top + (centre.y - radius) * scale, radius * 2 * scale, radius * 2 * scale);
        }
        if ((target === globe?.canvas || target.matches('.newton-focus-dot')) &&
            apertureStyle.borderTopLeftRadius !== '50%') {
          row.problems.push('spotlight aperture must follow the circular target');
        }
        const left = Math.max(0, control.left);
        const top = Math.max(0, control.top);
        const right = Math.min(document.documentElement.clientWidth, control.right);
        const bottom = Math.min(document.documentElement.clientHeight, control.bottom);
        // A one CSS pixel allowance covers rounding after responsive scaling.
        if (right <= left || bottom <= top || hole.left > left + 1 || hole.top > top + 1 ||
            hole.right < right - 1 || hole.bottom < bottom - 1 ||
            Math.abs(hole.left + hole.right - control.left - control.right) > 2 ||
            Math.abs(hole.top + hole.bottom - control.top - control.bottom) > 2 ||
            hole.width > control.width + 2 * (padding + 1) ||
            hole.height > control.height + 2 * (padding + 1) ||
            (hole.width >= innerWidth && hole.height >= innerHeight)) {
          row.problems.push('spotlight aperture does not isolate its target rectangle');
        }
        if (groupPadding !== undefined &&
            [control.left - hole.left, control.top - hole.top,
              hole.right - control.right, hole.bottom - control.bottom]
              .some(inset => Math.abs(inset - groupPadding) > 1)) {
          row.problems.push('installation spotlight aperture must pad the specimen group on all sides');
        }
        if (apertureStyle.boxShadow === 'none') row.problems.push('spotlight mask is missing');
        row.target = target.id || target.tagName.toLowerCase();
        row.apertureBounds = hole.toJSON();
        row.targetBounds = control.toJSON();
      }
      rows.push(row);
    }
    for (const target of spotlightTargets) {
      const id = target.dataset.operationSpotlightTarget;
      if (!spotlights.some(dialog => dialog.dataset.operationSpotlight === id)) {
        rows.push({ kind: 'spotlight', id, visible: false, problems: ['orphaned spotlight target marker'] });
      }
    }
    for (const tip of document.querySelectorAll(info + ',' + operation)) {
      const kind = tip.dataset.tooltip;
      const row = { kind, id: tip.id, visible: visible(tip), problems: [] };
      const report = problem => row.problems.push(problem);
      const linked = attr => tip.id ? targets.filter(target => tokens(target, attr).includes(tip.id)) : [];
      const byDescription = linked('aria-describedby');
      const byMarker = linked('data-operation-target');
      if (kind === 'operation') {
        inspectBulb(tip, report, row.visible);
        if (!row.visible && (byDescription.length || byMarker.length)) {
          report('hidden operation keeps a target association');
        }
      }
      if (!row.visible) {
        if (row.problems.length) rows.push(row);
        continue;
      }
      const requireText = (selector, name) => {
        const nodes = tip.querySelectorAll(selector);
        if (nodes.length !== 1 || !visible(nodes[0]) || !nodes[0].textContent.trim()) {
          report('expected one visible nonempty ' + name);
        }
      };
      if (kind === 'info') {
        if (cornerRadii(tip).some(radius => radius.split(' ').includes('999px'))) {
          report('info card must not have a 999px corner radius');
        }
        requireText('.experiment-info-tooltip__title', 'title');
        requireText('.experiment-info-tooltip__description', 'description');
        if (tip.getAttribute('aria-modal') === 'true' || tip.matches(':modal')) report('info must be nonmodal');
        const close = tip.querySelectorAll('.brand-popup-close');
        if (close.length !== 1 || !visible(close[0])) report('expected one visible shared close button');
      } else {
        if (!cornerRadii(tip).every(radius => radius === '999px')) {
          report('operation tip must have 999px corner radii');
        }
        requireText('.experiment-operation-tip__message', 'message');
        if (tip.getAttribute('role') !== 'status') report('operation must have role=status');
        if (tip.querySelector('h1,h2,h3,h4,h5,h6,[role=heading],.experiment-info-tooltip__title,button,a[href],input,select,textarea,[role=button],[tabindex],[contenteditable]')) {
          report('operation must have no title or interactive controls');
        }
        if (!tip.id || byDescription.length !== 1 || byMarker.length !== 1 || byDescription[0] !== byMarker[0]) {
          report('expected one shared aria-describedby and data-operation-target target');
        } else {
          const target = byMarker[0];
          row.target = target.id || target.tagName.toLowerCase() + '.' + [...target.classList].join('.');
          if (target.id === 'separation-pause' ||
              target.matches('#mounted-mirror-controls :is([data-remove-optic], [data-mount-optic])')) {
            const style = getComputedStyle(tip);
            const tail = getComputedStyle(tip, '::after');
            const reference = document.createElement('span');
            reference.hidden = true;
            reference.style.backgroundColor = 'var(--brand-tooltip)';
            reference.style.borderColor = 'color-mix(in srgb, var(--brand-ink) 45%, var(--brand-tooltip))';
            tip.append(reference);
            const expected = getComputedStyle(reference);
            const fill = expected.backgroundColor;
            const border = expected.borderBottomColor;
            reference.remove();
            const tailBorder = tip.dataset.tipSide === 'above' ? tail.borderBottomColor : tail.borderTopColor;
            if (transparent(fill) || style.backgroundColor !== fill || tail.backgroundColor !== fill ||
                style.borderBottomColor !== border || tailBorder !== border) {
              report('operation tip and pointer must use the brand highlight and 45% ink border');
            }
          }
          if (!visible(target) || target.contains(tip) || tip.contains(target)) report('target must be a separate visible control');
          const activeShadow = getComputedStyle(target).boxShadow;
          const marker = target.getAttribute('data-operation-target');
          const otherTips = tokens(target, 'data-operation-target').filter(id => id !== tip.id);
          // Compare against the same target without this tip, including any ordinary shadow.
          try {
            if (otherTips.length) target.setAttribute('data-operation-target', otherTips.join(' '));
            else target.removeAttribute('data-operation-target');
            if (activeShadow === 'none' || activeShadow === getComputedStyle(target).boxShadow) {
              report('target highlight is missing');
            }
          } finally {
            target.setAttribute('data-operation-target', marker);
          }
        }
      }
      rows.push(row);
    }
    for (const target of targets.filter(node => node.hasAttribute('data-operation-target'))) {
      for (const id of tokens(target, 'data-operation-target')) {
        if (!document.getElementById(id)?.matches(operation)) {
          rows.push({kind:'operation', id, visible:false, problems:['orphaned operation target marker']});
        }
      }
    }
    return rows;
  });
  const info = page.locator('.experiment-info-tooltip[data-tooltip="info"]:visible');
  const dialogs = page.getByRole('dialog', { name: /\S/ });
  const spotlightDialogs = page.locator('dialog.operation-spotlight[data-operation-spotlight][open]');
  for (const [index, row] of rows.filter(row => row.kind === 'spotlight' && row.visible).entries()) {
    const dialog = spotlightDialogs.filter({ visible: true }).nth(index);
    if (await dialog.and(dialogs).count() !== 1) row.problems.push('spotlight dialog has no accessible name');
    if (await dialog.getByRole('button', { name: /[\p{L}\p{N}]/u }).count() !== 1) {
      row.problems.push('expected one named spotlight confirmation button');
    }
  }
  for (const [index, row] of rows.filter(row => row.kind === 'info' && row.visible).entries()) {
    const tip = info.nth(index);
    if (await tip.and(dialogs).count() !== 1) row.problems.push('info dialog has no accessible name');
    const close = tip.locator('.brand-popup-close').and(page.getByRole('button', { name: /\S/ }));
    if (await close.count() !== 1) row.problems.push('close button has no accessible name');
  }
  return rows;
}

module.exports = { inspectTooltips };
async function acknowledgeSpotlight(page) {
  const dialog = page.locator('dialog.operation-spotlight[data-operation-spotlight][open]');
  if (await dialog.count() === 0) return;
  await dialog.getByRole('button', { name: /[\p{L}\p{N}]/u }).press('Enter');
  await dialog.waitFor({ state: 'hidden' });
}
module.exports.acknowledgeSpotlight = acknowledgeSpotlight;
async function checkTooltipFlow(page, experiment, collect) {
  const operation = page.locator('.experiment-operation-tip[data-tooltip="operation"]:visible');
  const info = page.locator('.experiment-info-tooltip[data-tooltip="info"]:visible');
  if (experiment === 'lunar-crater-height') {
    const light = operation.filter({ hasText: '调节太阳高度角' });
    await light.waitFor();
    const id = await light.getAttribute('id');
    if (!id) throw new Error('Solar altitude tip has no id');
    await collect('太阳高度角操作提示');
    await page.locator('#lightPanel [data-nudge="5"]').click();
    await light.waitFor({ state: 'hidden' });
    const associated = page.locator('[aria-describedby~="' + id + '"], [data-operation-target~="' + id + '"]');
    await associated.first().waitFor({ state: 'detached' });
    await operation.waitFor();
    await collect('太阳高度角提示已收起');
    await page.locator('#confirmLight').click();
    await page.locator('#rimPanel').waitFor();
    await operation.waitFor();
    await collect('辅助圆操作提示');
    return;
  }
  if (experiment === 'newton-telescope') {
    const confirm = page.locator('.newton-objective[open] .newton-objective__confirm');
    if (await confirm.isVisible()) await confirm.click();
    // Prepare the assembled instrument through the course API, then use the actual hotspot.
    await page.evaluate(async () => {
      for (const type of ['plane', 'concave', 'convex']) Newton.course.mountMirror(type);
      for (const type of ['concave', 'convex']) Newton.course.mountLens(type);
      await Newton.course.requestEnter('assembly', { completionConfirmed: true });
    });
    await confirm.click();
    await page.evaluate(() => {
      Newton.course.install('primary', 'primary');
      Newton.course.install('secondary', 'secondary');
    });
    await page.waitForFunction(() => Newton.step2Viewer &&
      document.querySelector('.newton-rotation.is-ready:not(.is-introducing)'));
    await page.evaluate(() => Newton.courseCompletion.dismiss());
    await page.locator('.newton-part-dot:visible').first().click();
  } else if (experiment === 'rocket-launch') {
    await page.locator('[data-blueprint]:visible').first().click();
  } else {
    return;
  }
  await info.waitFor();
  await collect('部件介绍打开');
  await info.locator('.brand-popup-close').click();
  await info.waitFor({ state: 'hidden' });
  await collect('部件介绍关闭');
}

module.exports.checkTooltipFlow = checkTooltipFlow;

async function checkNewtonMountTooltips(page, collect) {
  const operation = page.locator('.experiment-operation-tip[data-tooltip="operation"]:visible');
  const installation = page.locator('dialog.operation-spotlight[open]').filter({
    has: page.locator('.newton-install-gesture')
  });
  if (await installation.isVisible()) {
    await installation.getByRole('button', { name: '我知道了' }).press('Space');
    await installation.waitFor({ state: 'hidden' });
  }
  await page.evaluate(() => Newton.course.mountMirror('plane'));
  const remove = page.getByRole('button', { name: '取下镜片', exact: true });
  const mount = page.getByRole('button', { name: '放上镜片', exact: true });
  const removeTip = operation.filter({ hasText: '取下镜片' });
  const mountTip = operation.filter({ hasText: '放上镜片' });
  await remove.hover();
  await removeTip.waitFor();
  await collect('取下镜片操作提示');
  await remove.click();
  await removeTip.waitFor({ state: 'hidden' });
  await page.locator('[data-mirror="plane"]').click();
  await mount.focus();
  await mountTip.waitFor();
  await collect('放上镜片操作提示');
  await mount.press('Enter');
  await mountTip.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => Newton.course.get().mirrorMounted);
}
module.exports.checkNewtonMountTooltips = checkNewtonMountTooltips;
