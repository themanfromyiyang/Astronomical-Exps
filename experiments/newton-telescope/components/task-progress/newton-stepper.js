/* Horizontal brand stepper for the page's top-right progress.
 * Same public contract as the previous task card: setState({activeId, steps}). */
(function () {
  'use strict';

  class NewtonStepper {
    constructor(root, { onRequest = () => {} } = {}) {
      if (!(root instanceof Element)) throw new TypeError('A mount element is required');
      this.root = root;
      this.onRequest = onRequest;
      this.state = null;
      this.list = document.createElement('ol');
      this.list.className = 'brand-stepper newton-stepper';
      this.list.setAttribute('aria-label', '实验进度');
      root.append(this.list);
      this.abort = new AbortController();

      this.list.addEventListener('click', (event) => {
        const item = event.target.closest('li[data-step]');
        if (item && item.getAttribute('aria-disabled') !== 'true') this.onRequest(item.dataset.step);
      }, { signal: this.abort.signal });

      this.list.addEventListener('keydown', (event) => {
        const item = event.target.closest('li[data-step]');
        if (!item) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          if (item.getAttribute('aria-disabled') !== 'true') this.onRequest(item.dataset.step);
          return;
        }
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        const items = [...this.list.querySelectorAll('li[data-step]')].filter((node) => node.tabIndex >= 0);
        const index = items.indexOf(item);
        if (index < 0) return;
        event.preventDefault();
        const next = items[(index + (event.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length];
        items.forEach((node) => { node.tabIndex = -1; });
        next.tabIndex = 0;
        next.focus();
      }, { signal: this.abort.signal });
    }

    setState(snapshot) {
      const steps = snapshot?.steps || [];
      const activeId = snapshot?.activeId;
      this.list.replaceChildren(...steps.map((step, index) => {
        const item = document.createElement('li');
        item.dataset.step = step.id;
        item.setAttribute('role', 'button');
        const locked = Boolean(step.locked);
        item.tabIndex = locked ? -1 : 0;
        if (step.id === activeId) item.setAttribute('aria-current', 'step');
        if (locked) {
          item.setAttribute('aria-disabled', 'true');
          item.title = step.lockReason || '尚未解锁';
        }
        if (step.completed) item.classList.add('brand-stepper--done');
        const number = document.createElement('b');
        number.textContent = String(index + 1);
        const label = document.createElement('span');
        label.className = 'newton-stepper__label';
        label.textContent = step.label;
        item.append(number, label);
        return item;
      }));
      this.state = snapshot;
    }

    destroy() {
      this.abort.abort();
      this.list.remove();
    }
  }

  window.NewtonStepper = NewtonStepper;
})();
