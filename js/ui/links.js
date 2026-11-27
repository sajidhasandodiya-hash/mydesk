/**
 * MyDesk - Important Links Module
 * Fast bookmarks manager organized by categories with 1-click new tab launching.
 */

import { store } from '../store.js';
import { Modal, Toast } from './modal.js';

let activeCategoryFilter = 'all';

export const LinksModule = {
  render(container) {
    const categories = store.getCategories();
    const links = store.getLinks(activeCategoryFilter);

    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1 class="view-title">Important Links</h1>
          <p class="view-subtitle">Quick launchpad for your most visited tools, portals, and references.</p>
        </div>
        <div>
          <button type="button" class="btn btn-primary" id="add-link-btn">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            Add Link
          </button>
        </div>
      </div>

      <!-- Category Filter Bar -->
      <div class="filter-bar">
        <div class="filter-pills">
          <button class="filter-pill ${activeCategoryFilter === 'all' ? 'active' : ''}" data-cat="all">
            All (${store.getLinks('all').length})
          </button>
          ${categories.map(c => `
            <button class="filter-pill ${activeCategoryFilter === c.id ? 'active' : ''}" data-cat="${c.id}">
              ${this.escape(c.name)} (${store.getLinks(c.id).length})
            </button>
          `).join('')}
        </div>
      </div>

      <!-- Links Grid -->
      <div class="links-cards-grid mt-4">
        ${links.length === 0 ? this.renderEmptyState() : this.renderLinksCardsHtml(links)}
      </div>
    `;

    // Event: Add Link
    container.querySelector('#add-link-btn').onclick = () => this.openLinkModal(null, () => this.render(container));

    // Event: Category Filters
    container.querySelectorAll('.filter-pill').forEach(btn => {
      btn.onclick = () => {
        activeCategoryFilter = btn.dataset.cat;
        this.render(container);
      };
    });

    // Event: Edit Link
    container.querySelectorAll('.link-edit-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const linkId = btn.dataset.id;
        const link = store.state.links.find(l => l.id === linkId);
        if (link) this.openLinkModal(link, () => this.render(container));
      };
    });

    // Event: Delete Link
    container.querySelectorAll('.link-delete-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const linkId = btn.dataset.id;
        Modal.confirm({
          title: 'Move Link to Trash?',
          message: 'This link will be moved to Trash and purged after 30 days.',
          confirmText: 'Move to Trash',
          confirmDanger: true,
          onConfirm: async () => {
            await store.softDeleteItem('link', linkId);
            Toast.show('Link moved to Trash', 'info');
            this.render(container);
          }
        });
      };
    });
  },

  renderLinksCardsHtml(links) {
    return links.map(l => {
      let hostname = '';
      try {
        hostname = new URL(l.url).hostname.replace(/^www\./, '');
      } catch (e) {
        hostname = l.url;
      }

      return `
        <div class="link-card">
          <div class="link-card-body">
            <div class="link-card-header">
              <div class="link-icon-box">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>
              </div>
              <span class="badge badge-category">${store.getCategoryName(l.categoryId)}</span>
            </div>

            <h3 class="link-card-title">
              <a href="${this.escape(l.url)}" target="_blank" rel="noopener noreferrer">
                ${this.escape(l.title)}
              </a>
            </h3>

            <div class="link-domain">${this.escape(hostname)}</div>

            ${l.description ? `<p class="link-card-desc">${this.escape(l.description)}</p>` : ''}
          </div>

          <div class="link-card-footer">
            <a href="${this.escape(l.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm link-open-btn">
              Open 
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
            </a>

            <div class="link-actions">
              <button type="button" class="btn btn-icon btn-subtle link-edit-btn" data-id="${l.id}" title="Edit Link">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
              </button>
              <button type="button" class="btn btn-icon btn-danger-subtle link-delete-btn" data-id="${l.id}" title="Delete Link">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');
  },

  renderEmptyState() {
    return `
      <div class="empty-state full-width">
        <div class="empty-icon">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>
        </div>
        <h3 class="empty-title">No links saved yet</h3>
        <p class="empty-text">Add your frequently used web tools, documentation, or portals for fast access.</p>
      </div>
    `;
  },

  openLinkModal(link = null, onSaved = null) {
    const isEdit = !!link;
    const categories = store.getCategories();
    const defaultCatId = categories[0] ? categories[0].id : 'cat_other';

    const contentHtml = `
      <form id="link-modal-form">
        <div class="form-group">
          <label class="form-label" for="link-form-title">Link Title *</label>
          <input type="text" id="link-form-title" class="input" placeholder="e.g. GitHub Dashboard" value="${isEdit ? this.escape(link.title) : ''}" required />
        </div>

        <div class="form-group">
          <label class="form-label" for="link-form-url">URL *</label>
          <input type="url" id="link-form-url" class="input" placeholder="https://example.com" value="${isEdit ? this.escape(link.url) : ''}" required />
        </div>

        <div class="form-group">
          <label class="form-label" for="link-form-category">Category</label>
          <select id="link-form-category" class="select">
            ${categories.map(c => `
              <option value="${c.id}" ${isEdit && link.categoryId === c.id ? 'selected' : (!isEdit && c.id === defaultCatId ? 'selected' : '')}>${this.escape(c.name)}</option>
            `).join('')}
          </select>
        </div>

        <div class="form-group">
          <label class="form-label" for="link-form-desc">Description</label>
          <input type="text" id="link-form-desc" class="input" placeholder="Short description or notes..." value="${isEdit && link.description ? this.escape(link.description) : ''}" />
        </div>
      </form>
    `;

    Modal.show({
      title: isEdit ? 'Edit Link' : 'Add Important Link',
      contentHtml,
      footerButtons: [
        { text: 'Cancel', primary: false },
        {
          text: isEdit ? 'Save Changes' : 'Save Link',
          primary: true,
          onClick: async (modalEl) => {
            const titleInput = modalEl.querySelector('#link-form-title');
            const urlInput = modalEl.querySelector('#link-form-url');
            const title = titleInput.value.trim();
            let url = urlInput.value.trim();

            if (!title) {
              titleInput.focus();
              return false;
            }
            if (!url) {
              urlInput.focus();
              return false;
            }

            if (!url.startsWith('http://') && !url.startsWith('https://')) {
              url = 'https://' + url;
            }

            const categoryId = modalEl.querySelector('#link-form-category').value;
            const description = modalEl.querySelector('#link-form-desc').value.trim();

            await store.saveItem('link', {
              ...(link || {}),
              title,
              url,
              categoryId,
              description
            });

            Toast.show(isEdit ? 'Link updated' : 'Link added', 'success');
            if (onSaved) onSaved();
            return true;
          }
        }
      ]
    });
  },

  escape(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
};
