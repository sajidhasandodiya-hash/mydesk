/**
 * MyDesk - Dashboard View
 * Summary stats, quick task creation, today's focus, recent files, links, active projects.
 */

import { store } from '../store.js';
import { Modal, Toast } from './modal.js';
import { TaskModule } from './tasks.js';

export const DashboardView = {
  render(container) {
    const todayStr = new Date().toISOString().split('T')[0];
    const allTasks = store.getTasks('all');
    const todayTasks = store.getTasks('today');
    const pendingTasks = store.getTasks('pending');
    const overdueTasks = store.getTasks('overdue');
    const activeProjects = store.getProjects('In Progress');
    const recentFiles = store.getFiles().slice(0, 5);
    const links = store.getLinks().slice(0, 6);

    const stats = [
      { label: "Today's Tasks", count: todayTasks.length, badge: 'today', color: 'blue' },
      { label: 'Pending Tasks', count: pendingTasks.length, badge: 'pending', color: 'amber' },
      { label: 'Overdue Tasks', count: overdueTasks.length, badge: 'overdue', color: 'red' },
      { label: 'Active Projects', count: activeProjects.length, badge: 'projects', color: 'emerald' }
    ];

    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1 class="view-title">Personal Dashboard</h1>
          <p class="view-subtitle">Welcome back. Here is your daily productivity overview.</p>
        </div>
        <div class="quick-date-badge">
          ${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}
        </div>
      </div>

      <!-- Quick Task Input -->
      <div class="card quick-add-card">
        <form id="quick-task-form" class="quick-task-form">
          <input 
            type="text" 
            id="quick-task-title" 
            class="input input-lg" 
            placeholder="Add a new task for today... (Press Enter to save)" 
            autocomplete="off"
            required
          />
          <button type="submit" class="btn btn-primary btn-lg">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            Add Task
          </button>
        </form>
      </div>

      <!-- Stat Cards Grid -->
      <div class="stats-grid">
        ${stats.map(s => `
          <div class="stat-card stat-${s.color}">
            <div class="stat-content">
              <span class="stat-label">${s.label}</span>
              <span class="stat-value">${s.count}</span>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="dashboard-grid">
        <!-- Tasks Column -->
        <div class="dash-col">
          <div class="section-card">
            <div class="section-card-header">
              <h2 class="section-title">Today & Priority Tasks</h2>
              <a href="#tasks" class="link-action">View all (${pendingTasks.length}) &rarr;</a>
            </div>
            <div class="section-card-body">
              ${this.renderTaskList(todayTasks.length > 0 ? todayTasks : pendingTasks.slice(0, 5))}
            </div>
          </div>

          <!-- Active Software Projects -->
          <div class="section-card mt-4">
            <div class="section-card-header">
              <h2 class="section-title">Active Software Projects</h2>
              <a href="#projects" class="link-action">Manage &rarr;</a>
            </div>
            <div class="section-card-body">
              ${this.renderProjectsList(activeProjects)}
            </div>
          </div>
        </div>

        <!-- Files & Links Column -->
        <div class="dash-col">
          <!-- Important Links -->
          <div class="section-card">
            <div class="section-card-header">
              <h2 class="section-title">Important Links</h2>
              <a href="#links" class="link-action">View all &rarr;</a>
            </div>
            <div class="section-card-body">
              ${this.renderLinksList(links)}
            </div>
          </div>

          <!-- Recently Saved Files -->
          <div class="section-card mt-4">
            <div class="section-card-header">
              <h2 class="section-title">Drive File Register</h2>
              <a href="#files" class="link-action">All files &rarr;</a>
            </div>
            <div class="section-card-body">
              ${this.renderFilesList(recentFiles)}
            </div>
          </div>
        </div>
      </div>
    `;

    // Bind Quick Task Form
    const quickForm = container.querySelector('#quick-task-form');
    if (quickForm) {
      quickForm.onsubmit = async (e) => {
        e.preventDefault();
        const input = container.querySelector('#quick-task-title');
        const title = input.value.trim();
        if (!title) return;

        const defaultCat = store.getCategories()[0] || { id: 'cat_other' };
        await store.saveItem('task', {
          title,
          description: '',
          priority: 'Medium',
          dueDate: todayStr,
          categoryId: defaultCat.id,
          completed: false
        });

        input.value = '';
        Toast.show('Task added to Today', 'success');
        this.render(container);
      };
    }

    // Bind task toggles in list
    container.querySelectorAll('.task-toggle-check').forEach(chk => {
      chk.onchange = async () => {
        const taskId = chk.dataset.id;
        const task = allTasks.find(t => t.id === taskId);
        if (task) {
          await store.saveItem('task', {
            ...task,
            completed: chk.checked,
            completedAt: chk.checked ? new Date().toISOString() : null
          });
          Toast.show(chk.checked ? 'Task completed' : 'Task reopened', 'info');
          this.render(container);
        }
      };
    });
  },

  renderTaskList(tasks) {
    if (!tasks || tasks.length === 0) {
      return `
        <div class="empty-state-sm">
          <p>No tasks scheduled for today. Great job!</p>
        </div>
      `;
    }

    return `
      <ul class="item-list">
        ${tasks.map(t => `
          <li class="item-row ${t.completed ? 'is-completed' : ''}">
            <label class="checkbox-container">
              <input type="checkbox" class="task-toggle-check" data-id="${t.id}" ${t.completed ? 'checked' : ''} />
              <span class="checkmark"></span>
            </label>
            <div class="item-main">
              <span class="item-title">${this.escape(t.title)}</span>
              <div class="item-meta">
                <span class="badge badge-${(t.priority || 'Medium').toLowerCase()}">${t.priority || 'Medium'}</span>
                <span class="meta-tag">${store.getCategoryName(t.categoryId)}</span>
                ${t.dueDate ? `<span class="meta-date">Due: ${t.dueDate}</span>` : ''}
              </div>
            </div>
            <button class="btn btn-icon btn-subtle edit-task-btn" onclick="location.hash='#tasks'" title="Edit in Tasks">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
            </button>
          </li>
        `).join('')}
      </ul>
    `;
  },

  renderLinksList(links) {
    if (!links || links.length === 0) {
      return `
        <div class="empty-state-sm">
          <p>No saved links yet. <a href="#links">Add links</a> you visit frequently.</p>
        </div>
      `;
    }

    return `
      <div class="links-quick-grid">
        ${links.map(l => `
          <a href="${this.escape(l.url)}" target="_blank" rel="noopener noreferrer" class="link-chip" title="${this.escape(l.url)}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>
            <span class="link-chip-title">${this.escape(l.title)}</span>
          </a>
        `).join('')}
      </div>
    `;
  },

  renderFilesList(files) {
    if (!files || files.length === 0) {
      return `
        <div class="empty-state-sm">
          <p>No files registered yet. <a href="#files">Register Google Drive files</a> for 1-click access.</p>
        </div>
      `;
    }

    return `
      <ul class="item-list">
        ${files.map(f => `
          <li class="item-row">
            <div class="file-icon-box">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>
            </div>
            <div class="item-main">
              <a href="${this.escape(f.driveLink)}" target="_blank" rel="noopener noreferrer" class="item-title file-link-title">
                ${this.escape(f.name)}
              </a>
              <span class="item-meta-sub">${store.getCategoryName(f.categoryId)}</span>
            </div>
            <a href="${this.escape(f.driveLink)}" target="_blank" rel="noopener noreferrer" class="btn btn-icon btn-subtle" title="Open in Google Drive">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
            </a>
          </li>
        `).join('')}
      </ul>
    `;
  },

  renderProjectsList(projects) {
    if (!projects || projects.length === 0) {
      return `
        <div class="empty-state-sm">
          <p>No projects currently in progress. <a href="#projects">Plan a project</a>.</p>
        </div>
      `;
    }

    return `
      <div class="dash-projects-list">
        ${projects.map(p => `
          <div class="dash-project-card">
            <div class="d-flex justify-between items-center mb-1">
              <strong class="project-name">${this.escape(p.name)}</strong>
              <span class="badge badge-in-progress">${p.status}</span>
            </div>
            ${p.nextAction ? `
              <div class="next-action-callout">
                <span class="next-action-label">Next:</span> ${this.escape(p.nextAction)}
              </div>
            ` : ''}
          </div>
        `).join('')}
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
