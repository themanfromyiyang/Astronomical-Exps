/* The host selects the object and positions the card. */
(() => {
  let nextId = 0;

  class InfoTooltip {
    constructor(host, { closeLabel = '关闭说明', onClose } = {}) {
      this.host = host;
      const id = 'info-tooltip-' + ++nextId;
      this.title = document.createElement('h3');
      this.title.className = 'experiment-info-tooltip__title';
      this.title.id = id + '-title';
      this.description = document.createElement('p');
      this.description.className = 'experiment-info-tooltip__description';
      this.description.id = id + '-description';
      this.closeButton = document.createElement('button');
      this.closeButton.type = 'button';
      this.closeButton.className = 'brand-popup-close experiment-info-tooltip__close';
      this.closeButton.setAttribute('aria-label', closeLabel);
      this.closeButton.addEventListener('click', event => {
        event.stopPropagation();
        if (onClose) onClose();
        else this.hide();
      });
    }

    show(title, description) {
      if (!this.originalAttributes) {
        this.originalAttributes = new Map();
        for (const attribute of ['role', 'aria-labelledby', 'aria-describedby', 'hidden']) {
          this.originalAttributes.set(attribute, this.host.getAttribute(attribute));
        }
      }
      this.title.textContent = title;
      this.description.textContent = description;
      this.host.classList.add('experiment-info-tooltip');
      this.host.dataset.tooltip = 'info';
      this.host.setAttribute('role', 'dialog');
      this.host.setAttribute('aria-labelledby', this.title.id);
      this.host.setAttribute('aria-describedby', this.description.id);
      if (this.title.parentNode !== this.host) {
        this.host.replaceChildren(this.title, this.description, this.closeButton);
      }
      this.host.hidden = false;
    }

    hide() {
      if (!this.originalAttributes) return;
      this.host.classList.remove('experiment-info-tooltip');
      delete this.host.dataset.tooltip;
      for (const [attribute, value] of this.originalAttributes) {
        if (value === null) this.host.removeAttribute(attribute);
        else this.host.setAttribute(attribute, value);
      }
      this.originalAttributes = null;
      this.title.remove();
      this.description.remove();
      this.closeButton.remove();
    }
  }

  window.ExperimentUI = window.ExperimentUI || {};
  window.ExperimentUI.InfoTooltip = InfoTooltip;
})();
