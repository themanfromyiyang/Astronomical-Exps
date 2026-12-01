const stepperHosts = {
  'foucault-pendulum': '.astro-stage-progress > ol',
  'lunar-crater-height': '.measurement-steps',
  'meteor-impact': '.story-stage-progress',
  'earth-circumference': '.astro-stage-progress > ol',
};

async function inspectStepper(page, selector, viewport) {
  const expectedScale = Math.min(viewport.width / 1920, viewport.height / 1080);
  return page.evaluate(({ selector, expectedScale }) => {
    const host = document.querySelector(selector);
    const problems = [];
    if (!host) return { visible: false, problems: ['missing stepper'] };
    if (!host.matches('ol.brand-stepper')) problems.push('missing shared class');
    if (!host.getClientRects().length) return { visible: false, problems };

    const checkStylesheet = (rules, source) => {
      for (const rule of rules) {
        if (rule.selectorText?.match(/\.brand-stepper(?![\w-])/)) {
          problems.push('page rule targets shared stepper: ' + source + ' ' + rule.selectorText);
        }
        if (rule.cssRules) checkStylesheet(rule.cssRules, source);
      }
    };
    for (const sheet of document.styleSheets) {
      const source = sheet.href && new URL(sheet.href);
      if (source?.origin !== location.origin && source) continue;
      if (source?.pathname.endsWith('/shared/components/brand-controls.css')) continue;
      checkStylesheet(sheet.cssRules, source?.pathname || 'inline stylesheet');
    }

    const hostRect = host.getBoundingClientRect();
    const hostStyle = getComputedStyle(host);
    const stageScale = hostRect.height / parseFloat(hostStyle.height);
    const checkLength = (name, actual, designPixels) => {
      const expected = designPixels * expectedScale;
      if (Math.abs(actual - expected) > .15 || !Number.isFinite(actual)) {
        problems.push(name + ': ' + actual + ' CSS px; expected ' + expected);
      }
    };
    const number = (style, prop) => parseFloat(style[prop]) * stageScale;
    const steps = [...host.children];
    const active = steps.filter(step => step.getAttribute('aria-current') === 'step');
    const completed = step => step.matches('.done, .step-done');
    if (active.length > 1 || (!active.length && !steps.every(completed))) problems.push('expected one current step');
    if (hostStyle.backgroundImage !== 'none' || hostStyle.backgroundColor !== 'rgba(0, 0, 0, 0)') {
      problems.push('stepper row has a background');
    }
    checkLength('row height', hostRect.height, 56);
    checkLength('row gap', number(hostStyle, 'columnGap'), 24);
    let previous;
    for (const [index, step] of steps.entries()) {
      const label = 'step ' + (index + 1) + ' ';
      const rect = step.getBoundingClientRect();
      const style = getComputedStyle(step);
      const marker = step.querySelector(':scope > :is(b, .step-number)');
      const text = marker?.nextElementSibling;
      if (!marker || !text || !step.matches('li')) {
        problems.push(label + 'missing shared marker or label structure');
        continue;
      }
      const markerRect = marker.getBoundingClientRect();
      const markerStyle = getComputedStyle(marker);
      checkLength(label + 'height', rect.height, 56);
      checkLength(label + 'marker width', markerRect.width, 40);
      checkLength(label + 'marker height', markerRect.height, 40);
      checkLength(label + 'marker center', markerRect.top + markerRect.height / 2 - rect.top - rect.height / 2, 0);
      checkLength(label + 'marker gap', text.getBoundingClientRect().left - markerRect.right, 10);
      checkLength(label + 'text size', number(getComputedStyle(text), 'fontSize'), 24);
      if (getComputedStyle(text).fontWeight !== '600') problems.push(label + 'wrong label weight');
      if (style.borderRadius !== '999px' || markerStyle.borderRadius !== '50%') problems.push(label + 'wrong capsule or circle radius');
      if ([style, markerStyle].some(s => s.borderWidth !== '0px')) problems.push(label + 'unexpected outline');
      if (style.boxShadow !== 'none' || markerStyle.boxShadow !== 'none' || markerStyle.outlineStyle !== 'none') {
        problems.push(label + 'unexpected capsule or marker ring');
      }
      if (![step, marker].every(node => ['none', 'normal'].includes(getComputedStyle(node, '::after').content))) {
        problems.push(label + 'unexpected after decoration');
      }
      if (!markerStyle.fontVariantNumeric.includes('tabular-nums')) problems.push(label + 'numbers are not tabular');
      if (step === active[0] && style.backgroundImage === 'none') problems.push(label + 'current step has no highlight');
      for (const [side, px] of [['Top', 8], ['Right', 12], ['Bottom', 8], ['Left', 8]]) {
        checkLength(label + 'padding ' + side, number(style, 'padding' + side), px);
      }
      if (rect.left < 0 || rect.right > innerWidth || rect.top < 0 || rect.bottom > innerHeight) {
        problems.push(label + 'outside the viewport');
      }
      if (previous) {
        const line = getComputedStyle(step, '::before');
        checkLength(label + 'previous gap', rect.left - previous.right, 24);
        checkLength(label + 'line length', number(line, 'width'), 16);
        checkLength(label + 'line thickness', number(line, 'height'), 2);
        checkLength(label + 'line inset', number(line, 'insetInlineStart'), -20);
        checkLength(label + 'line center', number(line, 'top') - rect.height / 2, 0);
        const translation = new DOMMatrix(line.transform).m42 * stageScale;
        checkLength(label + 'line vertical translation', translation, -1);
        const mask = line.maskImage;
        if (!mask.includes("stroke-dasharray='4 3'") && !mask.includes("stroke-dasharray=%274%203%27")) {
          problems.push(label + 'wrong connector dash pattern');
        }
        const swatch = document.createElement('span');
        swatch.style.color = 'var(--brand-40)';
        step.append(swatch);
        if (getComputedStyle(swatch).color !== line.backgroundColor) problems.push(label + 'wrong connector color');
        swatch.remove();
      }
      previous = rect;
    }
    if (steps.length < 2) problems.push('missing steps');
    return { visible: true, count: steps.length, problems };
  }, { selector, expectedScale });
}

module.exports = { inspectStepper, stepperHosts };
