async function inspectTooltips(page) {
  const rows = await page.evaluate(() => {
    const info = '.experiment-info-tooltip[data-tooltip="info"]';
    const operation = '.experiment-operation-tip[data-tooltip="operation"]';
    const visible = node => Boolean(node?.getClientRects().length) &&
      getComputedStyle(node).visibility === 'visible';
    const tokens = (node, attr) => (node.getAttribute(attr) || '').split(/\s+/).filter(Boolean);
    const targets = [...document.querySelectorAll('[data-operation-target],[aria-describedby]')];
    const rows = [];
    for (const tip of document.querySelectorAll(info + ',' + operation)) {
      const kind = tip.dataset.tooltip;
      const row = { kind, id: tip.id, visible: visible(tip), problems: [] };
      const report = problem => row.problems.push(problem);
      const linked = attr => tip.id ? targets.filter(target => tokens(target, attr).includes(tip.id)) : [];
      const byDescription = linked('aria-describedby');
      const byMarker = linked('data-operation-target');
      if (kind === 'operation' && !row.visible && (byDescription.length || byMarker.length)) {
        report('hidden operation keeps a target association');
      }
      if (!row.visible) {
        if (row.problems.length) rows.push(row);
        continue;
      }
      const requireText = (selector, name) => {
        const nodes = tip.querySelectorAll(selector);
        if (nodes.length !== 1 || !visible(nodes[0]) || !nodes[0].textContent.trim()) {
          report('expected one visible nonempty ' + name);
        }
      };
      if (kind === 'info') {
        requireText('.experiment-info-tooltip__title', 'title');
        requireText('.experiment-info-tooltip__description', 'description');
        if (tip.getAttribute('aria-modal') === 'true' || tip.matches(':modal')) report('info must be nonmodal');
        const close = tip.querySelectorAll('.brand-popup-close');
        if (close.length !== 1 || !visible(close[0])) report('expected one visible shared close button');
      } else {
        requireText('.experiment-operation-tip__message', 'message');
        const icons = tip.querySelectorAll('.experiment-operation-tip__icon');
        if (icons.length !== 1 || !visible(icons[0]) || icons[0].getAttribute('aria-hidden') !== 'true' ||
            !['adjust', 'select', 'drag', 'ready'].includes(icons[0].dataset.operationIcon)) {
          report('expected one visible semantic icon hidden from assistive technology');
        }
        if (tip.getAttribute('role') !== 'status') report('operation must have role=status');
        if (tip.querySelector('h1,h2,h3,h4,h5,h6,[role=heading],.experiment-info-tooltip__title,button,a[href],input,select,textarea,[role=button],[tabindex],[contenteditable]')) {
          report('operation must have no title or interactive controls');
        }
        if (!tip.id || byDescription.length !== 1 || byMarker.length !== 1 || byDescription[0] !== byMarker[0]) {
          report('expected one shared aria-describedby and data-operation-target target');
        } else {
          const target = byMarker[0];
          row.target = target.id || target.tagName.toLowerCase() + '.' + [...target.classList].join('.');
          if (!visible(target) || target.contains(tip) || tip.contains(target)) report('target must be a separate visible control');
          if (getComputedStyle(target).boxShadow === 'none') report('target highlight is missing');
        }
      }
      rows.push(row);
    }
    for (const target of targets.filter(node => node.hasAttribute('data-operation-target'))) {
      for (const id of tokens(target, 'data-operation-target')) {
        if (!document.getElementById(id)?.matches(operation)) {
          rows.push({kind:'operation', id, visible:false, problems:['orphaned operation target marker']});
        }
      }
    }
    return rows;
  });
  const info = page.locator('.experiment-info-tooltip[data-tooltip="info"]:visible');
  const dialogs = page.getByRole('dialog', { name: /\S/ });
  for (const [index, row] of rows.filter(row => row.kind === 'info' && row.visible).entries()) {
    const tip = info.nth(index);
    if (await tip.and(dialogs).count() !== 1) row.problems.push('info dialog has no accessible name');
    const close = tip.locator('.brand-popup-close').and(page.getByRole('button', { name: /\S/ }));
    if (await close.count() !== 1) row.problems.push('close button has no accessible name');
  }
  return rows;
}

module.exports = { inspectTooltips };
