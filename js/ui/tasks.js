/**
 * MyDesk - Task Manager Module
 * Full CRUD, priority sorting, due dates, dynamic category assignment, and filtering.
 */

import { store } from '../store.js';
import { Modal, Toast } from './modal.js';

let activeFilter = 'pending';
let activeCategoryFilter = 'all';

export const TaskModule = {
  render(container) {
    const categories = store.getCategories();
    const tasks = store.getTasks(activeFilter, activeCategoryFilter);
    const counts = {
      pending: store.getTasks('pending', activeCategoryFilter).length,
      today: store.getTasks('today', activeCategoryFilter).length,
      overdue: store.getTasks('overdue', activeCategoryFilter).length,
      completed: store.getTasks('completed', activeCategoryFilter).length,
      all: store.getTasks('all', activeCategoryFilter).length
    };

    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1 class="view-title">Task Manager</h1>
          <p class="view-subtitle">Organize your daily responsibilities and priorities.</p>
        </div>
        <div>
          <button type="button" class="btn btn-primary" id="add-task-btn">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            New Task
          </button>
        </div>
      </div>

      <!-- Filters & Category Selector Bar -->
      <div class="filter-bar">
        <div class="filter-pills">
          <button class="filter-pill ${activeFilter === 'pending' ? 'active' : ''}" data-filter="pending">
            Pending (${counts.pending})
          </button>
          <button class="filter-pill ${activeFilter === 'today' ? 'active' : ''}" data-filter="today">
            Today (${counts.today})
          </button>
          <button class="filter-pill ${activeFilter === 'overdue' ? 'active' : ''}" data-filter="overdue">
            Overdue (${counts.overdue})
          </button>
          <button class="filter-pill ${activeFilter === 'completed' ? 'active' : ''}" data-filter="completed">
            Completed (${counts.completed})
          </button>
          <button class="filter-pill ${activeFilter === 'all' ? 'active' : ''}" data-filter="all">
            All (${counts.all})
          </button>
        </div>

        <div class="filter-category-select">
          <label for="task-category-filter" class="filter-label">Category:</label>
          <select id="task-category-filter" class="select select-sm">
            <option value="all" ${activeCategoryFilter === 'all' ? 'selected' : ''}>All Categories</option>
            ${categories.map(c => `
              <option value="${c.id}" ${activeCategoryFilter === c.id ? 'selected' : ''}>${this.escape(c.name)}</option>
            `).join('')}
          </select>
        </div>
      </div>

      <!-- Task List Container -->
      <div class="card p-0 mt-3">
        ${tasks.length === 0 ? this.renderEmptyState() : this.renderTaskListHtml(tasks)}
      </div>
    `;

    // Event: Add Task
    container.querySelector('#add-task-btn').onclick = () => this.openTaskModal(null, () => this.render(container));

    // Event: Filter Pills
    container.querySelectorAll('.filter-pill').forEach(btn => {
      btn.onclick = () => {
        activeFilter = btn.dataset.filter;
        this.render(container);
      };
    });

    // Event: Category Filter
    container.querySelector('#task-category-filter').onchange = (e) => {
      activeCategoryFilter = e.target.value;
      this.render(container);
    };

    // Event: Toggle Complete Checkboxes
    container.querySelectorAll('.task-chk').forEach(chk => {
      chk.onchange = async () => {
        const taskId = chk.dataset.id;
        const task = store.state.tasks.find(t => t.id === taskId);
        if (task) {
          await store.saveItem('task', {
            ...task,
            completed: chk.checked,
            completedAt: chk.checked ? new Date().toISOString() : null
          });
          Toast.show(chk.checked ? 'Task marked complete' : 'Task reopened', 'info');
          this.render(container);
        }
      };
    });

    // Event: Edit Task
    container.querySelectorAll('.task-edit-btn').forEach(btn => {
      btn.onclick = () => {
        const taskId = btn.dataset.id;
        const task = store.state.tasks.find(t => t.id === taskId);
        if (task) this.openTaskModal(task, () => this.render(container));
      };
    });

    // Event: Delete Task (Soft Delete)
    container.querySelectorAll('.task-delete-btn').forEach(btn => {
      btn.onclick = () => {
        const taskId = btn.dataset.id;
        Modal.confirm({
          title: 'Move Task to Trash?',
          message: 'This task will be moved to the Trash and permanently purged after 30 days.',
          confirmText: 'Move to Trash',
          confirmDanger: true,
          onConfirm: async () => {
            await store.softDeleteItem('task', taskId);
            Toast.show('Task moved to Trash', 'info');
            this.render(container);
          }
        });
      };
    });
  },

  renderTaskListHtml(tasks) {
    const todayStr = new Date().toISOString().split('T')[0];

    return `
      <ul class="task-full-list">
        ${tasks.map(t => {
          const isOverdue = !t.completed && t.dueDate && t.dueDate < todayStr;
          return `
            <li class="task-item-row ${t.completed ? 'completed' : ''} ${isOverdue ? 'overdue' : ''}">
              <div class="task-checkbox-col">
                <label class="checkbox-container">
                  <input type="checkbox" class="task-chk" data-id="${t.id}" ${t.completed ? 'checked' : ''} />
                  <span class="checkmark"></span>
                </label>
              </div>

              <div class="task-details-col">
                <div class="task-title-line">
                  <span class="task-text">${this.escape(t.title)}</span>
                </div>
                ${t.description ? `<p class="task-desc-line">${this.escape(t.description)}</p>` : ''}
                <div class="task-meta-line">
                  <span class="badge badge-${(t.priority || 'Medium').toLowerCase()}">${t.priority || 'Medium'}</span>
                  <span class="badge badge-category">${store.getCategoryName(t.categoryId)}</span>
                  ${t.dueDate ? `
                    <span class="badge ${isOverdue ? 'badge-overdue' : 'badge-date'}">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
                      ${t.dueDate}
                    </span>
                  ` : ''}
                </div>
              </div>

              <div class="task-actions-col">
                <button type="button" class="btn btn-icon btn-subtle task-edit-btn" data-id="${t.id}" title="Edit Task">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                </button>
                <button type="button" class="btn btn-icon btn-danger-subtle task-delete-btn" data-id="${t.id}" title="Delete Task">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                </button>
              </div>
            </li>
          `;
        }).join('')}
      </ul>
    `;
  },

  renderEmptyState() {
    return `
      <div class="empty-state">
        <div class="empty-icon">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9 11l3 3L22 4"></path><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>
        </div>
        <h3 class="empty-title">No tasks found</h3>
        <p class="empty-text">No tasks match your current filter criteria.</p>
      </div>
    `;
  },

  openTaskModal(task = null, onSaved = null) {
    const isEdit = !!task;
    const categories = store.getCategories();
    const defaultCatId = categories[0] ? categories[0].id : 'cat_other';

    const contentHtml = `
      <form id="task-modal-form">
        <div class="form-group">
          <label class="form-label" for="task-form-title">Task Title *</label>
          <input type="text" id="task-form-title" class="input" placeholder="e.g. Complete lecture assignment" value="${isEdit ? this.escape(task.title) : ''}" required />
        </div>

        <div class="form-row">
          <div class="form-group flex-1">
            <label class="form-label" for="task-form-category">Category</label>
            <select id="task-form-category" class="select">
              ${categories.map(c => `
                <option value="${c.id}" ${isEdit && task.categoryId === c.id ? 'selected' : (!isEdit && c.id === defaultCatId ? 'selected' : '')}>${this.escape(c.name)}</option>
              `).join('')}
            </select>
          </div>

          <div class="form-group flex-1">
            <label class="form-label" for="task-form-priority">Priority</label>
            <select id="task-form-priority" class="select">
              <option value="High" ${isEdit && task.priority === 'High' ? 'selected' : ''}>High Priority</option>
              <option value="Medium" ${(!isEdit || task.priority === 'Medium') ? 'selected' : ''}>Medium Priority</option>
              <option value="Low" ${isEdit && task.priority === 'Low' ? 'selected' : ''}>Low Priority</option>
            </select>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="task-form-date">Due Date</label>
          <input type="date" id="task-form-date" class="input" value="${isEdit && task.dueDate ? task.dueDate : ''}" />
        </div>

        <div class="form-group">
          <label class="form-label" for="task-form-desc">Notes / Description</label>
          <textarea id="task-form-desc" class="textarea" rows="3" placeholder="Optional details, steps or context...">${isEdit && task.description ? this.escape(task.description) : ''}</textarea>
        </div>
      </form>
    `;

    Modal.show({
      title: isEdit ? 'Edit Task' : 'New Task',
      contentHtml,
      footerButtons: [
        { text: 'Cancel', primary: false },
        {
          text: isEdit ? 'Save Changes' : 'Create Task',
          primary: true,
          onClick: async (modalEl) => {
            const titleInput = modalEl.querySelector('#task-form-title');
            const title = titleInput.value.trim();
            if (!title) {
              titleInput.focus();
              return false; // don't close
            }

            const categoryId = modalEl.querySelector('#task-form-category').value;
            const priority = modalEl.querySelector('#task-form-priority').value;
            const dueDate = modalEl.querySelector('#task-form-date').value || null;
            const description = modalEl.querySelector('#task-form-desc').value.trim();

            await store.saveItem('task', {
              ...(task || {}),
              title,
              categoryId,
              priority,
              dueDate,
              description,
              completed: isEdit ? task.completed : false
            });

            Toast.show(isEdit ? 'Task updated' : 'Task created', 'success');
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
