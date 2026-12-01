/* The experiment decides when an action is needed and when it is complete. */
(() => {
  const supportedIcons = new Set(['bulb', 'adjust', 'select', 'drag', 'ready']);
  const bulbPaths = [
    'M12 2a7 7 0 0 0-4.2 12.6c.5.4.8.9.9 1.4h6.6c.1-.6.4-1 .9-1.4A7 7 0 0 0 12 2z',
    'M9.5 17.4h5v1.6h-5zm.9 2.6h3.2v1.5h-3.2z',
  ];
  const checkPath = 'M2 12l3-3 4 4 9-9 3 3L9 19z';
  let nextId = 0;
  const acknowledgedTargets = new WeakSet();
  const acknowledgedKeys = new Set();
  const clamp = (value, low, high) => Math.max(low, Math.min(value, high));

  function updateToken(element, attribute, id, add) {
    const tokens = new Set((element.getAttribute(attribute) || '').split(/\s+/).filter(Boolean));
    if (add) tokens.add(id);
    else tokens.delete(id);
    if (tokens.size) element.setAttribute(attribute, [...tokens].join(' '));
    else element.removeAttribute(attribute);
  }

  class OperationTip {
    constructor(root = document.body, { target, icon = 'bulb', className = '', spotlight = false, spotlightBounds, onAcknowledge, spotlightDecoration } = {}) {
      if (!supportedIcons.has(icon)) throw new TypeError('Unknown operation icon ' + icon);
      this.root = root;
      this.defaultTarget = target;
      this.spotlight = spotlight;
      this.spotlightBounds = spotlightBounds;
      this.onAcknowledge = onAcknowledge;
      this.spotlightDecoration = spotlightDecoration;
      this.visible = false;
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
      // Legacy icon options are accepted, but all operation tips share this symbol.
      symbol.dataset.operationIcon = 'bulb';
      for (const [index, geometry] of bulbPaths.entries()) {
        const path = document.createElementNS(symbol.namespaceURI, 'path');
        path.setAttribute('d', geometry);
        if (index === 1) path.setAttribute('fill-opacity', '.62');
        symbol.append(path);
      }
      this.symbol = symbol;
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
        this.trackPassive(true);
        this.observer.observe(this.root);
        this.observer.observe(target);
        this.targetObserver.observe(target, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
        window.addEventListener('resize', this.reposition);
        window.addEventListener('scroll', this.reposition, true);
        if (this.spotlight) document.addEventListener('close', this.reposition, true);
      }
      if (textChanged) this.message.textContent = text;
      if (changed || textChanged || !this.visible) this.position();
    }

    position() {
      if (!this.target || this.suppressed) return;
      const target = this.target.getBoundingClientRect();
      const root = this.root.getBoundingClientRect();
      if (!target.width || !target.height || !root.width || !root.height ||
          getComputedStyle(this.target).visibility === 'hidden') {
        this.hide();
        return;
      }
      if (this.showSpotlight(this.spotlightBounds?.(this.target) ?? target)) return;
      this.node.hidden = false;
      this.visible = true;
      const scaleX = root.width / (this.root.offsetWidth || root.width);
      const scaleY = root.height / (this.root.offsetHeight || root.height);
      const { width, height } = this.node.getBoundingClientRect();
      const gap = 12 * scaleY;
      const edge = 8;
      const center = (target.left + target.right) / 2;
      const left = clamp(center - width / 2, root.left + edge, root.right - width - edge);
      const above = target.top - height - gap >= root.top + edge ||
        target.top - root.top > root.bottom - target.bottom;
      const top = clamp(above ? target.top - height - gap : target.bottom + gap,
        root.top + edge, root.bottom - height - edge);
      this.node.dataset.tipSide = above ? 'above' : 'below';
      this.node.style.left = (left - root.left) / scaleX + 'px';
      this.node.style.top = (top - root.top) / scaleY + 'px';
      const pointerInset = Math.min(width / 2, height / 2 + 8 * scaleX);
      this.node.style.setProperty('--operation-pointer-x', clamp(center - left, pointerInset, width - pointerInset) / scaleX + 'px');
    }

    trackPassive(add) {
      updateToken(this.target, 'aria-describedby', this.node.id, add);
      updateToken(this.target, 'data-operation-target', this.node.id, add);
    }

    createSpotlight() {
      const dialog = document.createElement('dialog');
      dialog.className = 'operation-spotlight';
      dialog.dataset.operationSpotlight = this.node.id;
      dialog.setAttribute('aria-labelledby', this.node.id + '-spotlight-title');
      dialog.innerHTML = `
        <div class="operation-spotlight__aperture" aria-hidden="true"></div>
        <div class="operation-spotlight__card">
          <span class="operation-spotlight__title" id="${this.node.id}-spotlight-title"></span>
          <button type="button" class="operation-spotlight__confirm" aria-label="我知道了" autofocus>
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${checkPath}"/></svg>
          </button>
        </div>
      `;
      this.aperture = dialog.querySelector('.operation-spotlight__aperture');
      this.card = dialog.querySelector('.operation-spotlight__card');
      if (this.spotlightDecoration) {
        this.decoration = document.createElement('div');
        this.decoration.className = 'operation-spotlight__decoration';
        this.decoration.setAttribute('aria-hidden', 'true');
        this.decoration.inert = true;
        this.card.before(this.decoration);
      }
      this.card.prepend(this.symbol.cloneNode(true));
      this.dialogTitle = dialog.querySelector('.operation-spotlight__title');
      const confirm = dialog.querySelector('button');
      const card = this.card;
      card.addEventListener('pointerdown', event => {
        if (event.isPrimary && event.button === 0) card.dataset.pointerHeld = '';
      });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        dialog.addEventListener(type, event => {
          if (event.isPrimary) delete card.dataset.pointerHeld;
        });
      }
      dialog.addEventListener('cancel', event => event.preventDefault());
      dialog.addEventListener('pointerdown', event => {
        if (!confirm.contains(event.target)) event.preventDefault();
      });
      confirm.addEventListener('click', () => {
        if (typeof this.spotlight === 'string') acknowledgedKeys.add(this.spotlight);
        else acknowledgedTargets.add(this.target);

        const control = this.target;
        this.suppressed = true;
        this.trackPassive(false);
        this.closeSpotlight();
        const focusable = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])';
        const receiver = control.matches(focusable) ? control : control.querySelector(focusable);
        receiver?.focus({ preventScroll: true });
        this.onAcknowledge?.();
      });
      this.root.append(dialog);
      this.dialog = dialog;
    }

    showSpotlight(target) {
      if (!this.spotlight) return false;
      const width = document.documentElement.clientWidth;
      const height = document.documentElement.clientHeight;
      const left = clamp(target.left, 0, width);
      const right = clamp(target.right, 0, width);
      const top = clamp(target.top, 0, height);
      const bottom = clamp(target.bottom, 0, height);
      if (right <= left || bottom <= top) {
        if (this.dialog?.open) {
          this.closeSpotlight();
          this.trackPassive(true);
        }
        return false;
      }

      if (!this.dialog?.open) {
        const alreadySeen = typeof this.spotlight === 'string'
          ? acknowledgedKeys.has(this.spotlight) : acknowledgedTargets.has(this.target);
        if (alreadySeen || document.querySelector('dialog:modal')) return false;
        if (!this.dialog) this.createSpotlight();
        this.dialogTitle.textContent = this.message.textContent;
        this.node.hidden = true;
        this.trackPassive(false);
        this.target.dataset.operationSpotlightTarget = this.node.id;
        this.dialog.showModal();
        if (this.decoration) this.disposeDecoration = this.spotlightDecoration(this.decoration);
      }
      this.dialogTitle.textContent = this.message.textContent;
      const pad = target.padding ?? 8;
      this.aperture.classList.toggle('operation-spotlight__aperture--round', target.shape === 'circle');
      this.aperture.style.left = target.left - pad + 'px';
      this.aperture.style.top = target.top - pad + 'px';
      this.aperture.style.width = target.right - target.left + 2 * pad + 'px';
      this.aperture.style.height = target.bottom - target.top + 2 * pad + 'px';

      const card = this.card.getBoundingClientRect();
      const center = (left + right) / 2;
      const inset = 12;
      const gap = pad + 16;
      const above = top - card.height - gap >= inset || top > height - bottom;
      const cardLeft = clamp(center - card.width / 2, inset, width - card.width - inset);
      const cardTop = clamp(above ? top - card.height - gap : bottom + gap, inset, height - card.height - inset);
      this.card.dataset.tipSide = above ? 'above' : 'below';
      this.card.style.left = cardLeft + 'px';
      this.card.style.top = cardTop + 'px';
      const pointerWidth = parseFloat(getComputedStyle(this.card, '::after').width);
      const pointerInset = Math.min(card.width / 2, (card.height + pointerWidth) / 2);
      this.card.style.setProperty('--spotlight-pointer-x', clamp(center - cardLeft, pointerInset, card.width - pointerInset) + 'px');
      this.visible = true;
      return true;
    }

    closeSpotlight() {
      if (!this.dialog?.open) return;
      delete this.target.dataset.operationSpotlightTarget;
      delete this.card.dataset.pointerHeld;
      this.disposeDecoration?.();
      this.disposeDecoration = null;
      this.dialog.close();
    }

    hide() {
      this.node.hidden = true;
      this.visible = false;
      this.suppressed = false;
      if (!this.target) return;
      this.closeSpotlight();
      this.trackPassive(false);
      this.target = null;
      this.observer.disconnect();
      this.targetObserver.disconnect();
      window.removeEventListener('resize', this.reposition);
      window.removeEventListener('scroll', this.reposition, true);
      if (this.spotlight) document.removeEventListener('close', this.reposition, true);
    }

    resetSpotlight() {
      this.hide();
      if (typeof this.spotlight === 'string') acknowledgedKeys.delete(this.spotlight);
      else if (this.spotlight && this.defaultTarget) acknowledgedTargets.delete(this.defaultTarget);
    }

    destroy() {
      this.hide();
      this.node.remove();
      this.dialog?.remove();
      this.destroyed = true;
    }
  }
  window.ExperimentUI = window.ExperimentUI || {};
  window.ExperimentUI.OperationTip = OperationTip;
})();
