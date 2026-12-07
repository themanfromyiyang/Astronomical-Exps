const { execFileSync, spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const standards = require('../../spec/standards.json');
const { palettes, tokens } = require('./lint-brand-palette.cjs');
const { inspectTypography } = require('./lint-page-typography.cjs');
const { inspectIcons } = require('./lint-page-icons.cjs');
const { inspectControls } = require('./lint-page-controls.cjs');
const { inspectPageLayout } = require('./lint-page-layout.cjs');
const { inspect: inspectKeyboard, selector: numericSelector } = require('./lint-windows-keyboard.cjs');
const editableNumeric = ':is(' + numericSelector + '):not(:disabled):not([readonly])';
const { viewports } = require('../../spec/rules.json')['LAYOUT-001'];

const systemDir = path.resolve(__dirname, '../..');
const repository = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: systemDir, encoding: 'utf8' });
const root = repository.status === 0 ? repository.stdout.trim() : systemDir;
const projectServer = fs.existsSync(path.join(root, 'tools/windows_keyboard_preview.py')) &&
  fs.existsSync(path.join(root, 'tools/serve.py'));
const rules = { typography: inspectTypography, icons: inspectIcons, controls: inspectControls };

function selectPages(args, cwd = root) {
  const git = (...flags) => execFileSync('git', flags, { cwd, encoding: 'utf8' });
  let base = process.env.NEW_PAGE_BASE;
  let includeNew = false;
  const paths = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--base') {
      base = args[++i];
      if (!base || base.startsWith('-')) throw Error('--base 需要一个 Git 提交或分支');
    } else if (args[i] === '--include-new') includeNew = true;
    else if (args[i].startsWith('-')) throw Error('未知参数 ' + args[i]);
    else paths.push(args[i]);
  }
  if ((includeNew || !paths.length) && (cwd !== root || repository.status === 0)) {
    if (!base) {
      // Include local commits that have not yet reached the task branch's remote.
      const upstream = spawnSync('git', ['rev-parse', '--verify', '@{upstream}'], { cwd, encoding: 'utf8' });
      const defaultRef = 'origin/' + (process.env.NEW_PAGE_DEFAULT_BRANCH || 'main');
      const upstreamRef = upstream.status === 0 ? upstream.stdout.trim() : defaultRef;
      const fork = spawnSync('git', ['merge-base', 'HEAD', upstreamRef], { cwd, encoding: 'utf8' });
      if (fork.status === 0) base = fork.stdout.trim();
      else {
        const head = spawnSync('git', ['rev-parse', '--verify', 'HEAD'], { cwd, encoding: 'utf8' });
        base = head.status === 0 ? 'HEAD' : git('hash-object', '-t', 'tree', '--stdin').trim();
      }
    }
    if (/^0+$/.test(base)) {
      // First push of a branch has no "before" SHA. Compare to its fork point.
      const branch = process.env.NEW_PAGE_DEFAULT_BRANCH;
      base = process.env.GITHUB_REF_NAME === branch
        ? git('hash-object', '-t', 'tree', '--stdin').trim()
        : git('merge-base', 'HEAD', 'origin/' + branch).trim();
    }
    const html = ['--', ':(icase)*.html', ':(icase)*.htm'];
    paths.push(...(git('diff', '--no-renames', '--diff-filter=A', '--name-only', '-z', base, ...html)
      + git('ls-files', '--others', '--exclude-standard', '-z', ...html)).split('\0').filter(Boolean));
  }
  return [...new Set(paths.map(file => {
    const rel = path.relative(cwd, fs.realpathSync(path.resolve(cwd, file)));
    if (rel.startsWith('..' + path.sep) || path.isAbsolute(rel) || !/\.html?$/i.test(rel)) {
      throw Error('请指定仓库内的 HTML 文件：' + file);
    }
    return rel.split(path.sep).join('/');
  }))].sort();
}

function serverAddress(server) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error('本地服务启动超时')), 15000);
    let output = '';
    server.once('error', reject);
    server.once('exit', code => reject(Error('本地服务退出 ' + code)));
    server.stdout.on('data', chunk => {
      output += chunk;
      const match = output.match(/http:\/\/127\.0\.0\.1:\d+\//);
      if (match) { clearTimeout(timeout); resolve(match[0]); }
    });
    server.once('close', () => clearTimeout(timeout));
  });
}

// One browser-side context for all three checks. The handle stays in the lint
// process and its Playwright execution context, without adding any page globals.
function auditContext(spec) {
  const viewScale = Math.min(innerWidth / spec.designViewport.width, innerHeight / spec.designViewport.height);
  const box = element => {
    const rect = element.getBoundingClientRect();
    return { width: rect.width / viewScale, height: rect.height / viewScale,
      left: rect.left / viewScale, right: rect.right / viewScale };
  };
  const visible = node => node.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    && node.getClientRects().length > 0;
  const describe = node => node.id ? '#' + node.id : node.localName
    + [...node.classList].slice(0, 2).map(name => '.' + name).join('')
    + ' ' + (node.getAttribute('aria-label') || node.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 38);
  function solidBackground(node) {
    for (; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.backgroundImage !== 'none' || Number(style.opacity) < 1) return null;
      if (style.backgroundColor !== 'rgba(0, 0, 0, 0)') return style.backgroundColor;
    }
    return null;
  }
  const paletteRgb = hex => 'rgb(' + hex.slice(1).match(/../g).map(pair => parseInt(pair, 16)).join(', ') + ')';
  return { spec, visible, describe, viewScale, box, solidBackground, paletteRgb };
}

