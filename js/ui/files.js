/**
 * MyDesk - Google Drive File Manager (Personal Register)
 * Keeps a fast, searchable index of your important Google Drive documents, sheets, and folders
 * with 1-click direct opening in Google Drive.
 */

import { store } from '../store.js';
import { Modal, Toast } from './modal.js';

let activeCategoryFilter = 'all';
let searchQuery = '';

export const FilesModule = {
  render(container) {
    const categories = store.getCategories();
    const files = store.getFiles(searchQuery, activeCategoryFilter);

    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1 class="view-title">File Register</h1>
          <p class="view-subtitle">Quick-access index for your Google Drive files and folders.</p>
        </div>
        <div>
          <button type="button" class="btn btn-primary" id="add-file-btn">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            Register File
          </button>
        </div>
      </div>

      <!-- Scope Explanation Banner -->
      <div class="info-alert">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="info-icon"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
        <div class="info-text">
          <strong>Private Drive Register:</strong> Using the recommended privacy-safe <code>drive.file</code> scope, MyDesk does not scan your entire Drive. Save links here to access your documents instantly from any device.
        </div>
      </div>

      <!-- Search & Filter Controls -->
      <div class="filter-bar mt-3">
        <div class="search-input-wrap flex-1">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="search-icon"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
          <input 
            type="search" 
            id="file-search-input" 
            class="input search-input" 
            placeholder="Search files by name, tags, or description..." 
            value="${this.escape(searchQuery)}" 
          />
        </div>

        <div class="filter-category-select">
          <select id="file-category-filter" class="select select-sm">
            <option value="all" ${activeCategoryFilter === 'all' ? 'selected' : ''}>All Categories</option>
            ${categories.map(c => `
              <option value="${c.id}" ${activeCategoryFilter === c.id ? 'selected' : ''}>${this.escape(c.name)}</option>
            `).join('')}
          </select>
        </div>
      </div>

      <!-- File Register List -->
      <div class="card p-0 mt-3">
        ${files.length === 0 ? this.renderEmptyState() : this.renderFileListHtml(files)}
      </div>
    `;

    // Event: Add File
    container.querySelector('#add-file-btn').onclick = () => this.openFileModal(null, () => this.render(container));

    // Event: Search Input
    const searchInput = container.querySelector('#file-search-input');
    searchInput.oninput = (e) => {
      searchQuery = e.target.value;
      this.render(container);
    };

    // Event: Category Filter
    container.querySelector('#file-category-filter').onchange = (e) => {
      activeCategoryFilter = e.target.value;
      this.render(container);
    };

    // Event: Edit File
    container.querySelectorAll('.file-edit-btn').forEach(btn => {
      btn.onclick = () => {
        const fileId = btn.dataset.id;
        const file = store.state.files.find(f => f.id === fileId);
        if (file) this.openFileModal(file, () => this.render(container));
      };
    });

    // Event: Delete File
    container.querySelectorAll('.file-delete-btn').forEach(btn => {
      btn.onclick = () => {
        const fileId = btn.dataset.id;
        Modal.confirm({
          title: 'Move File from Register to Trash?',
          message: 'This only removes the bookmark from MyDesk; it does NOT delete anything from your Google Drive.',
          confirmText: 'Move to Trash',
          confirmDanger: true,
          onConfirm: async () => {
            await store.softDeleteItem('file', fileId);
            Toast.show('File entry moved to Trash', 'info');
            this.render(container);
          }
        });
      };
    });
  },

  renderFileListHtml(files) {
    return `
      <ul class="file-list">
        ${files.map(f => `
          <li class="file-row">
            <div class="file-icon-box file-type-drive">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>
            </div>

            <div class="file-details">
              <div class="file-title-line">
                <a href="${this.escape(f.driveLink)}" target="_blank" rel="noopener noreferrer" class="file-name-link" title="Open in Google Drive">
                  ${this.escape(f.name)}
                </a>
                <span class="badge badge-category">${store.getCategoryName(f.categoryId)}</span>
              </div>

              ${f.description ? `<p class="file-description">${this.escape(f.description)}</p>` : ''}

              ${f.tags && f.tags.length > 0 ? `
                <div class="file-tags-list">
                  ${f.tags.map(t => `<span class="tag-pill">#${this.escape(t)}</span>`).join('')}
                </div>
              ` : ''}
            </div>

            <div class="file-actions">
              <a href="${this.escape(f.driveLink)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm" title="Open in Google Drive">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
                Drive
              </a>
              <button type="button" class="btn btn-icon btn-subtle file-edit-btn" data-id="${f.id}" title="Edit Entry">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
              </button>
              <button type="button" class="btn btn-icon btn-danger-subtle file-delete-btn" data-id="${f.id}" title="Remove from Register">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
              </button>
            </div>
          </li>
        `).join('')}
      </ul>
    `;
  },

  renderEmptyState() {
    return `
      <div class="empty-state">
        <div class="empty-icon">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path><polyline points="13 2 13 9 20 9"></polyline></svg>
        </div>
        <h3 class="empty-title">No files registered</h3>
        <p class="empty-text">Save Google Drive links to your personal register for instant access.</p>
      </div>
    `;
  },

  openFileModal(file = null, onSaved = null) {
    const isEdit = !!file;
    const categories = store.getCategories();
    const defaultCatId = categories[0] ? categories[0].id : 'cat_other';
    const tagsString = (file?.tags || []).join(', ');

    const contentHtml = `
      <form id="file-modal-form">
        <div class="form-group">
          <label class="form-label" for="file-form-name">File or Document Name *</label>
          <input type="text" id="file-form-name" class="input" placeholder="e.g. Budget 2026 Spreadsheet" value="${isEdit ? this.escape(file.name) : ''}" required />
        </div>

        <div class="form-group">
          <label class="form-label" for="file-form-link">Google Drive Link / URL *</label>
          <input type="url" id="file-form-link" class="input" placeholder="https://docs.google.com/... or https://drive.google.com/..." value="${isEdit ? this.escape(file.driveLink) : ''}" required />
          <small class="form-help">Copy the link from Google Drive or browser address bar.</small>
        </div>

        <div class="form-group">
          <label class="form-label" for="file-form-category">Category</label>
          <select id="file-form-category" class="select">
            ${categories.map(c => `
              <option value="${c.id}" ${isEdit && file.categoryId === c.id ? 'selected' : (!isEdit && c.id === defaultCatId ? 'selected' : '')}>${this.escape(c.name)}</option>
            `).join('')}
          </select>
        </div>

        <div class="form-group">
          <label class="form-label" for="file-form-desc">Description</label>
          <input type="text" id="file-form-desc" class="input" placeholder="Short description or purpose..." value="${isEdit && file.description ? this.escape(file.description) : ''}" />
        </div>

        <div class="form-group">
          <label class="form-label" for="file-form-tags">Tags (comma-separated)</label>
          <input type="text" id="file-form-tags" class="input" placeholder="e.g. finance, taxes, 2026" value="${this.escape(tagsString)}" />
        </div>
      </form>
    `;

    Modal.show({
      title: isEdit ? 'Edit File Register Entry' : 'Register Google Drive File',
      contentHtml,
      footerButtons: [
        { text: 'Cancel', primary: false },
        {
          text: isEdit ? 'Save Changes' : 'Register File',
          primary: true,
          onClick: async (modalEl) => {
            const nameInput = modalEl.querySelector('#file-form-name');
            const linkInput = modalEl.querySelector('#file-form-link');
            const name = nameInput.value.trim();
            const driveLink = linkInput.value.trim();

            if (!name) {
              nameInput.focus();
              return false;
            }
            if (!driveLink) {
              linkInput.focus();
              return false;
            }

            const categoryId = modalEl.querySelector('#file-form-category').value;
            const description = modalEl.querySelector('#file-form-desc').value.trim();
            const tagsRaw = modalEl.querySelector('#file-form-tags').value;
            const tags = tagsRaw.split(',').map(t => t.trim().toLowerCase()).filter(Boolean);

            await store.saveItem('file', {
              ...(file || {}),
              name,
              driveLink,
              categoryId,
              description,
              tags
            });

            Toast.show(isEdit ? 'File entry updated' : 'File registered', 'success');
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
