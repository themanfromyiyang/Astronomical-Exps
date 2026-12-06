(() => {
  const packetNode = document.getElementById('offline-package');
  const packet = JSON.parse(packetNode.textContent);
  packetNode.remove();
  const view = document.getElementById('offline-view');
  const back = document.getElementById('return-controls');
  const urls = new Map();
  const scriptData = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
  const htmlAttribute = (value) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

  function resourceUrls(text) {
    return text.replace(/__DS_ASSET_(\d+)__/g, (_, id) => assetUrl(Number(id)));
  }

  function decodeBytes(base64) {
    if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(base64);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < bytes.length; index++) bytes[index] = binary.charCodeAt(index);
    return bytes;
  }

  function assetUrl(id) {
    if (!urls.has(id)) {
      const asset = packet.assets[id];
      const content = Object.hasOwn(asset, 'base64') ? decodeBytes(asset.base64) :
        asset.type.startsWith('text/css') ? resourceUrls(asset.text) : asset.text;
      urls.set(id, URL.createObjectURL(new Blob([content], { type: asset.type })));
      delete asset.base64;
    }
    return urls.get(id);
  }

  function page(route) {
    let source = resourceUrls(packet.docs[route]);
    source = source.replace(/__DS_FRAME_([a-z]+)__/g, (_, frameRoute) => htmlAttribute(page(frameRoute)));
    if (['home', 'typography', 'icons', 'controls'].includes(route)) {
      const data = { '../spec/standards.json': packet.siteData['../spec/standards.json'] };
      if (route === 'controls') data['../spec/rules.json'] = packet.siteData['../spec/rules.json'];
      if (route === 'icons') {
        data['icon-inventory.json'] = packet.siteData['icon-inventory.json'].map((item) => ({
          ...item, preview: item.preview ? resourceUrls(item.preview) : null
        }));
      }
      source = source.replace(/<\/head>/i, () =>
        '<script id="portable-site-data" type="application/json">' + scriptData(data) + '</script></head>');
    }
    return source;
  }

  function navigate() {
    const [candidate, anchor] = location.hash.slice(1).split('/', 2);
    const route = Object.hasOwn(packet.docs, candidate) ? candidate : 'home';
    back.hidden = route !== 'layout';
    view.onload = () => {
      if (anchor) {
        try { view.contentDocument.getElementById(decodeURIComponent(anchor))?.scrollIntoView(); }
        catch { /* A mistyped fragment still opens its page. */ }
      }
    };
    view.srcdoc = page(route);
  }

  // The top-level document owns a shared in-memory copy of each asset. Child
  // previews use those same URLs and never fetch a neighbouring file.
  addEventListener('hashchange', navigate);
  navigate();
})();
