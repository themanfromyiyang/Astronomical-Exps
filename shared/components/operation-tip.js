/* The experiment decides when an action is needed and when it is complete. */
(() => {
  const icons = {
    adjust: ['M2 5h20v3H2zm0 11h20v3H2z', 'M6 2h4v9H6zm8 11h4v9h-4z'],
    select: ['M5 2v18l4-4 3 6 3-1-3-6h6z', 'M16 2h2v4h-2zm3 5h4v2h-4z'],
    drag: ['M10 5a2 2 0 1 1 4 0v6l1-1h4a3 3 0 0 1 3 3v2l-3 8h-9L5 16a2 2 0 0 1 3-2l2 2z', 'M3 4h5v2H3zm1 4h4v2H4z'],
    ready: ['M2 12l3-3 4 4 9-9 3 3L9 19z', 'M18 14h4v3h-4z'],
  };
  let nextId = 0;

  function updateToken(element, attribute, id, add) {
    const tokens = new Set((element.getAttribute(attribute) || '').split(/\s+/).filter(Boolean));
    if (add) tokens.add(id);
    else tokens.delete(id);
    if (tokens.size) element.setAttribute(attribute, [...tokens].join(' '));
    else element.removeAttribute(attribute);
  }

  class OperationTip {
    constructor(root = document.body, { target, icon = 'adjust', className = '' } = {}) {
      if (!Object.hasOwn(icons, icon)) throw new TypeError('Unknown operation icon ' + icon);
      this.root = root;
      this.defaultTarget = target;
      this.node = document.createElement('div');
      this.node.id = 'operation-tip-' + ++nextId;
      this.node.className = ['experiment-operation-tip', className].filter(Boolean).join(' ');
      this.node.dataset.tooltip = 'operation';
      this.node.setAttribute('role', 'status');
      this.node.setAttribute('aria-atomic', 'true');
      this.node.hidden = true;

      const symbol = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      symbol.setAttribute('class', 'experiment-operation-tip__icon');
      symbol.setAttribute('viewBox', '0 0 24 24');
      symbol.setAttribute('aria-hidden', 'true');
      symbol.dataset.operationIcon = icon;
      for (const geometry of icons[icon]) {
        const path = document.createElementNS(symbol.namespaceURI, 'path');
        path.setAttribute('d', geometry);
        symbol.append(path);
      }
      this.message = document.createElement('span');
      this.message.className = 'experiment-operation-tip__message';
      this.node.append(symbol, this.message);
      root.append(this.node);

      this.reposition = () => this.position();
      this.observer = new ResizeObserver(this.reposition);
      this.targetObserver = new MutationObserver(this.reposition);
    }

    show(text, target = this.defaultTarget) {
      if (this.destroyed) return;
      if (!String(text ?? '').trim() || !(target instanceof Element) || !target.isConnected) {
        this.hide();
        return;
      }
      const changed = target !== this.target;
      const textChanged = this.message.textContent !== text;
      if (changed) {
        this.hide();
        this.target = target;
        updateToken(target, 'aria-describedby', this.node.id, true);
        updateToken(target, 'data-operation-target', this.node.id, true);
        this.observer.observe(this.root);
        this.observer.observe(target);
        this.targetObserver.observe(target, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
        window.addEventListener('resize', this.reposition);
        window.addEventListener('scroll', this.reposition, true);
      }
      if (textChanged) this.message.textContent = text;
      this.node.hidden = false;
      if (changed || textChanged) this.position();
    }

    position() {
      if (!this.target) return;
      const target = this.target.getBoundingClientRect();
      const root = this.root.getBoundingClientRect();
      if (!target.width || !target.height || !root.width || !root.height ||
          getComputedStyle(this.target).visibility === 'hidden') {
        this.hide();
        return;
      }
      const scaleX = root.width / (this.root.offsetWidth || root.width);
      const scaleY = root.height / (this.root.offsetHeight || root.height);
      const { width, height } = this.node.getBoundingClientRect();
      const gap = 12 * scaleY;
      const edge = 8;
      const clamp = (value, low, high) => Math.max(low, Math.min(value, high));
      const center = (target.left + target.right) / 2;
      const left = clamp(center - width / 2, root.left + edge, root.right - width - edge);
      const above = target.top - height - gap >= root.top + edge ||
        target.top - root.top > root.bottom - target.bottom;
      const top = clamp(above ? target.top - height - gap : target.bottom + gap,
        root.top + edge, root.bottom - height - edge);
      this.node.dataset.tipSide = above ? 'above' : 'below';
      this.node.style.left = (left - root.left) / scaleX + 'px';
      this.node.style.top = (top - root.top) / scaleY + 'px';
      this.node.style.setProperty('--operation-pointer-x', clamp((center - left) / scaleX, 16, width / scaleX - 16) + 'px');
    }

    hide() {
      this.node.hidden = true;
      if (!this.target) return;
      updateToken(this.target, 'aria-describedby', this.node.id, false);
      updateToken(this.target, 'data-operation-target', this.node.id, false);
      this.target = null;
      this.observer.disconnect();
      this.targetObserver.disconnect();
      window.removeEventListener('resize', this.reposition);
      window.removeEventListener('scroll', this.reposition, true);
    }

    destroy() {
      this.hide();
      this.node.remove();
      this.destroyed = true;
    }
  }
  window.ExperimentUI = window.ExperimentUI || {};
  window.ExperimentUI.OperationTip = OperationTip;
})();
