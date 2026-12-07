const { measure, segmentProblems } = require('./segmented-controls.cjs');
const { inspectRoundedGeometry } = require('./lint-rounded-geometry.cjs');
const { inspectButtonType } = require('./lint-button-type.cjs');
const { inspectPalette, pages } = require('./lint-brand-palette.cjs');
const { inspectTooltips } = require('./lint-brand-tooltip.cjs');
const { inspectStepper, stepperHosts } = require('./lint-brand-stepper.cjs');
const { toleranceCssPx } = require('../../spec/rules.json')['LAYOUT-001'];

async function inspectPageLayout(frame, viewport, experiment) {
  const groups = await measure(frame);
  const problems = groups.flatMap(group => segmentProblems(group, toleranceCssPx)
    .map(message => 'segmented ' + group.name + ' ' + message));
  problems.push(...(await inspectRoundedGeometry(frame)).problems);
  const buttons = await inspectButtonType(frame, experiment);
  problems.push(...buttons.problems);
  const tips = await inspectTooltips(frame);
  for (const tip of tips) problems.push(...tip.problems);
  const stepperSelector = ['.brand-stepper', stepperHosts[experiment]].filter(Boolean).join(', ');
  const steppers = await frame.locator(stepperSelector).count();
  for (let index = 0; index < steppers; index++) {
    const result = await inspectStepper(frame, stepperSelector, viewport, index);
    problems.push(...result.problems);
  }
  const palette = await inspectPalette(frame, {
    theme: pages[experiment]?.theme,
    selectors: ['button, [role=button], .brand-action, .experiment-action, .brand-stepper > *',
      pages[experiment]?.selectors].filter(Boolean).join(', ')
  });
  for (const issue of [...palette.failures, ...palette.mismatches]) {
    problems.push('brand ' + JSON.stringify(issue));
  }
  return { problems, groups: groups.length, buttons: buttons.buttons.length,
    tips: tips.length, steppers, paletteControls: palette.checked };
}

module.exports = { inspectPageLayout };
