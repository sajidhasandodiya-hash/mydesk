/**
 * MyDesk - Trash Module (30-day Recoverable Soft Deletion)
 * Items stay recoverable for 30 days before automatic purge.
 */

import { store } from '../store.js';
import { Modal, Toast } from './modal.js';

export const TrashModule = {
  render(container) {
    const trashItems = store.getTrashItems();
    const now = Date.now();
    const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1 class="view-title">Trash (30-Day Recovery)</h1>
          <p class="view-subtitle">Deleted items are safely retained for 30 days before permanent deletion.</p>
        </div>
        <div>
          ${trashItems.length > 0 ? `
            <button type="button" class="btn btn-danger" id="empty-trash-btn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
              Empty Trash
            </button>
          ` : ''}
        </div>
      </div>

      <div class="card p-0 mt-3">
        ${trashItems.length === 0 ? this.renderEmptyTrash() : `
          <ul class="trash-list">
            ${trashItems.map(item => {
              const deletedEpoch = new Date(item.deletedAt).getTime();
              const elapsedDays = Math.floor((now - deletedEpoch) / (24 * 60 * 60 * 1000));
              const daysRemaining = Math.max(1, 30 - elapsedDays);
              const title = item.title || item.name || 'Untitled Record';

              return `
                <li class="trash-row">
                  <div class="trash-type-badge type-${item.type}">${item.type}</div>
                  
                  <div class="trash-details">
                    <span class="trash-item-title">${this.escape(title)}</span>
                    <span class="trash-remaining-tag">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                      ${daysRemaining} day${daysRemaining === 1 ? '' : 's'} remaining before permanent purge
                    </span>
                  </div>

                  <div class="trash-actions">
                    <button type="button" class="btn btn-secondary btn-sm restore-item-btn" data-id="${item.id}" title="Restore to original list">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>
                      Restore
                    </button>
                    <button type="button" class="btn btn-icon btn-danger-subtle purge-item-btn" data-id="${item.id}" title="Permanently Delete Now">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                    </button>
                  </div>
                </li>
              `;
            }).join('')}
          </ul>
        `}
      </div>
    `;

    // Event: Empty Trash
    const emptyBtn = container.querySelector('#empty-trash-btn');
    if (emptyBtn) {
      emptyBtn.onclick = () => {
        Modal.confirm({
          title: 'Empty Entire Trash?',
          message: 'All items currently in the trash will be permanently deleted from local storage and Google Drive. This cannot be undone.',
          confirmText: 'Empty Trash',
          confirmDanger: true,
          onConfirm: async () => {
            await store.emptyTrash();
            Toast.show('Trash emptied', 'info');
            this.render(container);
          }
        });
      };
    }

    // Event: Restore Item
    container.querySelectorAll('.restore-item-btn').forEach(btn => {
      btn.onclick = async () => {
        const id = btn.dataset.id;
        await store.restoreItem(id);
        Toast.show('Item restored successfully', 'success');
        this.render(container);
      };
    });

    // Event: Purge Item Permanently
    container.querySelectorAll('.purge-item-btn').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.id;
        Modal.confirm({
          title: 'Permanently Delete Record?',
          message: 'This will permanently remove this item immediately. Are you sure?',
          confirmText: 'Delete Permanently',
          confirmDanger: true,
          onConfirm: async () => {
            await store.permanentlyDeleteItem(id);
            Toast.show('Item permanently deleted', 'info');
            this.render(container);
          }
        });
      };
    });
  },

  renderEmptyTrash() {
    return `
      <div class="empty-state">
        <div class="empty-icon">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
        </div>
        <h3 class="empty-title">Trash is empty</h3>
        <p class="empty-text">Items you delete from tasks, files, links, or notes will show up here for 30 days before being purged.</p>
      </div>
    `;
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
