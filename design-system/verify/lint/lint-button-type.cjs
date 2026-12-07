const { fontRoles, fontSizesPx } = require('../../spec/standards.json');

// The rocket's upper-right button advances the lesson. The other registered
// buttons act within their page, including confirmation and reset in a dialog.
const actions = {
  'foucault-pendulum': '.stage-next, #paramButton, .fp-parameter-settings footer button',
  'lunar-crater-height': '.lunar-stage-actions button, #manualConfirm, .step-guide button',
  'meteor-impact': '#start, #back, #fire, #retry, #continue-experiment',
  'earth-circumference': '.earth-stage-actions .stage-next',
  'light-pollution': 'aside #detail',
  'solar-lunar-eclipses': '#courseNext, #enter, #back, #continuousPlay, #restartEvent',
  'newton-telescope': '.actions .start-button, .actions .reset-button, #finish-mirrors, #finish-assembly, [data-rotation-next], .assembly-next, .assembly-reset, .observation-open, .observation-reset, .newton-objective__confirm, .newton-completion-actions button',
  'rocket-launch': '#page-actions button, .rocket-assembly-completion .completion-confirm'
};

async function inspectButtonType(page, experiment) {
  const navigation = '.experiment-layout__status .experiment-action';
  const groups = [
    [[actions[experiment], '.experiment-action:not(' + navigation + ')'].filter(Boolean).join(', '), '当页主次操作'],
    [experiment === 'rocket-launch' ? navigation + ', #next.rocket-next-action' : navigation, '右上跨页导航']
  ];
  const problems = [];
  const buttons = [];
  for (const [selector, name] of groups) {
    const role = fontRoles.find(item => item.name === name);
    const readings = await page.locator(selector).evaluateAll((elements, pixels) => elements.flatMap(element => {
      const labels = [];
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const label = node.textContent.trim();
        if (label && !node.parentElement.closest('svg')) {
          labels.push({ label, style: getComputedStyle(node.parentElement) });
        }
      }
      if (!labels.length) return [];
      // Resolve the design size in the same stage or dialog. Some stages scale
      // 1600 logical pixels to 1920, while overlays size type in viewport units.
      const probe = document.createElement('span');
      probe.style.cssText = 'display:none !important;font-size:calc(' + pixels + ' * var(--type-unit)) !important';
      element.append(probe);
      try {
        const expected = getComputedStyle(probe).fontSize;
        return labels.map(({ label, style }) => ({ label, size: style.fontSize, expected, weight: style.fontWeight }));
      } finally {
        probe.remove();
      }
    }), fontSizesPx[role.sizeToken]);
    for (const reading of readings) {
      buttons.push({ role: name, ...reading });
      if (reading.size !== reading.expected || reading.weight !== String(role.fontWeight)) {
        problems.push(reading.label + ': ' + reading.size + '/' + reading.weight +
          ', expected ' + reading.expected + '/' + role.fontWeight);
      }
    }
  }
  return { buttons, problems };
}

module.exports = { inspectButtonType };
