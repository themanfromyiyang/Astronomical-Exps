const assert = require('node:assert/strict');
const { readFileSync, readdirSync, existsSync, statSync } = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { root } = require('../server.cjs');
const { localDataSource, controlSprite } = require('../../build/local-data.cjs');

const read = (file) => readFileSync(path.join(root, file), 'utf8');
const data = (file) => JSON.parse(read(file));

function checkedLocal(file, ref, zones) {
  if (/^(?:data:|#)/i.test(ref)) return;
  assert(!/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(ref), file + ': remote resource ' + ref);
  const clean = ref.split(/[?#]/)[0];
  if (!clean) return;
  const target = path.resolve(root, path.dirname(file), clean);
  assert(zones.includes(path.relative(root, target).split(path.sep)[0]), file + ': resource outside allowed directories ' + ref);
  assert(existsSync(target) && statSync(target).isFile(), file + ': missing ' + ref);
}

function visit(dir, zones) {
  for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const file = dir + '/' + entry.name;
    if (entry.isDirectory()) { visit(file, zones); continue; }
    if (!/\.(?:css|html)$/.test(file)) continue;
    const content = read(file);
    for (const [, ref] of content.matchAll(/\b(?:href|src|data-sprite)\s*=\s*["']([^"']+)["']/gi)) {
      checkedLocal(file, ref, zones);
    }
    for (const [, doubleQuoted, singleQuoted, bare] of content.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]+))\s*\)/gi)) {
      checkedLocal(file, doubleQuoted ?? singleQuoted ?? bare, zones);
    }
    for (const [, ref] of content.matchAll(/@import\s+["']([^"']+)["']/gi)) {
      checkedLocal(file, ref, zones);
    }
  }
}

visit('library', ['library']);
visit('site', ['site', 'library', 'spec']);
assert(read('site/local-data.js').replace(/\r\n/g, '\n') === localDataSource(),
  'Local site data is stale: run npm run prepare:local');
assert.equal(read('library/icons/duotone.svg').replace(/\r\n/g, '\n'), controlSprite(), 'Run npm run prepare:local to refresh the icon sprite');
const roles = data('spec/standards.json');
const typography = read('library/typography/typography.css');
const fonts = data('library/typography/fonts/manifest.json');
for (const font of fonts.fonts) {
  const file = path.join(root, 'library/typography/fonts', font.file);
  assert.equal(statSync(file).size, font.bytes, font.file);
  assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), font.sha256, font.file);
}
for (const [, , token, weight] of roles.fontRoles) {
  assert(typography.includes(token + ':'), 'unknown typography token: ' + token);
  assert(fonts.fonts.some((font) => font.weight === weight), 'unavailable font weight: ' + weight);
}
const experiments = new Set(roles.experiments.map(([name]) => name));
assert.equal(experiments.size, 8);
const icons = data('site/icon-inventory.json');
for (const item of icons) {
  assert(experiments.has(item.experiment) && item.source.startsWith('experiments/' + item.experiment + '/'));
  if (item.preview) checkedLocal('site/icons.html', item.preview, ['site']);
}
for (const [id, rule] of Object.entries(data('spec/rules.json'))) {
  assert.match(id, /^[A-Z]+-\d{3}$/);
  assert(rule.title && rule.scope && rule.criteria && rule.viewports.length > 0);
  checkedLocal('README.md', rule.example, ['site']);
}
console.log('PASS: local HTML/CSS assets, font integrity and tokens, icon inventory, rule references');
