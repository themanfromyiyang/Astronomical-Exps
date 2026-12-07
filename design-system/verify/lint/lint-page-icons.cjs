async function inspectIcons({ spec, visible, describe, box, solidBackground }) {
  const { sizesPx, minTargetPx, disabledOpacity } = spec.iconGeometry;
  const interactive = 'button, a[href], [role=button], [role=tab], [role=radio], [role=switch]';
  const documents = new Map();
  const problems = [];
  const shapes = 'path,circle,rect,ellipse,polygon,polyline,line';
  let checked = 0;

  async function source(url) {
    if (!documents.has(url.href)) {
      if (!(url.origin === location.origin || url.protocol === 'data:')) throw Error('图标必须使用本地资源');
      const response = await fetch(url.href);
      if (!response.ok) throw Error('图标资源 HTTP ' + response.status);
      const doc = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
      if (doc.documentElement.localName !== 'svg') throw Error('需要可检查的 SVG 图形');
      documents.set(url.href, doc);
    }
    return documents.get(url.href);
  }
  async function inspectGraphic(root, base, paints, visited) {
    if (visited.has(root)) throw Error('图标引用循环');
    visited.add(root);
    const selector = shapes + ',use';
    const nodes = root.matches(selector) ? [root] : root.querySelectorAll(selector);
    for (const node of nodes) {
      if ([...nodeAncestors(node, root)].some(ancestor => ancestor !== root &&
        ['defs','mask','clipPath','symbol'].includes(ancestor.localName))) continue;
      if (node.localName === 'use') {
        const ref = node.getAttribute('href') || node.getAttribute('xlink:href');
        if (!ref) throw Error('use 缺少图标引用');
        const url = new URL(ref, base);
        const id = decodeURIComponent(url.hash.slice(1));
        url.hash = '';
        const doc = ref.startsWith('#') ? root.ownerDocument : await source(url);
        const target = id ? doc.getElementById(id) : doc.documentElement;
        if (!target) throw Error('找不到图标 ' + ref);
        await inspectGraphic(target, url.href, paints, visited);
        continue;
      }
      const live = node.ownerDocument === document;
      for (const property of ['fill', 'stroke']) {
        const css = live ? getComputedStyle(node) : null;
        const declaration = [node, ...nodeAncestors(node, root)].map(el =>
          el.style?.getPropertyValue(property) || el.getAttribute(property)).find(Boolean);
        // A referenced symbol inherits its paint variables from the visible use.
        const paint = visited.size > 1 && declaration ? declaration :
          css?.[property] || declaration || (property === 'fill' ? 'black' : 'none');
        if (paint === 'none' || paint === 'transparent') continue;
        if (paint.includes('url(') || css?.filter && css.filter !== 'none') throw Error('图形不可自带渐变或滤镜');
        paints.colors.add(paint);
        if (property === 'fill') paints.hasFill = true;
        if (declaration?.includes('--icon-strong')) paints.strong = paint;
        if (declaration?.includes('--icon-soft')) paints.soft = paint;
      }
    }
    visited.delete(root);
  }
  function* nodeAncestors(node, root) {
    if (node === root) return;
    for (let parent = node.parentElement; parent; parent = parent.parentElement) {
      yield parent;
      if (parent === root) break;
    }
  }
  function luminance(color, style) {
    const resolved = color.replace(/var\((--[\w-]+)(?:,\s*([^()]+))?\)/g, (_, name, fallback) =>
      style.getPropertyValue(name).trim() || fallback || '').replace(/currentColor/gi, style.color);
    const hex = /^#([\da-f]{6})$/i.exec(resolved);
    const rgb = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(resolved);
    const channels = hex ? hex[1].match(/../g).map(pair => parseInt(pair, 16)) : rgb?.slice(1).map(Number);
    if (!channels) return null;
    const [r, g, b] = channels.map(channel => {
      const value = channel / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  for (const icon of document.querySelectorAll('svg,img,input[type=image],i[class*="icon" i],i[class*="fa-"],[data-ui-icon]:not(svg,img)')) {
    if (!visible(icon) || icon.closest('defs,symbol') || icon.parentElement?.closest('svg')) continue;
    const target = icon.closest(interactive + ',input[type=image]');
    if (!target && !icon.matches('[data-ui-icon], [class*="icon" i], [class*="glyph" i]') &&
      !icon.parentElement?.matches('[data-ui-icon], [class~="icon"]')) continue;
    checked++;
    const fail = message => problems.push(describe(icon) + ' ' + message);
    if (!icon.matches('svg,img,input[type=image]')) {
      if (icon.querySelector('svg,img')) { checked--; continue; }
      fail('控件图标需要可核对的双色 SVG');
      continue;
    }
    const rect = box(icon);
    if (!sizesPx.some(size => Math.abs(size - rect.width) <= 1 && Math.abs(size - rect.height) <= 1)) {
      fail('实测 ' + rect.width.toFixed(1) + '×' + rect.height.toFixed(1) + '，图标档位 ' + sizesPx.join('/'));
    }
    if (target) {
      const hit = box(target);
      if (Math.min(hit.width, hit.height) + 0.5 < minTargetPx) fail('点击热区应至少 ' + minTargetPx + '×' + minTargetPx);
    }
    const disabled = icon.closest(':disabled,[aria-disabled=true]');
    if (disabled) {
      let opacity = 1;
      for (let node = icon; node; node = node.parentElement) {
        opacity *= Number(getComputedStyle(node).opacity);
        if (node === disabled) break;
      }
      if (Math.abs(opacity - disabledOpacity) > 0.005) fail('禁用图标整体透明度应为 ' + disabledOpacity);
    }
    try {
      const paints = { colors: new Set(), hasFill: false };
      const isSvg = icon.localName === 'svg';
      const url = new URL(isSvg ? document.baseURI : (icon.currentSrc || icon.src), document.baseURI);
      const root = isSvg ? icon : (await source(url)).documentElement;
      if (root.querySelector('linearGradient,radialGradient,filter') || getComputedStyle(icon).filter !== 'none') {
        fail('图标不能带渐变、投影或滤镜');
      }
      await inspectGraphic(root, url.href, paints, new Set());
      if (!paints.hasFill) fail('图形需要面性填充');
      const { colors, strong, soft } = paints;
      if (colors.size !== 2 && !(colors.size === 1 && strong && soft)) fail('应有双色主辅形，实测 ' + colors.size + ' 种绘制颜色');
      const theme = icon.closest('[data-brand-theme]')?.dataset.brandTheme;
      const palette = theme ? (spec.palettes[theme] || []) : Object.values(spec.palettes).flat();
      const semantic = icon.closest('[role=alert],[aria-invalid=true],[data-icon-state=success],[data-icon-state=error],[data-icon-state=warning],[data-icon-state=info]');
      if (!semantic) {
        const style = getComputedStyle(icon);
        const allowed = palette.map(hex => luminance(hex, style));
        for (const paint of colors) {
          const l = luminance(paint, style);
          if (l !== null && !allowed.includes(l)) fail('图标颜色未使用主题色阶：' + paint);
        }
        if (isSvg && [...icon.querySelectorAll(shapes)].some(shape => !shape.closest('mask,defs,clipPath') &&
          /^#/.test(shape.style.fill || shape.getAttribute('fill') || ''))) fail('自绘图标应映射主题色变量');
      }
      const background = solidBackground(icon);
      const bg = background && luminance(background, getComputedStyle(icon));
      if (bg !== null && colors.size) {
        const ratio = color => {
          const l = luminance(color, getComputedStyle(icon));
          return l === null ? null : (Math.max(l, bg) + 0.05) / (Math.min(l, bg) + 0.05);
        };
        const ratios = [...colors].map(ratio);
        if (ratios.every(value => value !== null)) {
          if ((strong ? ratio(strong) : Math.max(...ratios)) < spec.iconContrast.minStrong) fail('主形与底色对比不足');
          if ((soft ? ratio(soft) : Math.min(...ratios)) < spec.iconContrast.minSoft) fail('辅形与底色对比不足');
        }
      }
    } catch (error) { fail(error.message); }
  }
  return { checked, problems };
}
module.exports = { inspectIcons };
