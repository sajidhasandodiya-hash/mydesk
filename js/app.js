/**
 * MyDesk - Main Application Controller & Router
 * Orchestrates startup, navigation, global search, PWA installation, and event binding.
 */

import { store } from './store.js';
import { GoogleService } from './google.js';
import { GitHubService } from './github.js';
import { SupabaseService } from './supabase.js';
import { syncEngine } from './sync.js';
import { Modal, Toast } from './ui/modal.js';
import { DashboardView } from './ui/dashboard.js';
import { TaskModule } from './ui/tasks.js';
import { FilesModule } from './ui/files.js';
import { LinksModule } from './ui/links.js';
import { ProjectsModule } from './ui/projects.js';
import { NotesModule } from './ui/notes.js';
import { TrashModule } from './ui/trash.js';
import { SettingsModule } from './ui/settings.js';

class AppController {
  constructor() {
    this.currentRoute = 'dashboard';
    this.deferredInstallPrompt = null;
  }

  async init() {
    // 1. Initialize DB and reactive Store
    await store.init();

    // 2. Initialize Modals
    Modal.init();

    // 3. Register Service Worker for PWA
    this.registerServiceWorker();

    // 4. Listen for PWA install prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredInstallPrompt = e;
      const installBtn = document.getElementById('pwa-install-btn');
      if (installBtn) installBtn.classList.remove('hidden');
    });

    // 5. Initialize sync in background if configured
    const clientId = store.state.settings.googleClientId;
    if (clientId) {
      GoogleService.init(clientId, (token, user) => {
        if (user?.email) store.saveUserEmail(user.email);
        this.updateSyncBadge();
      });
    }
    if (SupabaseService.isConfigured() || GitHubService.isConfigured() || clientId) {
      if (navigator.onLine) {
        syncEngine.sync().catch(err => console.log('Initial sync notice:', err.message));
      }
    }

    // 6. Bind UI components
    this.bindNavigation();
    this.bindGlobalSearch();
    this.bindSyncStatusClick();

    // 7. Subscribe store updates to update badges
    store.subscribe((event) => {
      this.updateNavigationBadges();
      this.updateSyncBadge();

      // If active route needs re-render on remote sync or state change
      if (event === 'remote_synced') {
        this.renderCurrentRoute();
      }
    });

    // 8. Handle routing
    window.addEventListener('hashchange', () => this.handleHashChange());
    
    // Initial route handling
    if (!window.location.hash) {
      if (!clientId) {
        // First-time non-technical user welcome: start at dashboard with a helpful banner or settings
        window.location.hash = '#dashboard';
      } else {
        window.location.hash = '#dashboard';
      }
    } else {
      this.handleHashChange();
    }

    this.updateNavigationBadges();
    this.updateSyncBadge();
  }

  handleHashChange() {
    const hash = window.location.hash.replace(/^#/, '').trim() || 'dashboard';
    this.navigate(hash);
  }

  navigate(route) {
    this.currentRoute = route;

    // Update active state in Desktop Sidebar
    document.querySelectorAll('.sidebar-nav-item').forEach(el => {
      const target = el.getAttribute('href').replace(/^#/, '');
      el.classList.toggle('active', target === route);
    });

    // Update active state in Mobile Bottom Bar
    document.querySelectorAll('.mobile-nav-item').forEach(el => {
      const target = el.getAttribute('href').replace(/^#/, '');
      el.classList.toggle('active', target === route);
    });

    // Close mobile "More" menu if open
    const moreDrawer = document.getElementById('mobile-more-drawer');
    if (moreDrawer) moreDrawer.classList.add('hidden');

    this.renderCurrentRoute();

    // Scroll to top of view
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  renderCurrentRoute() {
    const mainContent = document.getElementById('app-content');
    if (!mainContent) return;

    switch (this.currentRoute) {
      case 'dashboard':
        DashboardView.render(mainContent);
        break;
      case 'tasks':
        TaskModule.render(mainContent);
        break;
      case 'files':
        FilesModule.render(mainContent);
        break;
      case 'links':
        LinksModule.render(mainContent);
        break;
      case 'projects':
        ProjectsModule.render(mainContent);
        break;
      case 'notes':
        NotesModule.render(mainContent);
        break;
      case 'trash':
        TrashModule.render(mainContent);
        break;
      case 'settings':
        SettingsModule.render(mainContent);
        break;
      default:
        DashboardView.render(mainContent);
        break;
    }
  }

  bindNavigation() {
    // Mobile More menu toggle
    const mobileMoreBtn = document.getElementById('mobile-more-btn');
    const mobileMoreDrawer = document.getElementById('mobile-more-drawer');
    const closeMoreBtn = document.getElementById('close-more-drawer');

    if (mobileMoreBtn && mobileMoreDrawer) {
      mobileMoreBtn.onclick = () => {
        mobileMoreDrawer.classList.toggle('hidden');
      };
    }

    if (closeMoreBtn && mobileMoreDrawer) {
      closeMoreBtn.onclick = () => {
        mobileMoreDrawer.classList.add('hidden');
      };
    }

    // PWA Install Button
    const installBtn = document.getElementById('pwa-install-btn');
    if (installBtn) {
      installBtn.onclick = async () => {
        if (this.deferredInstallPrompt) {
          this.deferredInstallPrompt.prompt();
          const { outcome } = await this.deferredInstallPrompt.userChoice;
          if (outcome === 'accepted') {
            installBtn.classList.add('hidden');
            Toast.show('MyDesk installed to your device!', 'success');
          }
          this.deferredInstallPrompt = null;
        }
      };
    }
  }

  bindGlobalSearch() {
    const searchInput = document.getElementById('global-search-input');
    const searchDropdown = document.getElementById('global-search-dropdown');
    if (!searchInput || !searchDropdown) return;

    // Keyboard shortcut: Ctrl+K or /
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
      }
    });

    searchInput.addEventListener('input', (e) => {
      const query = e.target.value.trim();
      if (!query) {
        searchDropdown.classList.add('hidden');
        searchDropdown.innerHTML = '';
        return;
      }

      const results = store.globalSearch(query);
      if (results.length === 0) {
        searchDropdown.innerHTML = `
          <div class="search-empty-result">
            No items matching "<strong>${this.escape(query)}</strong>"
          </div>
        `;
      } else {
        searchDropdown.innerHTML = `
          <div class="search-results-list">
            ${results.slice(0, 10).map(r => `
              <div class="search-result-item" data-type="${r.type}" data-id="${r.id}">
                <div class="search-item-badge type-${r.type}">${r.type}</div>
                <div class="search-item-info">
                  <div class="search-item-title">${this.escape(r.title)}</div>
                  <div class="search-item-sub">${this.escape(r.subtitle || r.category)}</div>
                </div>
                <span class="search-item-cat">${this.escape(r.category)}</span>
              </div>
            `).join('')}
          </div>
        `;

        searchDropdown.querySelectorAll('.search-result-item').forEach(itemEl => {
          itemEl.onclick = () => {
            const type = itemEl.dataset.type;
            const id = itemEl.dataset.id;
            searchDropdown.classList.add('hidden');
            searchInput.value = '';

            // Route to appropriate module
            if (type === 'task') window.location.hash = '#tasks';
            else if (type === 'file') window.location.hash = '#files';
            else if (type === 'link') window.location.hash = '#links';
            else if (type === 'project') window.location.hash = '#projects';
            else if (type === 'note') window.location.hash = '#notes';
          };
        });
      }

      searchDropdown.classList.remove('hidden');
    });

    // Close search dropdown on click outside
    document.addEventListener('click', (e) => {
      if (!searchInput.contains(e.target) && !searchDropdown.contains(e.target)) {
        searchDropdown.classList.add('hidden');
      }
    });
  }

  bindSyncStatusClick() {
    const triggerElements = document.querySelectorAll('.sync-trigger-btn');
    triggerElements.forEach(el => {
      el.onclick = () => {
        window.location.hash = '#settings';
      };
    });
  }

  updateNavigationBadges() {
    const pendingTasksCount = store.getTasks('pending').length;
    const trashCount = store.getTrashItems().length;

    // Desktop badges
    const desktopTaskBadge = document.getElementById('sidebar-task-badge');
    if (desktopTaskBadge) {
      desktopTaskBadge.textContent = pendingTasksCount;
      desktopTaskBadge.classList.toggle('hidden', pendingTasksCount === 0);
    }

    const desktopTrashBadge = document.getElementById('sidebar-trash-badge');
    if (desktopTrashBadge) {
      desktopTrashBadge.textContent = trashCount;
      desktopTrashBadge.classList.toggle('hidden', trashCount === 0);
    }

    // Mobile badge
    const mobileTaskBadge = document.getElementById('mobile-task-badge');
    if (mobileTaskBadge) {
      mobileTaskBadge.textContent = pendingTasksCount;
      mobileTaskBadge.classList.toggle('hidden', pendingTasksCount === 0);
    }
  }

  updateSyncBadge() {
    const syncState = store.state.syncState;
    const clientId = store.state.settings.googleClientId;
    const isConnected = GoogleService.isSignedIn();

    const indicatorDots = document.querySelectorAll('.sync-status-dot');
    const statusLabels = document.querySelectorAll('.sync-status-label');

    let dotClass = 'dot-idle';
    let text = 'Drive Not Configured';

    if (!clientId) {
      dotClass = 'dot-idle';
      text = 'Setup Google Drive';
    } else if (!navigator.onLine) {
      dotClass = 'dot-offline';
      text = 'Offline';
    } else if (syncState.status === 'syncing') {
      dotClass = 'dot-syncing';
      text = 'Syncing...';
    } else if (syncState.status === 'error') {
      dotClass = 'dot-error';
      text = 'Sync Action Needed';
    } else if (isConnected) {
      dotClass = 'dot-synced';
      text = 'Synced with Drive';
    } else {
      dotClass = 'dot-idle';
      text = 'Sign In to Sync';
    }

    indicatorDots.forEach(dot => {
      dot.className = `sync-status-dot ${dotClass}`;
    });

    statusLabels.forEach(label => {
      label.textContent = text;
    });
  }

  async registerServiceWorker() {
    if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      try {
        const reg = await navigator.serviceWorker.register('./service-worker.js', { scope: './' });
        console.log('MyDesk ServiceWorker active:', reg.scope);
      } catch (err) {
        console.warn('ServiceWorker registration note:', err);
      }
    }
  }

  escape(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}

// Start application once DOM is ready
window.addEventListener('DOMContentLoaded', () => {
  const app = new AppController();
  app.init().catch(console.error);
});
