const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { selectPages } = require('./lint-new-pages.cjs');

test('the default check forwards target and discovered pages, keeps running after failure and rejects an unregistered lint', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'default-page-check-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'design-system/verify/lint');
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(path.join(root, 'tools'));
  const runner = 'design-system/verify/lint/check-project.cjs';
  assert.equal(require('../../../package.json').scripts.check, 'node ' + runner);
  fs.copyFileSync(path.join(__dirname, 'check-project.cjs'), path.join(root, runner));
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ scripts: { 'lint:future': 'node future.cjs' } }));
  fs.writeFileSync(path.join(dir, 'lint-new-pages.cjs'), 'console.log(process.argv.slice(2).join(" "))');
  fs.writeFileSync(path.join(dir, 'lint_numeric_input.py'), '');
  fs.writeFileSync(path.join(root, 'tools/check.py'), '');
  fs.writeFileSync(path.join(dir, 'check.cjs'), '');
  fs.writeFileSync(path.join(dir, 'lint-segmented-layout.cjs'), 'console.log(process.argv.slice(2).join(" "))');
  const run = (full = '0') => spawnSync(process.execPath, [runner, 'new.html'],
    { cwd: root, env: { ...process.env, FULL_EXPERIMENT_LINT: full }, encoding: 'utf8' });
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.stdout, /all --include-new new\.html/);
  assert.match(result.stdout, /--brand-colors --page-scenarios --include-new new\.html/);
  assert.match(result.stderr, /lint:future/);
  fs.writeFileSync(path.join(root, 'package.json'), '{"scripts":{}}');
  assert.equal(run().status, 0);
  const ci = run('1');
  assert.equal(ci.status, 0);
  assert.match(ci.stdout, /^--brand-colors$/m);
  fs.appendFileSync(path.join(dir, 'lint-new-pages.cjs'), '; process.exitCode = 1');
  const failed = run();
  assert.equal(failed.status, 1);
  assert.match(failed.stdout, /--brand-colors/);
});

test('finds staged, untracked and branch-added pages, including nested Unicode paths', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'page-lint-git-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: dir });
  git('init', '-q');
  fs.writeFileSync(path.join(dir, 'existing.html'), 'old');
  git('add', '.');
  assert.deepEqual(selectPages([], dir), ['existing.html']);
  const commit = () => git('-c', 'user.email=test@example.org', '-c', 'user.name=Test', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'fixture');
  commit();
  const base = git('rev-parse', 'HEAD').toString().trim();
  fs.writeFileSync(path.join(dir, 'existing.html'), 'changed');
  fs.writeFileSync(path.join(dir, 'committed.html'), 'new');
  git('add', '.');
  commit();
  fs.mkdirSync(path.join(dir, '子目录'));
  fs.writeFileSync(path.join(dir, '子目录', '新 页面.HTML'), 'new');
  fs.writeFileSync(path.join(dir, 'staged.htm'), 'new');
  git('add', 'staged.htm');
  assert.deepEqual(selectPages(['--base', 'HEAD'], dir), ['staged.htm', '子目录/新 页面.HTML']);
  assert.deepEqual(selectPages(['--base', base], dir), ['committed.html', 'staged.htm', '子目录/新 页面.HTML']);
  assert.deepEqual(selectPages(['--include-new', '--base', base, 'existing.html'], dir),
    ['committed.html', 'existing.html', 'staged.htm', '子目录/新 页面.HTML']);
});

test('rendered pages pass independently of filename and each lint identifies its own violation', t => {
  const root = path.resolve(__dirname, '../../..');
  const artifacts = path.join(root, 'artifacts');
  fs.mkdirSync(artifacts, { recursive: true });
  const dir = fs.mkdtempSync(path.join(artifacts, 'page-lint-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const files = ['合规 页面.html', '违规.html'].map(name => path.join(dir, name));
  const fixture = [
    '<!doctype html><meta charset=utf-8>',
    '<link rel=stylesheet href="/shared/typography/typography.css">',
    '<link rel=stylesheet href="/shared/components/brand-themes.css">',
    '<link rel=stylesheet href="/shared/components/brand-controls.css">',
    '<style>h1{font-size:var(--type-title);font-weight:500}p{font-size:var(--type-body);line-height:var(--type-leading)}',
    'output{font-size:var(--type-number);font-weight:500}button{--icon-strong:var(--brand-13);--icon-soft:var(--brand-60)}</style>',
    '<body data-brand-theme=data><h1>实验标题</h1><p>正文说明</p>',
    '<output>36.42 °</output>',
    '<button class="brand-action brand-action--icon-only" aria-label="播放">',
    '<svg width="24" height="24" viewBox="0 0 16 16"><use href="/design-system/library/icons/duotone.svg#play"/></svg></button>',
    '<svg aria-label="科学轨迹" width="300" height="100"><path d="M0 0L20 20" fill="none" stroke="red"/></svg>',
    '<div hidden><button>隐藏控件</button></div>'
  ].join('\n');
  fs.writeFileSync(files[0], fixture);
  fs.writeFileSync(files[1], fixture.replace('font-weight:500', 'font-weight:400').replace('36.42 °', '36.42°')
    .replace('width="24"', 'width="17"').replace('#play', '#missing')
    .replace('aria-label="播放"', 'style="border-radius:0;--brand-focus:#ff0000"')
    + '<style>@media(max-width:1300px){#corners{border-radius:20px / 5px}}</style>'
    + '<div id="corners" style="width:90px;height:45px"></div>'
    + '<template><input type="number" step="0.1"></template>');
  const run = (file, env = {}) => spawnSync(process.execPath, [path.join(__dirname, 'lint-new-pages.cjs'), 'all', file],
    { cwd: root, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 90000 });
  const good = run(files[0]);
  assert.equal(good.status, 0, good.stderr);
  for (const [domain, count] of [['typography', 3], ['icons', 1], ['controls', 1]]) {
    assert.ok(good.stdout.includes('[' + domain + '] ' + count + ' 项'), good.stdout);
  }
  for (const size of ['1920×1080', '1280×720']) assert.ok(good.stdout.includes('[layout/brand] ' + size), good.stdout);
  const bad = run(files[1]);
  assert.equal(bad.status, 1, bad.stderr);
  for (const reason of ['一级标题', '数值与单位', '图标档位', '找不到图标', '可访问名称', '圆形']) assert.ok(bad.stderr.includes(reason), bad.stderr);
  assert.match(bad.stderr, /1280 #corners.*unequal corner radii/);
  assert.match(bad.stderr, /brand .*--brand-focus/);
  assert.match(bad.stdout, /use inputmode="decimal"/);
  const ciOutput = path.join(dir, 'job-output');
  fs.writeFileSync(files[0], fixture + '<input type="number" aria-label="角度" inputmode="decimal" step=".1">');
  const delegated = run(files[0], { NEW_PAGE_WINDOWS_JOB: '1', GITHUB_OUTPUT: ciOutput });
  assert.equal(delegated.status, 0, delegated.stderr);
  const targets = JSON.stringify([path.relative(root, files[0]).split(path.sep).join('/')]);
  assert.equal(fs.readFileSync(ciOutput, 'utf8').trim(), 'windows_keyboard_pages=' + targets);
  fs.writeFileSync(files[0], fixture);
  const missing = run(files[0], { NEW_PAGE_KEYBOARD_TARGETS: targets });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /未操作到 CI 在此入口发现的数字输入框/);
});
