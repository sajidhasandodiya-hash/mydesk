/**
 * MyDesk - Accessible Modal & Toast System
 */

export const Modal = {
  container: null,

  init() {
    this.container = document.getElementById('modal-container');
    if (!this.container) {
      this.container = document.createElement('div');
      this.container.id = 'modal-container';
      this.container.className = 'modal-overlay hidden';
      document.body.appendChild(this.container);
    }

    this.container.addEventListener('click', (e) => {
      if (e.target === this.container) {
        this.close();
      }
    });

    // Close on Escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.container.classList.contains('hidden')) {
        this.close();
      }
    });
  },

  show({ title, contentHtml, footerButtons = [], onRender = null }) {
    if (!this.container) this.init();

    const buttonsHtml = footerButtons.map((btn, idx) => {
      const cls = btn.primary ? 'btn btn-primary' : (btn.danger ? 'btn btn-danger' : 'btn btn-secondary');
      return `<button type="button" class="${cls}" data-btn-idx="${idx}">${btn.text}</button>`;
    }).join(' ');

    this.container.innerHTML = `
      <div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="modal-header">
          <h3 id="modal-title" class="modal-title">${title}</h3>
          <button type="button" class="modal-close" aria-label="Close modal">&times;</button>
        </div>
        <div class="modal-body">
          ${contentHtml}
        </div>
        ${footerButtons.length > 0 ? `<div class="modal-footer">${buttonsHtml}</div>` : ''}
      </div>
    `;

    // Bind close button
    const closeBtn = this.container.querySelector('.modal-close');
    if (closeBtn) {
      closeBtn.onclick = () => this.close();
    }

    // Bind footer buttons
    const btnElements = this.container.querySelectorAll('.modal-footer button');
    btnElements.forEach(el => {
      const idx = parseInt(el.dataset.btnIdx, 10);
      const btnConfig = footerButtons[idx];
      el.onclick = (e) => {
        if (btnConfig.onClick) {
          const shouldClose = btnConfig.onClick(this.container, e);
          if (shouldClose !== false) this.close();
        } else {
          this.close();
        }
      };
    });

    this.container.classList.remove('hidden');

    if (onRender) {
      onRender(this.container);
    }
  },

  close() {
    if (this.container) {
      this.container.classList.add('hidden');
      this.container.innerHTML = '';
    }
  },

  confirm({ title = 'Confirm Action', message, confirmText = 'Confirm', confirmDanger = false, onConfirm }) {
    this.show({
      title,
      contentHtml: `<p class="confirm-message">${message}</p>`,
      footerButtons: [
        { text: 'Cancel', primary: false },
        {
          text: confirmText,
          primary: !confirmDanger,
          danger: confirmDanger,
          onClick: () => {
            if (onConfirm) onConfirm();
          }
        }
      ]
    });
  }
};

export const Toast = {
  show(message, type = 'info', duration = 3500) {
    let toastContainer = document.getElementById('toast-container');
    if (!toastContainer) {
      toastContainer = document.createElement('div');
      toastContainer.id = 'toast-container';
      toastContainer.className = 'toast-container';
      document.body.appendChild(toastContainer);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
      <span class="toast-msg">${message}</span>
      <button class="toast-close">&times;</button>
    `;

    toast.querySelector('.toast-close').onclick = () => toast.remove();
    toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('fade-out');
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }
};
