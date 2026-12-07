async function inspectTypography({ spec, visible, describe, viewScale, solidBackground, paletteRgb }) {
  const problems = new Set();
  const roleByName = new Map(spec.fontRoles.map(role => [role.name, role]));
  const sizes = new Set(spec.fontRoles.map(role => spec.fontSizesPx[role.sizeToken]));
  const weights = new Set(spec.fontRoles.map(role => role.fontWeight));
  const families = new Map();
  const transforms = new WeakMap();
  const normalized = name => name.trim().replace(/^["']|["']$/g, '').toLowerCase();
  function transform(node) {
    if (!node) return new DOMMatrix();
    if (transforms.has(node)) return transforms.get(node);
    const style = getComputedStyle(node);
    const zoom = Number(style.zoom) || 1;
    const [sx, sy = sx] = style.scale === 'none' ? [1] : style.scale.split(' ').map(Number);
    const local = new DOMMatrix(style.transform === 'none' ? undefined : style.transform);
    const matrix = transform(node.parentElement).scale(zoom * sx, zoom * sy).multiply(local);
    transforms.set(node, matrix);
    return matrix;
  }
  const roles = [
    ['.experiment-layout__status .experiment-action', '右上跨页导航'],
    ['h1, [role="heading"][aria-level="1"], .experiment-layout__title', '一级标题'],
    ['.experiment-layout__subtitle, .subtitle', '副标题'],
    ['small', '辅助信息'],
    ['output', '数字读数'],
    ['.experiment-action, .brand-action, button, [role="button"], input:is([type="button"],[type="submit"],[type="reset"])', '当页主次操作'],
    ['p, body', '正文']
  ];
  function textRole(node) {
    for (let host = node; host; host = host.parentElement) {
      if (host.hasAttribute('data-type-role')) return [host.dataset.typeRole, host];
      // The body provides defaults. A generic span/div can also display a label
      // or readout, so only assign the body role to its own direct text.
      if (host === document.body && host !== node) break;
      const match = roles.find(([selector]) => host.matches(selector));
      if (!match) continue;
      if (host.matches('output') && !/\d/.test(host.value)) return [];
      if (host.closest('.brand-stepper,.brand-quantity-group,[role="tablist"],[role="radiogroup"]')
        && match[1] === '当页主次操作') return [];
      return [match[1], host];
    }
    return [];
  }
  const elements = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode.parentElement;
    if (node instanceof HTMLElement && walker.currentNode.textContent.trim()
      && !node.closest('style, script, noscript, option, textarea') && visible(node)) elements.add(node);
  }
  for (const field of document.querySelectorAll('select, textarea, input:not([type=hidden])')) {
    if (visible(field) && (field.matches('select,textarea') || field.placeholder ||
      (!field.matches('[type=range],[type=checkbox],[type=radio],[type=color],[type=file]') && field.value))) elements.add(field);
  }
  for (const node of elements) {
    const style = getComputedStyle(node);
    const fail = message => problems.add(describe(node) + ' ' + message);
    const palette = spec.palettes[node.closest('[data-brand-theme]')?.dataset.brandTheme];
    if (palette && !node.closest(':disabled,[aria-disabled=true]')) {
      const color = token => paletteRgb(palette[spec.tokens.indexOf(token)]);
      const bg = solidBackground(node);
      if (bg === color('--brand-13') && style.color !== color('--brand-ink')) fail('主题浅底应使用深墨色文字');
      if (bg === color('--brand-surface') && style.color !== color('--brand-13')) fail('主题深底应使用浅色文字');
    }
    const [name, host] = textRole(node);
    const role = roleByName.get(name);
    if (name !== undefined && !role) fail('未知文字角色 ' + name);
    const family = normalized(style.fontFamily.split(',')[0]);
    if (family !== normalized(spec.fontFamily)) fail('字体 ' + style.fontFamily + '，应为 ' + spec.fontFamily);
    else if (!families.has(style.fontWeight)) {
      families.set(style.fontWeight, (node.value || node.textContent || node.placeholder || '0').slice(0, 80));
    }
    const matrix = transform(node);
    const scale = Math.hypot(matrix.c, matrix.d) / viewScale;
    const px = parseFloat(style.fontSize) * scale;
    const weight = Number(style.fontWeight);
    if (role) {
      const expected = spec.fontSizesPx[role.sizeToken];
      if (Math.abs(px - expected) > 0.6 || weight !== role.fontWeight) {
        fail(name + ' 实测 ' + px.toFixed(1) + 'px/' + weight + '，应为 ' + expected + 'px/' + role.fontWeight);
      }
      if (name === '正文') {
        const leading = parseFloat(style.lineHeight) * scale;
        const expectedLeading = spec.fontSizesPx['--type-leading'];
        if (!Number.isFinite(leading) || Math.abs(leading - expectedLeading) > 0.6) fail('正文行高应为 ' + expectedLeading + 'px');
      }
      if (name === '数字读数') {
        if (!style.fontVariantNumeric.includes('tabular-nums')) fail('数字读数应使用 tabular-nums');
        if (/\d(?![Ee][+-]?\d)(?:[%°℃℉‰]|\p{L})/u.test(host.textContent.trim())) fail('数值与单位之间需要空格');
      }
    } else {
      if (!weights.has(weight)) fail('字重 ' + weight + ' 未列入字阶');
      if (![...sizes].some(size => Math.abs(size - px) <= 0.6)) fail('字号 ' + px.toFixed(1) + 'px 未列入字阶');
    }
  }
  for (const [weight, sample] of families) {
    const faces = await document.fonts.load(weight + ' 24px "' + spec.fontFamily + '"', sample);
    const exact = faces.some(face => {
      const [min, max = min] = face.weight.split(' ').map(value => Number(({ normal: 400, bold: 700 })[value] || value));
      return face.status === 'loaded' && +weight >= min && +weight <= max;
    });
    if (!exact) problems.add(spec.fontFamily + ' 缺少可加载的 ' + weight + ' 字重');
  }
  return { checked: elements.size, problems: [...problems] };
}
module.exports = { inspectTypography };
