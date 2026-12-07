const selectors = '[role=tablist], [role=radiogroup], .lighting-step-bar, .segmented, .segments, [data-segmented-control]';

async function measure(page) {
  return page.evaluate(selector => {
    const visible = element => {
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && getComputedStyle(element).visibility === 'visible';
    };
    const optionSelector = 'button, label, [role=tab], [role=radio]';
    return [...document.querySelectorAll(selector)].flatMap(group => {
      if (!visible(group)) return [];
      const options = [...group.children].filter(child => child.matches(optionSelector) && visible(child));
      if (options.length < 2) return [];
      const surfaces = options.map(option => option.matches('label')
        ? option.querySelector('input[type=radio] + span') || option : option);
      const rects = surfaces.map(surface => surface.getBoundingClientRect()).sort((a, b) => a.left - b.left);
      const first = rects[0];
      const last = rects.at(-1);
      if (last.left - first.left < 1 ||
        rects.some(rect => rect.top >= first.bottom || rect.bottom <= first.top)) return [];
      const frame = group.getBoundingClientRect();
      const gaps = rects.slice(1).map((rect, i) => rect.left - rects[i].right);
      const name = group.getAttribute('aria-label') ||
        group.closest('fieldset')?.querySelector('legend')?.textContent?.trim() ||
        group.id || group.className;
      return [{
        name, options: options.map(option => option.getAttribute('aria-label') || option.textContent.trim()),
        left: first.left - frame.left, right: frame.right - last.right,
        top: Math.min(...rects.map(rect => rect.top)) - frame.top,
        bottom: frame.bottom - Math.max(...rects.map(rect => rect.bottom)), gaps
      }];
    });
  }, selectors);
}

function segmentProblems(group, tolerance) {
  const problems = [];
  if (Math.abs(group.left - group.right) > tolerance) problems.push('asymmetric-inline-inset');
  if (Math.min(group.left, group.right, group.top, group.bottom) < -tolerance) problems.push('surface-outside-frame');
  if (Math.min(...group.gaps) < -tolerance) problems.push('overlapping-options');
  if (Math.max(...group.gaps) - Math.min(...group.gaps) > tolerance) problems.push('uneven-option-gaps');
  return problems;
}

module.exports = { measure, segmentProblems };
