const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'dist', 'astronomical-design-system.html');
const pages = {
  home: 'site/index.html',
  typography: 'site/typography.html',
  icons: 'site/icons.html',
  controls: 'site/controls.html',
  samples: 'site/legacy-controls/index.html',
  layout: 'site/examples/layout.html'
};
const routes = new Map(Object.entries(pages).map(([id, file]) => [file, id]));
const mime = {
  '.css': 'text/css;charset=utf-8', '.js': 'text/javascript;charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2'
};
const assetMark = (id) => '__DS_ASSET_' + id + '__';
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const readJson = (file) => JSON.parse(read(file));
const htmlJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

function localRef(from, reference) {
  if (/^(?:data:|#)/i.test(reference)) return null;
  if (/^(?:[a-z][a-z0-9+.-]*:|[/\\])/i.test(reference)) {
    throw new Error(from + ': expected a local resource, got ' + reference);
  }
  const parts = reference.match(/^([^?#]+)(?:\?([^#]*))?(?:#(.*))?$/);
  if (!parts) throw new Error(from + ': invalid resource ' + reference);
  const [, relative, query, anchor] = parts;
  const file = path.posix.normalize(path.posix.join(path.posix.dirname(from), decodeURIComponent(relative)));
  if (!/^(?:site|library)\//.test(file)) throw new Error(from + ': resource outside design system: ' + file);
  return { file, query, anchor };
}

function pack() {
  const assets = [];
  const assetIds = new Map();
  const docs = {};

  function assetsInCss(css, from) {
    const replace = (ref) => {
      const resolved = localRef(from, ref);
      return resolved ? asset(resolved.file) + (resolved.anchor ? '#' + resolved.anchor : '') : ref;
    };
    return css
      .replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]+))\s*\)/gi,
        (_, double, single, bare) => 'url("' + replace(double ?? single ?? bare) + '")')
      .replace(/(@import\s+)(["'])([^"']+)\2/gi, (_, intro, quote, ref) => intro + quote + replace(ref) + quote);
  }

  function asset(file) {
    if (assetIds.has(file)) return assetMark(assetIds.get(file));
    const ext = path.posix.extname(file);
    if (!mime[ext]) throw new Error('Unsupported offline resource: ' + file);
    const id = assets.length;
    assetIds.set(file, id);
    assets.push(null);
    if (ext === '.css' || ext === '.js') {
      const source = read(file);
      assets[id] = { type: mime[ext], text: ext === '.css' ? assetsInCss(source, file) : source };
    } else {
      assets[id] = { type: mime[ext], base64: fs.readFileSync(path.join(root, file)).toString('base64') };
    }
    return assetMark(id);
  }

  function pageHtml(file) {
    const symbols = new Map();
    let html = read(file).replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi,
      (_, open, css, close) => open + assetsInCss(css, file) + close);
    html = html.replace(/<(a|link|script|img|iframe|use)\b[^>]*>/gi, (tag, kind) => {
      const attribute = /\b(href|src|data-sprite)\s*=\s*(["'])([^"']+)\2/i;
      const match = tag.match(attribute);
      if (!match) return tag;
      const [original, property, , ref] = match;
      const resolved = localRef(file, ref);
      if (!resolved) return tag;
      const route = routes.get(resolved.file);
      if (kind === 'a') {
        if (!route) throw new Error(file + ': missing offline route for ' + ref);
        const location = '#' + route + (resolved.anchor ? '/' + encodeURIComponent(resolved.anchor) : '');
        return tag.replace(original, () => 'href="' + location + '" target="_top"');
      }
      if (kind === 'iframe') {
        if (!route) throw new Error(file + ': missing offline frame for ' + ref);
        return tag.replace(original, () => 'srcdoc="__DS_FRAME_' + route + '__"');
      }
      if (kind === 'use') {
        const key = resolved.file + '#' + resolved.anchor;
        if (!symbols.has(key)) {
          const sprite = read(resolved.file);
          const originalSymbol = [...sprite.matchAll(/<symbol\b[^>]*\bid=(["'])([^"']+)\1[^>]*>[\s\S]*?<\/symbol>/gi)]
            .find((item) => item[2] === resolved.anchor);
          if (!originalSymbol) throw new Error('Missing symbol: ' + key);
          const id = 'ds-offline-symbol-' + symbols.size;
          const markup = originalSymbol[0].replace(/\bid=(["'])([^"']+)\1/i, 'id="' + id + '"');
          symbols.set(key, { id, markup });
        }
        return tag.replace(original, () => 'href="#' + symbols.get(key).id + '"');
      }
      return tag.replace(original, () => property + '="' + asset(resolved.file) + '"');
    });
    if (symbols.size) {
      const defs = [...symbols.values()].map(({ markup }) => markup).join('\n');
      html = html.replace(/<body\b[^>]*>/i, (body) => body +
        '<svg aria-hidden="true" width="0" height="0" style="position:absolute"><defs>' + defs + '</defs></svg>');
    }
    return html;
  }

  for (const [route, file] of Object.entries(pages)) docs[route] = pageHtml(file);
  const inventory = readJson('site/icon-inventory.json').map((item) => ({
    ...item, preview: item.preview ? asset(localRef('site/icons.html', item.preview).file) : null
  }));
  return {
    docs, assets,
    siteData: {
      '../spec/standards.json': readJson('spec/standards.json'),
      '../spec/rules.json': readJson('spec/rules.json'),
      'icon-inventory.json': inventory
    },
    notices: {
      fonts: read('library/typography/fonts/LICENSE-reference.md'),
      icons: read('library/icons/PHOSPHOR-LICENSE.txt')
    }
  };
}

function build(destination = output) {
  const payload = htmlJson(pack());
  const client = read('build/portable.js').replace(/<\/script/gi, '<\\/script');
  const html = '<!doctype html>\n<html lang="zh-CN">\n<head><meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">\n' +
    '<title>天文实验设计系统 · 离线版</title>\n' +
    '<style>html,body{margin:0;height:100%;background:#f3efe5}#offline-view{display:block;width:100%;height:100%;border:0}' +
    '#return-controls{position:fixed;z-index:1;top:12px;left:50%;transform:translateX(-50%);padding:.45em .8em;border-radius:.4em;' +
    'color:#17302d;background:#f8f1df;font:14px system-ui,sans-serif}</style></head>\n' +
    '<body><a id="return-controls" href="#controls" hidden>返回 2D 控件</a>' +
    '<iframe id="offline-view" title="天文实验设计系统"></iframe>\n' +
    '<noscript>请启用 JavaScript 以使用离线规范站。</noscript>\n' +
    '<script type="application/json" id="offline-package">' + payload + '</script>\n' +
    '<script>\n' + client + '\n</script></body></html>\n';
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, html);
  return { file: destination, bytes: Buffer.byteLength(html) };
}

if (require.main === module) {
  const result = build();
  console.log(result.file + ' (' + (result.bytes / 2 ** 20).toFixed(1) + ' MiB)');
}

module.exports = { build };
