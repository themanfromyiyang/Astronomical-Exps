const page = document.body.dataset.page;
const byId = (id) => document.getElementById(id);
const embeddedData = byId('portable-site-data');
const portableData = embeddedData ? JSON.parse(embeddedData.textContent) : null;
const localData = !portableData && location.protocol === 'file:' ? new Promise((resolve, reject) => {
  const script = document.createElement('script');
  script.src = 'local-data.js';
  script.onload = () => resolve(globalThis.designSystemLocalData);
  script.onerror = () => reject(new Error('无法打开本地规范数据'));
  document.head.append(script);
}) : null;
const el = (tag, text) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
};

async function json(path) {
  const data = portableData ?? await localData;
  if (data) {
    if (!Object.hasOwn(data, path)) throw new Error('Offline data is missing: ' + path);
    return data[path];
  }
  const response = await fetch(path);
  if (!response.ok) throw new Error(path + ': ' + response.status);
  return response.json();
}

async function showIconSprite() {
  const uses = document.querySelectorAll('use[data-sprite]');
  if (!uses.length) return;
  if (localData) {
    const sprite = new DOMParser().parseFromString(await json('../library/icons/duotone.svg'), 'image/svg+xml').documentElement;
    sprite.setAttribute('width', '0');
    sprite.setAttribute('height', '0');
    sprite.setAttribute('aria-hidden', 'true');
    sprite.style.position = 'absolute';
    document.body.prepend(sprite);
  }
  for (const use of uses) {
    const ref = use.getAttribute('data-sprite');
    use.setAttribute('href', localData ? ref.slice(ref.indexOf('#')) : ref);
  }
}

function typography(roles) {
  const chapters = document.querySelectorAll('.contents button');
  for (const chapter of chapters) {
    chapter.addEventListener('click', () => {
      for (const item of chapters) {
        const selected = item === chapter;
        item.setAttribute('aria-pressed', String(selected));
        byId(item.getAttribute('aria-controls')).hidden = !selected;
      }
    });
  }
  const sheet = byId('themes');
  const theme = byId('theme');
  const backdrop = byId('backdrop');
  const designUnit = parseFloat(getComputedStyle(document.body).fontSize) / 24;
  for (const [name, text, token, weight, color] of roles) {
    const row = el('article');
    row.className = 'type-row';
    const meta = el('div');
    const metrics = el('small');
    meta.append(el('strong', name), metrics);
    const example = el('div');
    const action = name === '当页主次操作' || name === '右上跨页导航';
    const sample = el(action ? 'div' : name === '数字读数' ? 'output' : 'p', action ? undefined : text);
    sample.className = action ? 'type-sample type-actions' : 'type-sample';
    sample.style.font = weight + ' var(' + token + ')/1.2 var(--font-ui)';
    if (name === '正文') sample.style.lineHeight = 'var(--type-leading)';
    if (action) {
      const makeAction = (label, skin) => {
        const item = el('span', label);
        item.className = 'brand-action brand-action--' + skin;
        item.style.fontWeight = weight;
        return item;
      };
      if (weight === 600) sample.append(makeAction('返回', 'secondary'));
      sample.append(makeAction(text, weight === 600 ? 'primary' : 'secondary'));
    }
    example.append(sample, el('p', color));
    row.append(meta, example);
    sheet.append(row);
    const size = Math.round(parseFloat(getComputedStyle(sample).fontSize) / designUnit);
    metrics.textContent = size + ' px · ' + weight;
    metrics.title = token;
  }
  theme.addEventListener('change', () => { sheet.dataset.brandTheme = theme.value; });
  backdrop.addEventListener('change', () => { sheet.dataset.backdrop = backdrop.value; });
}

function icons(standards, assets) {
  const select = byId('format-filter');
  const samples = assets.filter((item) => item.preview);
  for (const text of standards.icons) byId('icon-rules').append(el('li', text));
  for (const name of new Set(samples.map((item) => item.kind))) {
    const option = el('option', name);
    option.value = name;
    select.append(option);
  }
  const toggle = byId('rule-toggle');
  toggle.addEventListener('click', () => {
    const show = byId('rule-panel').hidden;
    byId('rule-panel').hidden = !show;
    byId('gallery-panel').hidden = show;
    toggle.setAttribute('aria-expanded', String(show));
    toggle.textContent = show ? '浏览图标样本' : '查看双色规则';
  });
  const perPage = 12;
  let index = 0;
  function render() {
    const filtered = samples.filter(({ kind }) => !select.value || kind === select.value);
    const pages = Math.max(1, Math.ceil(filtered.length / perPage));
    byId('icons').replaceChildren();
    for (const item of filtered.slice(index * perPage, (index + 1) * perPage)) {
      const card = el('article');
      card.className = 'icon';
      const figure = el('figure');
      const img = el('img');
      img.alt = '';
      img.src = item.preview;
      figure.append(img);
      const serial = String(samples.indexOf(item) + 1).padStart(3, '0');
      card.append(figure, el('strong', item.kind + ' · ' + serial));
      byId('icons').append(card);
    }
    byId('icon-count').textContent = '已登记 ' + filtered.length + ' 项';
    byId('page-number').textContent = (index + 1) + ' / ' + pages;
    byId('previous').disabled = index === 0;
    byId('next').disabled = index >= pages - 1;
  }
  select.addEventListener('change', () => { index = 0; render(); });
  byId('previous').addEventListener('click', () => { index--; render(); });
  byId('next').addEventListener('click', () => { index++; render(); });
  render();
}

(async () => {
  const standards = await json('../spec/standards.json');
  await showIconSprite();
  if (page === 'typography') typography(standards.fontRoles);
  if (page === 'icons') {
    icons(standards, await json('icon-inventory.json'));
  }
  if (page === 'controls') {
    const rule = (await json('../spec/rules.json'))['LAYOUT-001'];
    byId('rule-title').textContent = rule.title;
    byId('rule-criteria').textContent = rule.criteria;
  }
})().catch((error) => { byId('page-status').textContent = '规范数据未能加载（' + error.message + '）'; });
