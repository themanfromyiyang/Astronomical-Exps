function inspectControls({ spec, visible, describe, box, paletteRgb }) {
  const selector = 'button, input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=radio], [role=switch], [role=slider], .experiment-action, .brand-action';
  const { layoutPx, iconGeometry } = spec;
  const problems = [];
  let checked = 0;
  const isRound = (style, rect) => Math.abs(rect.width - rect.height) < 1 &&
    ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'].every(key => {
      const radius = style[key];
      const width = parseFloat(style.width) || rect.width;
      return radius.endsWith('%') ? parseFloat(radius) >= 50 : parseFloat(radius) >= width / 2 - 1;
    });
  for (const control of document.querySelectorAll(selector)) {
    if (!visible(control)) continue;
    checked++;
    const fail = message => problems.push(describe(control) + ' ' + message);
    const style = getComputedStyle(control);
    const rect = box(control);
    const disabled = control.matches(':disabled, [aria-disabled=true]');
    if (!disabled && control.tabIndex < 0 && !control.closest('[role=tablist], [role=radiogroup], [role=toolbar]')) {
      fail('控件需要支持键盘聚焦');
    }
    if (control.matches('[role=switch],[role=radio]') && !control.matches('input') &&
      !['true','false'].includes(control.getAttribute('aria-checked'))) fail('缺少开关或单选状态 aria-checked');
    if (control.matches('[role=tab]') && !['true','false'].includes(control.getAttribute('aria-selected'))) {
      fail('页签需要声明 aria-selected');
    }
    const button = control.matches('button,[role=button],input:is([type=button],[type=reset],[type=submit],[type=image]),.experiment-action,.brand-action');
    if (!button) {
      if (control.matches('input[type=number],input[data-numeric],input[data-longitude]')) {
        const fractional = control.step === 'any' || (control.step && !Number.isInteger(Number(control.step)));
        if (!['numeric', 'decimal'].includes(control.inputMode) || (fractional && control.inputMode !== 'decimal')) {
          fail('数值输入框需要匹配精度的 inputmode');
        }
      }
      const labelled = control.labels?.length || control.getAttribute('aria-label')?.trim() ||
        control.getAttribute('aria-labelledby')?.split(/\s+/).some(id => document.getElementById(id)?.textContent.trim()) ||
        control.title || control.innerText?.trim();
      if (!labelled) fail('输入或选择控件需要可识别的标签');
      continue;
    }
    const icon = [...control.querySelectorAll('svg,img,[data-ui-icon]')].find(visible);
    const label = control.innerText?.trim() || control.value?.trim();
    const iconOnly = control.matches('.experiment-action--icon-only,.brand-action--icon-only,[type=image]') || !label;
    const labelledBy = (control.getAttribute('aria-labelledby') || '').split(/\s+/)
      .some(id => id && document.getElementById(id)?.textContent.trim());
    const accessible = labelledBy || control.getAttribute('aria-label')?.trim() || control.title ||
      control.querySelector('img[alt]')?.alt.trim() || control.alt?.trim() || label;
    if (iconOnly && !accessible) fail('纯图标按钮需要可访问名称');
    const pageAction = control.matches('.experiment-action,.brand-action--primary,.brand-action--secondary')
      || control.closest('.experiment-layout__actions');
    if (pageAction) {
      const primary = control.matches('.experiment-action--primary,.brand-action--primary');
      const minWidth = iconOnly || isRound(style, rect) ? layoutPx['action-height'] :
        layoutPx[primary ? 'primary-width' : 'secondary-width'];
      if (rect.height + 1 < layoutPx['action-height'] || rect.width + 1 < minWidth) {
        fail('页面操作热区 ' + rect.width.toFixed(1) + '×' + rect.height.toFixed(1) +
          '，至少 ' + minWidth + '×' + layoutPx['action-height']);
      }
    }
    if (iconOnly) {
      if (Math.min(rect.width, rect.height) + 1 < iconGeometry.minTargetPx) fail('图标按钮热区过小');
      // The public page-layout icon-only variant explicitly supports a square target.
      if (!control.matches('.experiment-action--icon-only') && !isRound(style, rect)) fail('独立纯图标按钮应为圆形');
    } else if (icon) {
      const walker = document.createTreeWalker(control, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = walker.currentNode;
        if (!text.textContent.trim() || text.parentElement.closest('svg') || !visible(text.parentElement)) continue;
        const range = document.createRange();
        range.selectNodeContents(text);
        if (icon.getBoundingClientRect().right > range.getBoundingClientRect().left + 1) fail('图标应排在文字前面');
        break;
      }
    }
    const theme = control.closest('[data-brand-theme]')?.dataset.brandTheme;
    const palettes = theme ? [spec.palettes[theme] || []] : Object.values(spec.palettes);
    const allowed = new Set(palettes.flat().map(paletteRgb));
    // A host may use its own classes. Judge the rendered control surface.
    const surface = [style.color, style.backgroundColor, style.backgroundImage,
      ...['Top','Bottom','Left','Right'].filter(side => parseFloat(style['border' + side + 'Width']) > 0)
        .map(side => style['border' + side + 'Color'])].join(' ').replace(/url\("[^"]*"\)/g, '');
    if (!disabled && ![...allowed].some(color => surface.includes(color))) fail('按钮文字、底色或描边应使用登记的主题色');
    const neutral = new Set(['rgb(0, 0, 0)', 'rgb(255, 255, 255)']);
    for (const color of new Set(surface.match(/rgb\(\d+, \d+, \d+\)/g))) {
      if (!allowed.has(color) && !neutral.has(color)) fail('按钮颜色未列入主题色板：' + color);
    }
    if (control.matches('.experiment-action--primary,.brand-action--primary') && !disabled) {
      const ink = palettes.some(palette => palette.length && style.color === paletteRgb(palette[spec.tokens.indexOf('--brand-ink')]));
      if (!ink) fail('主操作的浅色表面应配主题深墨色文字');
      if (style.backgroundImage === 'none' && !palettes.some(palette => palette.length &&
        ['--brand-13','--brand-22','--brand-40','--brand-60'].some(token =>
          style.backgroundColor === paletteRgb(palette[spec.tokens.indexOf(token)])))) fail('主操作应使用主题浅色表面');
    }
  }
  for (const host of document.querySelectorAll('.brand-stepper')) {
    if (!visible(host)) continue;
    checked++;
    const expected = spec.horizontalStepper;
    const steps = [...host.children].filter(visible);
    const current = steps.filter(step => step.matches('[aria-current=step]')).length;
    if (steps.length < 2 || current > 1 || (!current && !steps.every(step => step.matches('.done,.step-done,.brand-stepper--done')))) {
      problems.push(describe(host) + ' 检查步骤数量和当前步骤');
    }
    let previous;
    for (const step of steps) {
      const rect = box(step);
      const mark = step.querySelector(':scope > b, :scope > .step-number');
      const marker = mark && box(mark);
      if (Math.abs(rect.height - expected.height) > 1 || !marker ||
          Math.abs(marker.width - expected.markerDiameter) > 1 || Math.abs(marker.height - expected.markerDiameter) > 1) {
        problems.push(describe(step) + ' 步骤高度或圆标尺寸不符合规范');
      }
      if (previous && Math.abs(rect.left - previous.right - expected.gap) > 1) problems.push(describe(step) + ' 步骤间距错误');
      previous = rect;
    }
  }
  for (const host of document.querySelectorAll('.experiment-compact-toast,.experiment-compact-field,.brand-quantity')) {
    if (!visible(host)) continue;
    checked++;
    const style = getComputedStyle(host);
    if (parseFloat(style.borderTopLeftRadius) < parseFloat(style.height) / 2 - 1) {
      problems.push(describe(host) + ' 应使用胶囊外形');
    }
    if (host.matches('.experiment-compact-field') && !host.querySelector('input')) problems.push(describe(host) + ' 行内测量控件缺少输入框');
    if (host.matches('.experiment-compact-toast') && !host.matches('[role=status],[role=alert],[aria-live=polite],[aria-live=assertive]')) {
      problems.push(describe(host) + ' Toast 缺少状态播报');
    }
  }
  for (const group of document.querySelectorAll('.experiment-layout__actions')) {
    const buttons = [...group.querySelectorAll(selector)].filter(visible);
    const primary = buttons.find(control => control.matches('.experiment-action--primary,.brand-action--primary'));
    if (!primary) continue;
    const edge = primary.getBoundingClientRect().left;
    if (buttons.some(control => control !== primary && control.getBoundingClientRect().right > edge + 1)) {
      problems.push(describe(group) + ' 主按钮应在最右侧，与次按钮分开');
    }
  }
  return { checked, problems };
}
module.exports = { inspectControls };
