const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

const paletteFile = resolve(__dirname, '../../spec/BRAND_COLOR_REFERENCES.md');
const tokenByRow = new Map([
  ['主色', '--brand'], ['60', '--brand-60'], ['40', '--brand-40'],
  ['22', '--brand-22'], ['13', '--brand-13'],
  ['--brand-surface', '--brand-surface'], ['--brand-ink', '--brand-ink'],
  ['--brand-focus', '--brand-focus'], ['--brand-tooltip', '--brand-tooltip'],
]);

function readPalettes() {
  const rows = new Map();
  for (const line of readFileSync(paletteFile, 'utf8').split('\n')) {
    const [, label, first, second] = line.split('|').map(cell => cell.trim().replaceAll('`', ''));
    const token = tokenByRow.get(label);
    if (!token) continue;
    const values = [first, second].map(value => value?.toLowerCase());
    if (rows.has(token) || !values.every(value => /^#[0-9a-f]{6}$/.test(value))) {
      throw new Error('Invalid or repeated color-card row: ' + label);
    }
    rows.set(token, values);
  }
  const tokens = [...tokenByRow.values()];
  for (const token of tokens) {
    if (!rows.has(token)) throw new Error('Missing color-card row for ' + token);
  }
  return { tokens, palettes: {
    data: tokens.map(token => rows.get(token)[0]),
    analysis: tokens.map(token => rows.get(token)[1]),
  } };
}
const { tokens, palettes } = readPalettes();
const selectorsByExperiment = {
  'foucault-pendulum': '.astro-stage-progress li, .astro-stage-progress .step-number, #paramButton, #trailOverviewToggle, .fp-options button, .fp-demo-speed button, .stage-next',
  'lunar-crater-height': '.measurement-steps li, .measurement-steps b, .brand-action, .lunar-stage-actions button, .lunar-stepped-stepper button, #confirmLight, #manualClose',
  'meteor-impact': '.story-stage-progress li, .story-stage-progress b, #story button',
  'earth-circumference': '.astro-stage-progress li, .astro-stage-progress .step-number, .earth-stage-actions button, .timeline-stepper button, .orbit-transport button, .observation-orbit-axis button, .meridian-stepper button',
  'light-pollution': '#global-dimming, #close-global-dimming, #global-dimming-panel button, #detail button, .lighting-step-bar label, .lighting-step-bar label span',
  'solar-lunar-eclipses': '#stage button, #stage [role=button]',
  'newton-telescope': '.newton-objective__confirm, .newton-task-progress button, .newton-task-progress__marker, .progress-steps button, .assembly-next, .observation-tools button',
  'rocket-launch': '#chapters button, #next, #page-actions button, #controls button, #rocket-part-tabs button',
};

const { experiments } = require('../../spec/standards.json');
const themeKeys = { 'Data 08': 'data', 'Analysis 05': 'analysis' };
const pages = Object.fromEntries(experiments.map(([id, , palette]) => {
  const theme = themeKeys[palette];
  const selectors = selectorsByExperiment[id];
  if (!theme || !selectors) throw new Error('Missing palette or control selectors for ' + id);
  return [id, { theme, selectors }];
}));

// Normalize numeric CSS serialization through Chromium. Neutral text and
// transparent surfaces can sit on either palette. RGB alpha keeps the same source
// color. Derived colors and decoration are reported for review separately.
async function inspectPalette(page, { theme, selectors }) {
  return page.evaluate(({ theme, selectors, palettes, tokens }) => {
    const expectedColors = palette => new Set([...palette, '#000000', '#ffffff']);
    const rgbPattern = /rgba?\([^)]*\)/g;
    const colorPattern = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/;
    const hex = tuple => '#' + tuple.map(channel => Number(channel).toString(16).padStart(2, '0')).join('');
    const checkTokens = (element, palette) => {
      const style = getComputedStyle(element);
      return tokens.flatMap((token, index) => {
        const actual = style.getPropertyValue(token).trim().toLowerCase();
        return actual === palette[index] ? [] : [{ token, actual, expected: palette[index] }];
      });
    };
    const hosts = [...document.querySelectorAll('[data-brand-theme]')];
    const failures = hosts.length || !theme ? [] : [{ problem: 'missing theme host' }];
    for (const host of hosts) {
      const palette = palettes[theme || host.dataset.brandTheme];
      if (!palette) { failures.push({ problem: 'unknown theme', actual: host.dataset.brandTheme }); continue; }
      if (theme && host.dataset.brandTheme !== theme) failures.push({ problem: 'wrong theme', expected: theme, actual: host.dataset.brandTheme });
      failures.push(...checkTokens(host, palette));
    }
    const mismatches = [];
    let checked = 0;
    for (const element of document.querySelectorAll(selectors)) {
      const style = getComputedStyle(element);
      if (!element.getClientRects().length || style.visibility !== 'visible' || element.closest('[hidden],[inert]')) continue;
      checked++;
      const key = element.id ? '#' + element.id : element.localName + [...element.classList].map(name => '.' + name).join('');
      const label = element.getAttribute('aria-label') || element.textContent.trim().replace(/\s+/g, ' ').slice(0, 80);
      const actualTheme = element.closest('[data-brand-theme]')?.dataset.brandTheme;
      const palette = palettes[theme || actualTheme];
      if (!palette || (theme && actualTheme !== theme)) {
        failures.push({ control: key, problem: 'control outside its required theme' });
        continue;
      }
      failures.push(...checkTokens(element, palette).map(issue => ({ control: key, ...issue })));
      const expected = expectedColors(palette);
      const values = { color: style.color, backgroundColor: style.backgroundColor, backgroundImage: style.backgroundImage.replace(/url\("(?:[^"\\]|\\.)*"\)/g, '') };
      for (const side of ['Top','Right','Bottom','Left']) {
        if (parseFloat(style['border' + side + 'Width']) > 0) values['border' + side + 'Color'] = style['border' + side + 'Color'];
      }
      for (const [property, value] of Object.entries(values)) {
        for (const match of value.matchAll(rgbPattern)) {
          const channels = colorPattern.exec(match[0]);
          if (!channels || Number(channels[4]) === 0) continue;
          const actual = hex(channels.slice(1, 4));
          if (!expected.has(actual)) mismatches.push({ control: key, label, property, actual });
        }
        if (/\b(?:color|oklch|oklab|lab|lch)\(/.test(value)) {
          mismatches.push({ control: key, label, property, actual: value, problem: 'derived color requires source audit' });
        }
      }
    }
    return { checked, failures, mismatches };
  }, { theme, selectors, palettes, tokens });
}

module.exports = { inspectPalette, pages, tokens, palettes };
