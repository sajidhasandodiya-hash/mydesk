/**
 * MyDesk - Notes Module
 * Clean, lightweight distraction-free note editor with search and category tags.
 */

import { store } from '../store.js';
import { Modal, Toast } from './modal.js';

let activeCategoryFilter = 'all';
let searchQuery = '';

export const NotesModule = {
  render(container) {
    const categories = store.getCategories();
    const notes = store.getNotes(searchQuery, activeCategoryFilter);

    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1 class="view-title">Personal Notes</h1>
          <p class="view-subtitle">Quick notes, study guides, technical snippets, and meeting summaries.</p>
        </div>
        <div>
          <button type="button" class="btn btn-primary" id="add-note-btn">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            New Note
          </button>
        </div>
      </div>

      <!-- Search & Category Filters -->
      <div class="filter-bar">
        <div class="search-input-wrap flex-1">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="search-icon"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
          <input 
            type="search" 
            id="note-search-input" 
            class="input search-input" 
            placeholder="Search notes content..." 
            value="${this.escape(searchQuery)}" 
          />
        </div>

        <div class="filter-category-select">
          <select id="note-category-filter" class="select select-sm">
            <option value="all" ${activeCategoryFilter === 'all' ? 'selected' : ''}>All Categories</option>
            ${categories.map(c => `
              <option value="${c.id}" ${activeCategoryFilter === c.id ? 'selected' : ''}>${this.escape(c.name)}</option>
            `).join('')}
          </select>
        </div>
      </div>

      <!-- Notes Grid -->
      <div class="notes-grid mt-4">
        ${notes.length === 0 ? this.renderEmptyState() : this.renderNotesCardsHtml(notes)}
      </div>
    `;

    // Event: Add Note
    container.querySelector('#add-note-btn').onclick = () => this.openNoteModal(null, () => this.render(container));

    // Event: Search Input
    const searchInput = container.querySelector('#note-search-input');
    searchInput.oninput = (e) => {
      searchQuery = e.target.value;
      this.render(container);
    };

    // Event: Category Filter
    container.querySelector('#note-category-filter').onchange = (e) => {
      activeCategoryFilter = e.target.value;
      this.render(container);
    };

    // Event: Click note to view/edit
    container.querySelectorAll('.note-card').forEach(card => {
      card.onclick = (e) => {
        if (e.target.closest('.note-delete-btn')) return;
        const noteId = card.dataset.id;
        const note = store.state.notes.find(n => n.id === noteId);
        if (note) this.openNoteModal(note, () => this.render(container));
      };
    });

    // Event: Delete Note
    container.querySelectorAll('.note-delete-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const noteId = btn.dataset.id;
        Modal.confirm({
          title: 'Move Note to Trash?',
          message: 'This note will be moved to Trash and purged after 30 days.',
          confirmText: 'Move to Trash',
          confirmDanger: true,
          onConfirm: async () => {
            await store.softDeleteItem('note', noteId);
            Toast.show('Note moved to Trash', 'info');
            this.render(container);
          }
        });
      };
    });
  },

  renderNotesCardsHtml(notes) {
    return notes.map(n => {
      const updatedDate = new Date(n.updatedAt || n.createdAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });

      return `
        <div class="note-card" data-id="${n.id}">
          <div class="note-card-header">
            <span class="badge badge-category">${store.getCategoryName(n.categoryId)}</span>
            <button type="button" class="btn btn-icon btn-danger-subtle note-delete-btn" data-id="${n.id}" title="Delete Note">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
            </button>
          </div>

          <h3 class="note-title">${this.escape(n.title)}</h3>

          <div class="note-snippet">
            ${this.escape(n.content ? n.content.substring(0, 200) : 'Empty note...')}
          </div>

          <div class="note-card-footer">
            <span class="note-date">${updatedDate}</span>
          </div>
        </div>
      `;
    }).join('');
  },

  renderEmptyState() {
    return `
      <div class="empty-state full-width">
        <div class="empty-icon">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
        </div>
        <h3 class="empty-title">No notes found</h3>
        <p class="empty-text">Write notes for studies, ideas, snippets, or daily logs.</p>
      </div>
    `;
  },

  openNoteModal(note = null, onSaved = null) {
    const isEdit = !!note;
    const categories = store.getCategories();
    const defaultCatId = categories[0] ? categories[0].id : 'cat_other';

    const contentHtml = `
      <form id="note-modal-form">
        <div class="form-group">
          <label class="form-label" for="note-form-title">Note Title *</label>
          <input type="text" id="note-form-title" class="input input-lg" placeholder="e.g. JavaScript Async/Await Notes" value="${isEdit ? this.escape(note.title) : ''}" required />
        </div>

        <div class="form-group">
          <label class="form-label" for="note-form-category">Category</label>
          <select id="note-form-category" class="select">
            ${categories.map(c => `
              <option value="${c.id}" ${isEdit && note.categoryId === c.id ? 'selected' : (!isEdit && c.id === defaultCatId ? 'selected' : '')}>${this.escape(c.name)}</option>
            `).join('')}
          </select>
        </div>

        <div class="form-group">
          <label class="form-label" for="note-form-content">Content</label>
          <textarea id="note-form-content" class="textarea note-textarea" rows="12" placeholder="Start typing your note here...">${isEdit && note.content ? this.escape(note.content) : ''}</textarea>
        </div>
      </form>
    `;

    Modal.show({
      title: isEdit ? 'Edit Note' : 'New Note',
      contentHtml,
      footerButtons: [
        { text: 'Cancel', primary: false },
        {
          text: isEdit ? 'Save Changes' : 'Save Note',
          primary: true,
          onClick: async (modalEl) => {
            const titleInput = modalEl.querySelector('#note-form-title');
            const title = titleInput.value.trim();
            if (!title) {
              titleInput.focus();
              return false;
            }

            const categoryId = modalEl.querySelector('#note-form-category').value;
            const content = modalEl.querySelector('#note-form-content').value;

            await store.saveItem('note', {
              ...(note || {}),
              title,
              categoryId,
              content
            });

            Toast.show(isEdit ? 'Note updated' : 'Note created', 'success');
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
