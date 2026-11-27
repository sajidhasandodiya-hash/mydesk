/**
 * MyDesk - Software Projects Module
 * Tracks coding & software development initiatives with status pipelines,
 * next immediate actions, repository URLs, and timeline milestones.
 */

import { store } from '../store.js';
import { Modal, Toast } from './modal.js';

let activeStatusFilter = 'all';

export const ProjectsModule = {
  render(container) {
    const categories = store.getCategories();
    const projects = store.getProjects(activeStatusFilter);
    const counts = {
      all: store.getProjects('all').length,
      inProgress: store.getProjects('In Progress').length,
      planning: store.getProjects('Planning').length,
      onHold: store.getProjects('On Hold').length,
      completed: store.getProjects('Completed').length
    };

    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1 class="view-title">Software Projects</h1>
          <p class="view-subtitle">Track applications, learning milestones, and code repositories.</p>
        </div>
        <div>
          <button type="button" class="btn btn-primary" id="add-project-btn">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            New Project
          </button>
        </div>
      </div>

      <!-- Status Filters -->
      <div class="filter-bar">
        <div class="filter-pills">
          <button class="filter-pill ${activeStatusFilter === 'all' ? 'active' : ''}" data-status="all">
            All (${counts.all})
          </button>
          <button class="filter-pill ${activeStatusFilter === 'In Progress' ? 'active' : ''}" data-status="In Progress">
            In Progress (${counts.inProgress})
          </button>
          <button class="filter-pill ${activeStatusFilter === 'Planning' ? 'active' : ''}" data-status="Planning">
            Planning (${counts.planning})
          </button>
          <button class="filter-pill ${activeStatusFilter === 'On Hold' ? 'active' : ''}" data-status="On Hold">
            On Hold (${counts.onHold})
          </button>
          <button class="filter-pill ${activeStatusFilter === 'Completed' ? 'active' : ''}" data-status="Completed">
            Completed (${counts.completed})
          </button>
        </div>
      </div>

      <!-- Projects Grid -->
      <div class="projects-grid mt-4">
        ${projects.length === 0 ? this.renderEmptyState() : this.renderProjectsHtml(projects)}
      </div>
    `;

    // Event: Add Project
    container.querySelector('#add-project-btn').onclick = () => this.openProjectModal(null, () => this.render(container));

    // Event: Filter Pills
    container.querySelectorAll('.filter-pill').forEach(btn => {
      btn.onclick = () => {
        activeStatusFilter = btn.dataset.status;
        this.render(container);
      };
    });

    // Event: Edit Project
    container.querySelectorAll('.project-edit-btn').forEach(btn => {
      btn.onclick = () => {
        const projectId = btn.dataset.id;
        const project = store.state.projects.find(p => p.id === projectId);
        if (project) this.openProjectModal(project, () => this.render(container));
      };
    });

    // Event: Delete Project
    container.querySelectorAll('.project-delete-btn').forEach(btn => {
      btn.onclick = () => {
        const projectId = btn.dataset.id;
        Modal.confirm({
          title: 'Move Project to Trash?',
          message: 'This project will be moved to Trash and purged after 30 days.',
          confirmText: 'Move to Trash',
          confirmDanger: true,
          onConfirm: async () => {
            await store.softDeleteItem('project', projectId);
            Toast.show('Project moved to Trash', 'info');
            this.render(container);
          }
        });
      };
    });
  },

  renderProjectsHtml(projects) {
    return projects.map(p => {
      const statusSlug = (p.status || 'Planning').toLowerCase().replace(/\s+/g, '-');

      return `
        <div class="project-card">
          <div class="project-card-header">
            <div>
              <span class="badge badge-status badge-status-${statusSlug}">${p.status || 'Planning'}</span>
              <span class="badge badge-category ml-1">${store.getCategoryName(p.categoryId)}</span>
            </div>
            <div class="project-header-actions">
              <button type="button" class="btn btn-icon btn-subtle project-edit-btn" data-id="${p.id}" title="Edit Project">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
              </button>
              <button type="button" class="btn btn-icon btn-danger-subtle project-delete-btn" data-id="${p.id}" title="Delete Project">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
              </button>
            </div>
          </div>

          <h3 class="project-title">${this.escape(p.name)}</h3>
          ${p.description ? `<p class="project-desc">${this.escape(p.description)}</p>` : ''}

          <!-- Next Action Callout -->
          ${p.nextAction ? `
            <div class="project-next-action">
              <div class="next-action-tag">Next Action:</div>
              <div class="next-action-text">${this.escape(p.nextAction)}</div>
            </div>
          ` : ''}

          <!-- Dates & Repository URL -->
          <div class="project-meta-box">
            ${p.startDate || p.targetDate ? `
              <div class="project-timeline">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
                <span>${p.startDate || 'Started'} &rarr; ${p.targetDate || 'Ongoing'}</span>
              </div>
            ` : ''}

            ${p.url ? `
              <a href="${this.escape(p.url)}" target="_blank" rel="noopener noreferrer" class="project-repo-link">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"></path></svg>
                Repository / URL
              </a>
            ` : ''}
          </div>

          ${p.notes ? `
            <div class="project-notes-fold">
              <span class="project-notes-heading">Notes:</span>
              <p class="project-notes-content">${this.escape(p.notes)}</p>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');
  },

  renderEmptyState() {
    return `
      <div class="empty-state full-width">
        <div class="empty-icon">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>
        </div>
        <h3 class="empty-title">No projects found</h3>
        <p class="empty-text">Track your software development tasks, next actions, and GitHub repositories.</p>
      </div>
    `;
  },

  openProjectModal(project = null, onSaved = null) {
    const isEdit = !!project;
    const categories = store.getCategories();
    // Default to software development category if available
    const softwareCat = categories.find(c => c.name.toLowerCase().includes('software')) || categories[0];
    const defaultCatId = softwareCat ? softwareCat.id : 'cat_other';

    const contentHtml = `
      <form id="project-modal-form">
        <div class="form-group">
          <label class="form-label" for="project-form-name">Project Name *</label>
          <input type="text" id="project-form-name" class="input" placeholder="e.g. MyDesk Productivity App" value="${isEdit ? this.escape(project.name) : ''}" required />
        </div>

        <div class="form-row">
          <div class="form-group flex-1">
            <label class="form-label" for="project-form-status">Status</label>
            <select id="project-form-status" class="select">
              <option value="Planning" ${(!isEdit || project.status === 'Planning') ? 'selected' : ''}>Planning</option>
              <option value="In Progress" ${isEdit && project.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
              <option value="On Hold" ${isEdit && project.status === 'On Hold' ? 'selected' : ''}>On Hold</option>
              <option value="Completed" ${isEdit && project.status === 'Completed' ? 'selected' : ''}>Completed</option>
            </select>
          </div>

          <div class="form-group flex-1">
            <label class="form-label" for="project-form-category">Category</label>
            <select id="project-form-category" class="select">
              ${categories.map(c => `
                <option value="${c.id}" ${isEdit && project.categoryId === c.id ? 'selected' : (!isEdit && c.id === defaultCatId ? 'selected' : '')}>${this.escape(c.name)}</option>
              `).join('')}
            </select>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="project-form-next">Next Immediate Action</label>
          <input type="text" id="project-form-next" class="input highlight-input" placeholder="What is the single next task to push this forward?" value="${isEdit && project.nextAction ? this.escape(project.nextAction) : ''}" />
        </div>

        <div class="form-row">
          <div class="form-group flex-1">
            <label class="form-label" for="project-form-start">Start Date</label>
            <input type="date" id="project-form-start" class="input" value="${isEdit && project.startDate ? project.startDate : ''}" />
          </div>
          <div class="form-group flex-1">
            <label class="form-label" for="project-form-target">Target Completion Date</label>
            <input type="date" id="project-form-target" class="input" value="${isEdit && project.targetDate ? project.targetDate : ''}" />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="project-form-url">GitHub or Project URL</label>
          <input type="url" id="project-form-url" class="input" placeholder="https://github.com/..." value="${isEdit && project.url ? this.escape(project.url) : ''}" />
        </div>

        <div class="form-group">
          <label class="form-label" for="project-form-desc">Project Overview</label>
          <input type="text" id="project-form-desc" class="input" placeholder="One-line summary of project goals..." value="${isEdit && project.description ? this.escape(project.description) : ''}" />
        </div>

        <div class="form-group">
          <label class="form-label" for="project-form-notes">Technical Notes & Architecture</label>
          <textarea id="project-form-notes" class="textarea" rows="4" placeholder="Tech stack, API links, milestones, design considerations...">${isEdit && project.notes ? this.escape(project.notes) : ''}</textarea>
        </div>
      </form>
    `;

    Modal.show({
      title: isEdit ? 'Edit Software Project' : 'New Software Project',
      contentHtml,
      footerButtons: [
        { text: 'Cancel', primary: false },
        {
          text: isEdit ? 'Save Changes' : 'Create Project',
          primary: true,
          onClick: async (modalEl) => {
            const nameInput = modalEl.querySelector('#project-form-name');
            const name = nameInput.value.trim();
            if (!name) {
              nameInput.focus();
              return false;
            }

            const status = modalEl.querySelector('#project-form-status').value;
            const categoryId = modalEl.querySelector('#project-form-category').value;
            const nextAction = modalEl.querySelector('#project-form-next').value.trim();
            const startDate = modalEl.querySelector('#project-form-start').value || null;
            const targetDate = modalEl.querySelector('#project-form-target').value || null;
            let url = modalEl.querySelector('#project-form-url').value.trim();
            if (url && !url.startsWith('http://') && !url.startsWith('https://')) {
              url = 'https://' + url;
            }
            const description = modalEl.querySelector('#project-form-desc').value.trim();
            const notes = modalEl.querySelector('#project-form-notes').value.trim();

            await store.saveItem('project', {
              ...(project || {}),
              name,
              status,
              categoryId,
              nextAction,
              startDate,
              targetDate,
              url,
              description,
              notes
            });

            Toast.show(isEdit ? 'Project updated' : 'Project created', 'success');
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
