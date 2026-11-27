/**
 * MyDesk - Settings Module
 * 1. Supabase email/password sync configuration.
 * 2. Categories manager with ID preservation and safe reassignments.
 * 3. Local JSON backup export/import and trash management.
 */

import { store } from '../store.js';
import { SupabaseService } from '../supabase.js';
import { syncEngine } from '../sync.js';
import { Modal, Toast } from './modal.js';

export const SettingsModule = {
  render(container) {
    const settings = store.state.settings;
    const categories = store.getCategories();
    const sbConnected = SupabaseService.isConfigured();

    const formattedSyncTime = settings.lastSyncTime
      ? new Date(settings.lastSyncTime).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
      : 'Never';

    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1 class="view-title">Settings</h1>
          <p class="view-subtitle">Manage private cloud sync, category tags, and data backups.</p>
        </div>
      </div>

      <!-- SECTION 1: SUPABASE CONNECTION -->
      <div class="card settings-section">
        <div class="settings-section-header">
          <div class="section-icon-badge">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="5" rx="9" ry="3"></ellipse><path d="M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5"></path><path d="M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3"></path></svg>
          </div>
          <div>
            <h2 class="section-title">1. Private Cloud Sync</h2>
            <p class="section-subtitle">Your own free Supabase database with email + password login. Only your account can read your data.</p>
          </div>
        </div>

        <div class="settings-content">
          <div class="form-group">
            <label class="form-label" for="supabase-url-input">Project URL</label>
            <input type="text" id="supabase-url-input" class="input font-mono text-sm" placeholder="https://xxxxxxxx.supabase.co" value="${this.escape(settings.supabaseUrl)}" />
          </div>

          <div class="form-group mt-3">
            <label class="form-label" for="supabase-key-input">Anon / public key</label>
            <input type="password" id="supabase-key-input" class="input font-mono text-sm" placeholder="eyJhbGci..." value="${this.escape(settings.supabaseKey)}" />
            <small class="form-help">Found in Supabase → Project Settings → API. This key is safe to paste here.</small>
          </div>

          <div class="form-group mt-3">
            <label class="form-label" for="supabase-email-input">Your email</label>
            <input type="email" id="supabase-email-input" class="input text-sm" placeholder="you@example.com" value="${this.escape(settings.supabaseEmail)}" />
          </div>

          <div class="form-group mt-3">
            <label class="form-label" for="supabase-password-input">Password</label>
            <input type="password" id="supabase-password-input" class="input text-sm" placeholder="Your Supabase password" value="" />
            <small class="form-help">Only used to sign in — your password is never saved in the app.</small>
          </div>

          <div class="status-summary-box ${sbConnected ? 'status-box-connected' : 'status-box-disconnected'} mt-3">
            <div class="status-indicator-dot ${sbConnected ? 'dot-active' : 'dot-inactive'}"></div>
            <div class="status-summary-text">
              <div class="status-main-label"><strong>Status:</strong> ${sbConnected ? `Signed in as ${this.escape(settings.supabaseEmail)}` : (settings.supabaseUrl ? 'Sign in with email and password' : 'Setup required')}</div>
              <div class="status-sub-label">Last Sync: <strong>${formattedSyncTime}</strong></div>
            </div>
          </div>

          <div class="btn-group mt-3 flex-wrap">
            <button type="button" class="btn btn-primary" id="supabase-connect-btn">Sign In & Sync</button>
            <button type="button" class="btn btn-secondary" id="sync-now-btn">Sync Now</button>
            <button type="button" class="btn btn-subtle" id="test-sync-btn">Test Connection</button>
          </div>

          <details class="guide-details mt-4">
            <summary class="guide-summary">One-time setup (5 minutes)</summary>
            <div class="guide-body">
              <ol class="guide-steps">
                <li>Create a free project at <a href="https://supabase.com/dashboard/new" target="_blank" rel="noopener noreferrer">supabase.com</a>.</li>
                <li>Open <strong>Authentication → Users → Add user</strong>, enter your email and a password (tick <strong>Auto Confirm</strong> if shown).</li>
                <li>Open <strong>SQL Editor → New query</strong>, paste the SQL below, click <strong>Run</strong>:</li>
              </ol>
              <pre class="code-copy-row"><code>create table if not exists public.mydesk (
  user_id uuid primary key references auth.users(id),
  data jsonb not null
);
alter table public.mydesk enable row level security;
grant select, insert, update, delete on public.mydesk to authenticated;
grant select on public.mydesk to anon;
drop policy if exists "own data" on public.mydesk;
create policy "own data" on public.mydesk
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);</code></pre>
              <ol class="guide-steps" start="4">
                <li>Open <strong>Project Settings → API</strong>. Copy the <strong>Project URL</strong> and <strong>anon key</strong> into the fields above.</li>
                <li>Enter your email and password, click <strong>Sign In & Sync</strong>.</li>
                <li>On your other device, use the <strong>same URL, key, email and password</strong>.</li>
              </ol>
            </div>
          </details>
        </div>
      </div>

      <!-- SECTION 2: CATEGORIES -->
      <div class="card settings-section mt-4">
        <div class="settings-section-header">
          <div class="section-icon-badge">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>
          </div>
          <div>
            <h2 class="section-title">2. Category Manager</h2>
            <p class="section-subtitle">Categories are stored with persistent internal IDs and shared across tasks, files, links, projects, and notes.</p>
          </div>
        </div>

        <div class="settings-content">
          <div class="d-flex gap-2 mb-3">
            <input type="text" id="new-cat-name-input" class="input flex-1" placeholder="Add new category (e.g. Research, Hobbies)..." />
            <button type="button" class="btn btn-primary" id="add-cat-btn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
              Add
            </button>
          </div>

          <div class="categories-admin-list">
            ${categories.map((c, idx) => `
              <div class="category-admin-row">
                <div class="cat-left">
                  <span class="cat-badge-dot" style="background-color: ${c.color || '#64748b'};"></span>
                  <strong class="cat-name">${this.escape(c.name)}</strong>
                  <span class="cat-id-tag">ID: ${c.id}</span>
                </div>

                <div class="cat-actions">
                  <button type="button" class="btn btn-icon btn-subtle move-cat-up-btn" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''} title="Move Up">
                    &uarr;
                  </button>
                  <button type="button" class="btn btn-icon btn-subtle move-cat-down-btn" data-idx="${idx}" ${idx === categories.length - 1 ? 'disabled' : ''} title="Move Down">
                    &darr;
                  </button>
                  <button type="button" class="btn btn-icon btn-subtle rename-cat-btn" data-id="${c.id}" data-name="${this.escape(c.name)}" title="Rename Category">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                  </button>
                  ${c.id !== 'cat_other' ? `
                    <button type="button" class="btn btn-icon btn-danger-subtle delete-cat-btn" data-id="${c.id}" data-name="${this.escape(c.name)}" title="Delete Category">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                    </button>
                  ` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- SECTION 3: DATA & BACKUPS -->
      <div class="card settings-section mt-4">
        <div class="settings-section-header">
          <div class="section-icon-badge">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
          </div>
          <div>
            <h2 class="section-title">3. Data & Backups</h2>
            <p class="section-subtitle">Export a full JSON backup, restore one, or manage deleted items.</p>
          </div>
        </div>

        <div class="settings-content">
          <div class="d-flex gap-3 flex-wrap">
            <button type="button" class="btn btn-secondary" id="export-backup-btn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
              Export Local Backup (JSON)
            </button>

            <label class="btn btn-secondary file-upload-label">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
              Import Backup File
              <input type="file" id="import-backup-input" accept=".json" class="hidden" />
            </label>

            <a href="#trash" class="btn btn-subtle">
              Manage Trash (${store.getTrashItems().length} items)
            </a>
          </div>
        </div>
      </div>
    `;

    // --- BIND EVENT HANDLERS ---

    const sbConnectBtn = container.querySelector('#supabase-connect-btn');
    sbConnectBtn.onclick = async () => {
      const url = container.querySelector('#supabase-url-input').value.trim();
      const key = container.querySelector('#supabase-key-input').value.trim();
      const email = container.querySelector('#supabase-email-input').value.trim();
      const password = container.querySelector('#supabase-password-input').value;
      if (!url || !key || !email || !password) {
        Toast.show('Enter URL, key, email and password', 'warning');
        return;
      }
      try {
        sbConnectBtn.disabled = true;
        sbConnectBtn.textContent = 'Connecting...';
        await SupabaseService.verify(url, key);
        const signedInEmail = await SupabaseService.signIn(url, key, email, password);
        Toast.show(`Signed in as ${signedInEmail}`, 'success');
        await store.setLastSyncTime(null);
        await syncEngine.sync(true);
        this.render(container);
      } catch (err) {
        Toast.show(`Supabase connection failed: ${err.message}`, 'error');
      } finally {
        sbConnectBtn.disabled = false;
        sbConnectBtn.textContent = 'Sign In & Sync';
      }
    };

    const syncNowBtn = container.querySelector('#sync-now-btn');
    syncNowBtn.onclick = async () => {
      try {
        syncNowBtn.disabled = true;
        syncNowBtn.textContent = 'Syncing...';
        const res = await syncEngine.sync(true);
        if (res) Toast.show(res.conflicts > 0 ? `Sync complete with ${res.conflicts} conflict preserved` : 'Sync complete', 'success');
      } catch (err) {
        Toast.show(`Sync failed: ${err.message}`, 'error');
      } finally {
        this.render(container);
      }
    };

    const testSyncBtn = container.querySelector('#test-sync-btn');
    testSyncBtn.onclick = async () => {
      try {
        testSyncBtn.disabled = true;
        testSyncBtn.textContent = 'Testing...';
        const url = container.querySelector('#supabase-url-input').value.trim();
        const key = container.querySelector('#supabase-key-input').value.trim();
        if (!url || !key) {
          Toast.show('Enter the Project URL and anon key first', 'warning');
          return;
        }
        await SupabaseService.verify(url, key);
        Toast.show('Connection OK! Supabase table is reachable.', 'success');
      } catch (err) {
        Toast.show(`Connection Test Failed: ${err.message}`, 'error');
      } finally {
        testSyncBtn.disabled = false;
        testSyncBtn.textContent = 'Test Connection';
      }
    };

    // Add Category
    container.querySelector('#add-cat-btn').onclick = async () => {
      const input = container.querySelector('#new-cat-name-input');
      const name = input.value.trim();
      if (!name) return;

      const colors = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'];
      const randomColor = colors[Math.floor(Math.random() * colors.length)];

      await store.addCategory(name, randomColor);
      input.value = '';
      Toast.show(`Category "${name}" added`, 'success');
      this.render(container);
    };

    // Rename Category
    container.querySelectorAll('.rename-cat-btn').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.id;
        const currentName = btn.dataset.name;

        Modal.show({
          title: 'Rename Category',
          contentHtml: `
            <div class="form-group">
              <label class="form-label">Category Name</label>
              <input type="text" id="rename-cat-input" class="input" value="${this.escape(currentName)}" required />
              <small class="form-help">All existing tasks, notes, links, and files linked to this category will automatically update.</small>
            </div>
          `,
          footerButtons: [
            { text: 'Cancel', primary: false },
            {
              text: 'Save',
              primary: true,
              onClick: async (modalEl) => {
                const newName = modalEl.querySelector('#rename-cat-input').value.trim();
                if (!newName) return false;
                await store.updateCategory(id, { name: newName });
                Toast.show('Category renamed', 'success');
                this.render(container);
                return true;
              }
            }
          ]
        });
      };
    });

    // Move Category Up / Down
    container.querySelectorAll('.move-cat-up-btn').forEach(btn => {
      btn.onclick = async () => {
        const idx = parseInt(btn.dataset.idx, 10);
        if (idx <= 0) return;
        const ids = categories.map(c => c.id);
        const temp = ids[idx];
        ids[idx] = ids[idx - 1];
        ids[idx - 1] = temp;
        await store.reorderCategories(ids);
        this.render(container);
      };
    });

    container.querySelectorAll('.move-cat-down-btn').forEach(btn => {
      btn.onclick = async () => {
        const idx = parseInt(btn.dataset.idx, 10);
        if (idx >= categories.length - 1) return;
        const ids = categories.map(c => c.id);
        const temp = ids[idx];
        ids[idx] = ids[idx + 1];
        ids[idx + 1] = temp;
        await store.reorderCategories(ids);
        this.render(container);
      };
    });

    // Delete Category (with safe reassignment)
    container.querySelectorAll('.delete-cat-btn').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.id;
        const name = btn.dataset.name;
        const otherCats = categories.filter(c => c.id !== id);

        Modal.show({
          title: `Delete Category: ${name}?`,
          contentHtml: `
            <p class="mb-3">Deleting this category will reassign any linked tasks, notes, files, and links to ensure no data is lost.</p>
            <div class="form-group">
              <label class="form-label" for="reassign-cat-select">Move existing items to:</label>
              <select id="reassign-cat-select" class="select">
                ${otherCats.map(c => `<option value="${c.id}">${this.escape(c.name)}</option>`).join('')}
              </select>
            </div>
          `,
          footerButtons: [
            { text: 'Cancel', primary: false },
            {
              text: 'Delete & Reassign',
              primary: false,
              danger: true,
              onClick: async (modalEl) => {
                const fallbackId = modalEl.querySelector('#reassign-cat-select').value;
                await store.deleteCategory(id, fallbackId);
                Toast.show(`Category deleted. Items moved to ${store.getCategoryName(fallbackId)}.`, 'info');
                this.render(container);
                return true;
              }
            }
          ]
        });
      };
    });

    // Export Backup
    container.querySelector('#export-backup-btn').onclick = () => {
      const data = store.exportDataPackage();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const dateStr = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
      a.href = url;
      a.download = `MyDesk_Backup_${dateStr}.json`;
      a.click();
      URL.revokeObjectURL(url);
      Toast.show('Backup downloaded', 'success');
    };

    // Import Backup
    const importInput = container.querySelector('#import-backup-input');
    importInput.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const pkg = JSON.parse(event.target.result);
          Modal.confirm({
            title: 'Restore Backup File?',
            message: `This will import records from "${file.name}". Existing local data will be replaced/updated. Continue?`,
            confirmText: 'Restore Backup',
            confirmDanger: true,
            onConfirm: async () => {
              await store.importDataPackage(pkg);
              Toast.show('Backup restored successfully', 'success');
              this.render(container);
            }
          });
        } catch (err) {
          Toast.show(`Failed to parse backup: ${err.message}`, 'error');
        }
      };
      reader.readAsText(file);
    };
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