async function inspectFile(browser, base, file, checks, viewport, full) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
  const page = await context.newPage();
  const problems = new Set();
  let needsKeyboard = false;
  const entry = new URL(file.split('/').map(encodeURIComponent).join('/'), base);
  // Keep an offline classroom page on the repository's local HTTP origin.
  await context.route(/^https?:\/\//, route => {
    if (new URL(route.request().url()).origin === entry.origin) return route.continue();
    problems.add('页面引用外部资源 ' + route.request().url());
    return route.abort();
  });
  page.on('pageerror', error => problems.add('页面脚本错误 ' + error.message));
  page.on('response', response => {
    if (response.status() >= 400) problems.add('HTTP ' + response.status() + ' ' + response.url());
  });
  try {
    await page.goto(entry.href, { waitUntil: 'load' });
    await page.waitForLoadState('networkidle', { timeout: 15000 });
    for (const frame of page.frames()) {
      if (frame.parentFrame() && !(await (await frame.frameElement()).isVisible())) continue;
      await frame.evaluate(() => document.fonts.ready.then(() => true));
      const scope = await frame.evaluateHandle(auditContext, { ...standards, palettes, tokens });
      try {
        for (const [name, inspect] of checks) {
          const result = await scope.evaluate(inspect);
          console.log(file + ' [' + name + '] ' + result.checked + ' 项');
          for (const message of result.problems) problems.add(name + ' ' + frame.url() + ' ' + message);
        }
      } finally { await scope.dispose(); }
      if (full) {
        const experiment = new URL(frame.url(), entry).pathname.match(/^\/experiments\/([^/]+)\//)?.[1];
        const result = await inspectPageLayout(frame, viewport, experiment);
        for (const violation of result.problems) problems.add(violation);
        console.log(file + ' [layout/brand] ' + viewport.width + '×' + viewport.height,
          '圆角已检查，分段组', result.groups, '按钮文字', result.buttons, '提示', result.tips,
          '步骤条', result.steppers, '品牌控件', result.paletteControls, frame.url());
        if (await frame.locator(editableNumeric).count()) needsKeyboard = true;
      }
    }
  } finally { await context.close(); }
  return { problems, needsKeyboard, entry };
}

async function checkNativeKeyboard(entry, file, viewport) {
  if (process.platform !== 'win32' || !projectServer) {
    throw Error('[windows-keyboard] 待项目 Windows 交互桌面验证，完整检查未通过');
  }
  const browser = await chromium.launch({ channel: 'msedge', headless: false });
  try {
    const page = await browser.newPage({ viewport });
    page.setDefaultTimeout(12000);
    await page.goto(entry.href);
    await page.waitForLoadState('networkidle');
    await page.bringToFront();
    let tested = 0;
    for (const frame of page.frames()) {
      if (frame.parentFrame() && !await (await frame.frameElement()).isVisible()) continue;
      if (!await frame.locator(editableNumeric).count()) continue;
      tested += await inspectKeyboard(page, file, frame, editableNumeric);
    }
    if (!tested) throw Error('Windows 键盘检查未操作到已发现的数字输入框');
    console.log(file + ' [windows-keyboard] ' + tested + ' 项');
  } finally { await browser.close(); }
}

async function main() {
  const [name, ...args] = process.argv.slice(2);
  const checks = Object.entries(rules).filter(([key]) => name === 'all' || name === key);
  if (!checks.length) throw Error('请选择 typography、icons 或 controls');
  const targets = process.env.NEW_PAGE_KEYBOARD_TARGETS;
  const files = targets ? selectPages(JSON.parse(targets).map(file => './' + file)) : selectPages(args);
  if (!files.length) {
    console.log('没有新增 HTML 或指定入口，本次新网页检查为 0 页'); return;
  }
  const serverArgs = projectServer ? ['tools/serve.py', '--port', '0', '--lint-pages'] :
    ['-u', '-m', 'http.server', '0', '--bind', '127.0.0.1'];
  const server = spawn(process.env.PYTHON || 'python', serverArgs,
    { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] });
  let browser;
  const windowsFiles = [];
  const full = name === 'all';
  try {
    const base = await serverAddress(server);
    browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
    for (const file of files) {
      try {
        if (full) {
          const numeric = spawnSync(process.env.PYTHON || 'python',
            [path.join(__dirname, 'lint_numeric_input.py'), path.join(root, file)], { cwd: root, stdio: 'inherit' });
          if (numeric.error) throw numeric.error;
          if (numeric.status !== 0) process.exitCode = 1;
        }
        let keyboard;
        for (const viewport of full ? viewports : [standards.designViewport]) {
          const primary = viewport.width === standards.designViewport.width;
          const result = await inspectFile(browser, base, file, primary ? checks : [], viewport, full);
          for (const problem of result.problems) {
            console.error(file + ' ' + viewport.width + ' ' + problem);
            process.exitCode = 1;
          }
          if (result.needsKeyboard && !keyboard) keyboard = { entry: result.entry, viewport };
        }
        if (keyboard && process.env.NEW_PAGE_WINDOWS_JOB === '1' && process.env.GITHUB_OUTPUT && !targets) {
          windowsFiles.push(file);
          console.log(file + ' [windows-keyboard] 转交 CI 的 Windows 键盘检查');
        } else if (keyboard) {
          await checkNativeKeyboard(keyboard.entry, file, keyboard.viewport);
        } else if (targets) {
          throw Error('未操作到 CI 在此入口发现的数字输入框');
        } else if (full) console.log(file + ' [windows-keyboard] 已加载的页面中未发现数字输入框');
      } catch (error) { console.error(file + ': ' + error.message); process.exitCode = 1; }
    }
    if (windowsFiles.length) {
      fs.appendFileSync(process.env.GITHUB_OUTPUT, 'windows_keyboard_pages=' + JSON.stringify(windowsFiles) + '\n');
    }
  } finally { server.kill(); await browser?.close(); }
}

if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { selectPages };
