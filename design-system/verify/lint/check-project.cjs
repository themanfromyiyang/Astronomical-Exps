const { spawnSync } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '../../..');
const python = process.env.PYTHON || 'python';
// Each task owns the npm lint commands it covers. A new lint must join the
// default gate or explicitly declare how its page/device coverage is reached.
const tasks = [
  [['lint:typography', 'lint:icons', 'lint:controls', 'lint:windows-keyboard'], process.execPath,
    [path.join(__dirname, 'lint-new-pages.cjs'), 'all', '--include-new', ...process.argv.slice(2)]],
  [['lint:numeric-input'], python, ['design-system/verify/lint/lint_numeric_input.py']],
  [[], python, ['tools/check.py']],
  [[], process.execPath, [path.join(__dirname, 'check.cjs'), '--project']],
  // Strict brand lint also executes the registered layout and interaction scenarios.
  [['lint:layout', 'lint:brand'], process.execPath, [path.join(__dirname, 'lint-segmented-layout.cjs'), '--brand-colors',
    ...(process.env.FULL_EXPERIMENT_LINT === '1' ? [] : ['--page-scenarios', '--include-new', ...process.argv.slice(2)])]]
];

const covered = new Set(tasks.flatMap(([commands]) => commands));
for (const name of Object.keys(require('../../../package.json').scripts)) {
  if (name.startsWith('lint:') && !covered.has(name)) {
    console.error(name + ' 尚未接入 npm run check，请登记执行方式和页面覆盖范围');
    process.exitCode = 1;
  }
}
for (const [names, command, args] of tasks) {
  console.log('[check]', names.length ? names.join(' / ') : path.relative(root, path.resolve(root, args[0])));
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) process.exitCode = 1;
}
