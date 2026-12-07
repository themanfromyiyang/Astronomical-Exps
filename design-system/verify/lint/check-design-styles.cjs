const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { tokens, palettes } = require('./lint-brand-palette.cjs');

// These shared stylesheets declare their design tokens in flat CSS rules.
// Check the declaration on its intended selector, including later overrides.
function declarations(css, selector) {
  const values = new Map();
  for (const [, selectors, body] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selectors.split(',').some(part => part.trim() === selector)) continue;
    for (const [, key, value] of body.matchAll(/(?:^|;)\s*([\w-]+)\s*:\s*([^;]+)/g)) {
      values.set(key, value.trim());
    }
  }
  return values;
}

function luminance(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map(pair => {
    const value = parseInt(pair, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function checkDesignStyles(directory, spec) {
  const read = file => readFileSync(path.join(directory, file), 'utf8');
  const type = declarations(read('typography/typography.css'), ':root');
  const layoutCss = read('components/experiment-layout.css');
  const layout = declarations(layoutCss, '.experiment-layout');
  const colors = read('components/brand-themes.css');
  const check = (actual, expected, key) => assert.equal(actual, expected, directory + ': ' + key);
  check(type.get('--font-ui')?.split(',')[0].replace(/["']/g, ''), spec.fontFamily, '--font-ui');
  for (const [token, px] of Object.entries(spec.fontSizesPx)) {
    check(type.get(token)?.replace(/\s/g, ''), 'calc(' + px + '*var(--type-unit))', token);
  }
  for (const [name, px] of Object.entries(spec.layoutPx)) {
    const token = '--experiment-layout-' + name;
    check(layout.get(token)?.replace(/\s/g, ''), 'calc(' + px + '*var(--experiment-layout-unit))', token);
  }
  for (const role of spec.fontRoles.filter(role => role.sharedLayoutSelector)) {
    check(declarations(layoutCss, role.sharedLayoutSelector).get('font-weight'), String(role.fontWeight), role.name);
  }
  for (const [theme, palette] of Object.entries(palettes)) {
    const values = declarations(colors, '[data-brand-theme="' + theme + '"]');
    tokens.forEach((token, index) => check(values.get(token)?.toLowerCase(), palette[index], theme + ' ' + token));
    for (const pair of spec.iconContrast.solidSurfaces) {
      const background = luminance(values.get(pair.background));
      for (const [role, minimum] of [['strong', spec.iconContrast.minStrong], ['soft', spec.iconContrast.minSoft]]) {
        const ink = luminance(values.get(pair[role]));
        const ratio = (Math.max(ink, background) + 0.05) / (Math.min(ink, background) + 0.05);
        assert(ratio >= minimum, theme + ' ' + pair[role] + ' on ' + pair.background + ': contrast ' + ratio.toFixed(2));
      }
    }
  }
}

function checkExperimentType(project, spec) {
  for (const [id, , , , entry] of spec.experiments) {
    const sheet = path.join(project, 'experiments', id, path.dirname(entry), 'typography.css');
    const css = readFileSync(sheet, 'utf8');
    assert(!/var\(\s*--type-action\b/.test(css), sheet + ': use the current button size token');
    for (const role of spec.fontRoles.filter(role => role.experimentSelector || role.experimentSelectors)) {
      const selector = role.experimentSelector || role.experimentSelectors[id];
      assert(selector, id + ': missing selector for ' + role.name);
      const values = declarations(css, selector);
      const label = sheet + ' ' + selector;
      assert.equal(values.get('font-size'), 'var(' + role.sizeToken + ')', label + ' font-size');
      assert.equal(values.get('font-weight'), String(role.fontWeight), label + ' font-weight');
    }
  }
}

module.exports = { checkDesignStyles, checkExperimentType };
