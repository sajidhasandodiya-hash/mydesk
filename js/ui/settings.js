/**
 * MyDesk - Settings Module
 * 1. Google OAuth & Drive Sync configuration.
 * 2. Categories manager with ID preservation and safe reassignments.
 * 3. Data management: Local Export/Import and Google Drive versioned backups list/restore.
 */

import { store } from '../store.js';
import { GoogleService } from '../google.js';
import { GitHubService } from '../github.js';
import { SupabaseService } from '../supabase.js';
import { syncEngine } from '../sync.js';
import { Modal, Toast } from './modal.js';

export const SettingsModule = {
  render(container) {
    const settings = store.state.settings;
    const syncState = store.state.syncState;
    const categories = store.getCategories();
    const currentOrigin = window.location.origin;

    const isConnected = GoogleService.isSignedIn();
    const ghConnected = GitHubService.isConfigured();
    const sbConnected = SupabaseService.isConfigured();
    const user = GoogleService.getUser();
    const userEmail = user?.email || settings.userEmail || (isConnected ? 'Connected' : 'Not Connected');

    const formattedSyncTime = settings.lastSyncTime 
      ? new Date(settings.lastSyncTime).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
      : 'Never';

    container.innerHTML = `
      <div class="view-header">
        <div>
          <h1 class="view-title">Settings</h1>
          <p class="view-subtitle">Manage cloud sync, category tags, and data backups.</p>
        </div>
      </div>

      <!-- SECTION 1: SUPABASE CONNECTION -->
      <div class="card settings-section">
        <div class="settings-section-header">
          <div class="section-icon-badge">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="5" rx="9" ry="3"></ellipse><path d="M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5"></path><path d="M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3"></path></svg>
          </div>
          <div>
            <h2 class="section-title">1. Supabase Database Sync</h2>
            <p class="section-subtitle">Your own free cloud database. One setup, then automatic sync between all devices.</p>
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
            <label class="form-label" for="supabase-room-input">Sync Code</label>
            <div class="d-flex gap-2">
              <input type="text" id="supabase-room-input" class="input flex-1 font-mono text-sm" placeholder="Leave blank — generated automatically" value="${this.escape(settings.supabaseRoom)}" />
              <button type="button" class="btn btn-subtle" id="supabase-copy-room-btn" ${settings.supabaseRoom ? '' : 'disabled'}>Copy Code</button>
            </div>
            <small class="form-help">First device: leave blank. Second device: paste the same code to share the same data.</small>
          </div>

          <div class="status-summary-box ${sbConnected ? 'status-box-connected' : 'status-box-disconnected'} mt-3">
            <div class="status-indicator-dot ${sbConnected ? 'dot-active' : 'dot-inactive'}"></div>
            <div class="status-summary-text">
              <div class="status-main-label"><strong>Status:</strong> ${sbConnected ? 'Supabase sync active' : (settings.supabaseUrl ? 'Key and sync code needed' : 'Setup required')}</div>
              <div class="status-sub-label">Last Sync: <strong>${formattedSyncTime}</strong></div>
            </div>
          </div>

          <div class="btn-group mt-3 flex-wrap">
            <button type="button" class="btn btn-primary" id="supabase-connect-btn">Connect Supabase</button>
          </div>

          <details class="guide-details mt-4">
            <summary class="guide-summary">One-time setup (5 minutes)</summary>
            <div class="guide-body">
              <ol class="guide-steps">
                <li>Create a free project at <a href="https://supabase.com/dashboard/new" target="_blank" rel="noopener noreferrer">supabase.com</a>.</li>
                <li>Open <strong>SQL Editor</strong> → <strong>New query</strong>, paste the SQL below, click <strong>Run</strong>:</li>
              </ol>
              <pre class="code-copy-row"><code>create table if not exists public.mydesk (
  id text primary key,
  data jsonb not null
);
alter table public.mydesk disable row level security;
grant all on public.mydesk to anon;</code></pre>
              <ol class="guide-steps" start="3">
                <li>Open <strong>Project Settings → API</strong>. Copy the <strong>Project URL</strong> and <strong>anon key</strong> into the fields above.</li>
                <li>Click <strong>Connect Supabase</strong>. A Sync Code appears — copy it.</li>
                <li>On your other device, paste the <strong>same URL, key and Sync Code</strong>, then <strong>Connect Supabase</strong>.</li>
              </ol>
            </div>
          </details>
        </div>
      </div>

      <!-- SECTION 2: GITHUB CONNECTION -->
      <div class="card settings-section">
        <div class="settings-section-header">
          <div class="section-icon-badge">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2.2c-3.2.7-3.88-1.54-3.88-1.54-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.78 1.19 1.78 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.04 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.58.23 2.75.12 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.68 5.38-5.24 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z"></path></svg>
          </div>
          <div>
            <h2 class="section-title">2. GitHub Sync</h2>
            <p class="section-subtitle">Automatic sync between your laptop and phone using a private GitHub gist. No Google account needed.</p>
          </div>
        </div>

        <div class="settings-content">
          <div class="form-group">
            <label class="form-label" for="github-token-input">GitHub Personal Access Token</label>
            <div class="d-flex gap-2">
              <input type="password" id="github-token-input" class="input flex-1 font-mono text-sm" placeholder="github_pat_..." value="${this.escape(settings.githubToken)}" />
              <button type="button" class="btn btn-secondary" id="save-github-token-btn">Save Token</button>
            </div>
            <small class="form-help">Use the pre-filled link below — no checkboxes to tick. The token stays in this browser only.</small>
          </div>

          <div class="form-group mt-3">
            <label class="form-label" for="github-gist-input">Sync Gist ID</label>
            <div class="d-flex gap-2">
              <input type="text" id="github-gist-input" class="input flex-1 font-mono text-sm" placeholder="Leave blank — created automatically" value="${this.escape(settings.githubGistId)}" />
              <button type="button" class="btn btn-secondary" id="save-github-gist-btn">Save ID</button>
            </div>
            <small class="form-help">On your first device leave this blank — Connect creates it. Copy the ID it shows and paste it on your other device.</small>
          </div>

          <div class="status-summary-box ${ghConnected ? 'status-box-connected' : 'status-box-disconnected'} mt-3">
            <div class="status-indicator-dot ${ghConnected ? 'dot-active' : 'dot-inactive'}"></div>
            <div class="status-summary-text">
              <div class="status-main-label"><strong>Status:</strong> ${ghConnected ? 'GitHub sync active' : (settings.githubToken ? 'Gist ID needed' : 'Setup required')}</div>
              <div class="status-sub-label">Last Sync: <strong>${formattedSyncTime}</strong></div>
            </div>
          </div>

          <div class="btn-group mt-3 flex-wrap">
            <button type="button" class="btn btn-primary" id="github-connect-btn">Connect GitHub</button>
            <button type="button" class="btn btn-subtle" id="github-copy-gist-btn" ${settings.githubGistId ? '' : 'disabled'}>Copy Gist ID</button>
          </div>

          <details class="guide-details mt-4">
            <summary class="guide-summary">Get the token (30 seconds)</summary>
            <div class="guide-body">
              <ol class="guide-steps">
                <li>Open <a href="https://github.com/settings/personal-access-tokens/new?name=MyDesk%20Sync&description=MyDesk%20private%20data%20sync&gists=write&expires_in=365" target="_blank" rel="noopener noreferrer">this pre-filled GitHub token link</a>. Everything is already selected.</li>
                <li>Scroll down and click <strong>Generate token</strong>, then copy it (starts with <code>github_pat_</code>).</li>
                <li>Paste it above → <strong>Save Token</strong> → <strong>Connect GitHub</strong>. The app creates the gist and shows its ID — copy it.</li>
                <li>On your other device, open the same MyDesk URL, paste the <strong>same token and gist ID</strong>, then click <strong>Connect GitHub</strong>.</li>
              </ol>
            </div>
          </details>
        </div>
      </div>

      <!-- SECTION 2: GOOGLE CONNECTION -->
      <div class="card settings-section">
        <div class="settings-section-header">
          <div class="section-icon-badge">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"></path></svg>
          </div>
          <div>
            <h2 class="section-title">3. Google Drive Cloud Sync</h2>
            <p class="section-subtitle">Synchronize tasks, notes, files, and links automatically between your Windows PC and Android phone.</p>
          </div>
        </div>

        <div class="settings-content">
          <!-- Client ID Input -->
          <div class="form-group">
            <label class="form-label" for="google-client-id-input">
              Google OAuth Client ID
              <span class="label-badge">Public Credential</span>
            </label>
            <div class="d-flex gap-2">
              <input 
                type="text" 
                id="google-client-id-input" 
                class="input flex-1 font-mono text-sm" 
                placeholder="e.g. 1234567890-abcdefg123456.apps.googleusercontent.com" 
                value="${this.escape(settings.googleClientId)}" 
              />
              <button type="button" class="btn btn-secondary" id="save-client-id-btn">Save ID</button>
            </div>
            <small class="form-help">
              Stored securely in your local browser storage. No client secret is ever required or requested.
            </small>
          </div>

          <!-- Connection Status Card -->
          <div class="status-summary-box ${isConnected ? 'status-box-connected' : 'status-box-disconnected'} mt-3">
            <div class="status-indicator-dot ${isConnected ? 'dot-active' : 'dot-inactive'}"></div>
            <div class="status-summary-text">
              <div class="status-main-label">
                <strong>Status:</strong> ${isConnected ? 'Connected to Google Account' : (settings.googleClientId ? 'Disconnected / Sign In Required' : 'Setup Required')}
              </div>
              <div class="status-sub-label">
                ${settings.userEmail ? `<span>Account: <strong>${this.escape(settings.userEmail)}</strong></span> • ` : ''}
                <span>Last Sync: <strong>${formattedSyncTime}</strong></span>
              </div>
            </div>
          </div>

          <!-- Action Buttons -->
          <div class="btn-group mt-3 flex-wrap">
            ${!isConnected ? `
              <button type="button" class="btn btn-primary" id="google-signin-btn">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"></path><polyline points="10 17 15 12 10 7"></polyline><line x1="15" y1="12" x2="3" y2="12"></line></svg>
                Sign In with Google
              </button>
            ` : `
              <button type="button" class="btn btn-secondary" id="google-reconnect-btn" title="Refresh session token">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>
                Reconnect
              </button>
              <button type="button" class="btn btn-subtle" id="google-signout-btn">
                Sign Out
              </button>
            `}
            <button type="button" class="btn btn-secondary" id="sync-now-btn" ${!settings.googleClientId ? 'disabled' : ''}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"></path></svg>
              Sync Now
            </button>
            <button type="button" class="btn btn-subtle" id="test-sync-btn" ${!settings.googleClientId ? 'disabled' : ''}>
              Test Connection
            </button>
          </div>

          <!-- Step-by-Step Google Cloud Guide -->
          <div class="setup-guide-accordion mt-4">
            <details class="guide-details" ${!settings.googleClientId ? 'open' : ''}>
              <summary class="guide-summary">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
                How to create your Google OAuth Client ID (Free & 3 Minutes)
              </summary>
              <div class="guide-body">
                <ol class="guide-steps">
                  <li>Go to the <a href="https://console.cloud.google.com/" target="_blank" rel="noopener noreferrer">Google Cloud Console</a> and create or select a project (e.g. <em>"MyDesk App"</em>).</li>
                  <li>In <strong>APIs & Services &gt; Library</strong>, search for <strong>Google Drive API</strong> and click <strong>Enable</strong>.</li>
                  <li>In <strong>APIs & Services &gt; OAuth consent screen</strong>:
                    <ul>
                      <li>Choose User Type: <strong>External</strong>.</li>
                      <li>App Name: <code>MyDesk</code>, add your support email.</li>
                      <li>Under <strong>Scopes</strong>, add <code>.../auth/drive.file</code> (only access to files created by MyDesk).</li>
                      <li>Under <strong>Test users</strong>: <strong>Important!</strong> Add your own Google email address (in Testing mode, only added test users can log in).</li>
                    </ul>
                  </li>
                  <li>In <strong>APIs & Services &gt; Credentials</strong>:
                    <ul>
                      <li>Click <strong>+ Create Credentials &gt; OAuth client ID</strong>.</li>
                      <li>Application type: <strong>Web application</strong>.</li>
                      <li>Under <strong>Authorized JavaScript origins</strong>, click <em>+ Add URI</em> and enter:
                        <div class="code-copy-row mt-1 mb-1">
                          <code id="exact-origin-code">${this.escape(currentOrigin)}</code>
                          <button type="button" class="btn btn-sm btn-secondary" id="copy-origin-btn">Copy</button>
                        </div>
                        <small class="text-muted">(If hosting on GitHub Pages, also add your GitHub Pages root URL e.g. <code>https://yourusername.github.io</code>).</small>
                      </li>
                      <li>Leave Authorized redirect URIs blank.</li>
                      <li>Click <strong>Create</strong>. Copy the <strong>Client ID</strong> and paste it into the field above!</li>
                    </ul>
                  </li>
                </ol>
                <div class="note-box">
                  <strong>Note on Google Testing Mode:</strong> While in Testing mode, tokens may expire every 7 days; click "Reconnect" anytime to renew.
                </div>
              </div>
            </details>
          </div>
        </div>
      </div>

      <!-- SECTION 2: CATEGORIES -->
      <div class="card settings-section mt-4">
        <div class="settings-section-header">
          <div class="section-icon-badge">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>
          </div>
          <div>
            <h2 class="section-title">4. Category Manager</h2>
            <p class="section-subtitle">Categories are stored with persistent internal IDs and shared across tasks, files, links, projects, and notes.</p>
          </div>
        </div>

        <div class="settings-content">
          <!-- Add Category Form -->
          <div class="d-flex gap-2 mb-3">
            <input type="text" id="new-cat-name-input" class="input flex-1" placeholder="Add new category (e.g. Research, Hobbies)..." />
            <button type="button" class="btn btn-primary" id="add-cat-btn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
              Add
            </button>
          </div>

          <!-- Categories List -->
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
            <h2 class="section-title">5. Data & Backups</h2>
            <p class="section-subtitle">Export manual JSON backups, restore files, or recover previous versions from Google Drive.</p>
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

          <!-- Remote Google Drive Backups List -->
          <div class="drive-backups-container mt-4">
            <div class="d-flex justify-between items-center mb-2">
              <h3 class="subsection-title">Google Drive Previous Versions (Last 10 Backups)</h3>
              <button type="button" class="btn btn-sm btn-subtle" id="load-backups-btn" ${!isConnected ? 'disabled' : ''}>
                Refresh Drive Versions
              </button>
            </div>
            <div id="drive-backups-list-target">
              <p class="text-sm text-muted">
                ${isConnected ? 'Click "Refresh Drive Versions" to view snapshots stored in your Google Drive Backups folder.' : 'Connect to Google Drive above to view automatic Drive snapshots.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    `;

    // --- BIND EVENT HANDLERS ---

    // Copy Origin URL
    const copyBtn = container.querySelector('#copy-origin-btn');
    if (copyBtn) {
      copyBtn.onclick = () => {
        navigator.clipboard.writeText(currentOrigin);
        copyBtn.textContent = 'Copied!';
        setTimeout(() => copyBtn.textContent = 'Copy', 2000);
      };
    }

    // Supabase sync controls
    const sbConnectBtn = container.querySelector('#supabase-connect-btn');
    sbConnectBtn.onclick = async () => {
      const url = container.querySelector('#supabase-url-input').value.trim();
      const key = container.querySelector('#supabase-key-input').value.trim();
      const room = container.querySelector('#supabase-room-input').value.trim();
      if (!url || !key) {
        Toast.show('Enter the Project URL and anon key first', 'warning');
        return;
      }
      try {
        sbConnectBtn.disabled = true;
        sbConnectBtn.textContent = 'Connecting...';
        await SupabaseService.verify(url, key);
        await store.saveSupabaseConfig(url, key, room);
        const finalRoom = room || await SupabaseService.createRoom(store.exportDataPackage());
        Toast.show(`Connected! Sync Code: ${finalRoom} — copy it to your other device`, 'success');
        await store.setLastSyncTime(null);
        await syncEngine.sync(true);
        this.render(container);
      } catch (err) {
        Toast.show(`Supabase connection failed: ${err.message}`, 'error');
      } finally {
        sbConnectBtn.disabled = false;
        sbConnectBtn.textContent = 'Connect Supabase';
      }
    };

    const sbCopyBtn = container.querySelector('#supabase-copy-room-btn');
    sbCopyBtn.onclick = () => {
      navigator.clipboard.writeText(settings.supabaseRoom).then(() => {
        sbCopyBtn.textContent = 'Copied!';
        setTimeout(() => sbCopyBtn.textContent = 'Copy Code', 2000);
      }).catch(() => Toast.show('Could not copy — select the code manually', 'warning'));
    };

    // GitHub sync controls
    container.querySelector('#save-github-token-btn').onclick = async () => {
      const val = container.querySelector('#github-token-input').value.trim();
      await store.saveGitHubToken(val);
      Toast.show(val ? 'GitHub token saved' : 'Token cleared', val ? 'success' : 'info');
      this.render(container);
    };

    container.querySelector('#save-github-gist-btn').onclick = async () => {
      const val = container.querySelector('#github-gist-input').value.trim();
      await store.saveGitHubGistId(val);
      Toast.show(val ? 'Gist ID saved' : 'Gist ID cleared', val ? 'success' : 'info');
      this.render(container);
    };

    const ghConnectBtn = container.querySelector('#github-connect-btn');
    ghConnectBtn.onclick = async () => {
      const token = container.querySelector('#github-token-input').value.trim();
      let gistId = container.querySelector('#github-gist-input').value.trim();
      if (!token) {
        Toast.show('Paste your GitHub token first', 'warning');
        container.querySelector('#github-token-input').focus();
        return;
      }
      try {
        ghConnectBtn.disabled = true;
        ghConnectBtn.textContent = 'Connecting...';
        await GitHubService.verify(token);
        await store.saveGitHubToken(token);
        if (gistId && gistId !== settings.githubGistId) await store.saveGitHubGistId(gistId);
        if (!gistId) {
          gistId = await GitHubService.createGist(store.exportDataPackage());
          await store.saveGitHubGistId(gistId);
          Toast.show(`Connected! Gist ID: ${gistId} — copy it to your other device`, 'success');
        } else {
          Toast.show('Connected to GitHub sync', 'success');
        }
        await store.setLastSyncTime(null);
        await syncEngine.sync(true);
        this.render(container);
      } catch (err) {
        Toast.show(`GitHub connection failed: ${err.message}`, 'error');
      } finally {
        ghConnectBtn.disabled = false;
        ghConnectBtn.textContent = 'Connect GitHub';
      }
    };

    const ghCopyBtn = container.querySelector('#github-copy-gist-btn');
    ghCopyBtn.onclick = () => {
      navigator.clipboard.writeText(settings.githubGistId).then(() => {
        ghCopyBtn.textContent = 'Copied!';
        setTimeout(() => ghCopyBtn.textContent = 'Copy Gist ID', 2000);
      }).catch(() => Toast.show('Could not copy — select the ID and copy it manually', 'warning'));
    };

    // Save Client ID
    container.querySelector('#save-client-id-btn').onclick = async () => {
      const input = container.querySelector('#google-client-id-input');
      const val = input.value.trim();
      await store.saveGoogleClientId(val);
      if (val) {
        GoogleService.init(val, (token, user) => {
          if (user?.email) store.saveUserEmail(user.email);
          this.render(container);
        });
        Toast.show('Google Client ID saved', 'success');
      } else {
        Toast.show('Client ID cleared', 'info');
      }
      this.render(container);
    };

    // Sign in with Google
    const signinBtn = container.querySelector('#google-signin-btn');
    if (signinBtn) {
      signinBtn.onclick = async () => {
        const clientId = store.state.settings.googleClientId;
        if (!clientId) {
          Toast.show('Please enter your Google OAuth Client ID first', 'warning');
          container.querySelector('#google-client-id-input').focus();
          return;
        }

        try {
          await GoogleService.init(clientId);
          const { user } = await GoogleService.signIn();
          if (user?.email) {
            await store.saveUserEmail(user.email);
          }
          Toast.show('Connected to Google Account successfully', 'success');
          // Trigger immediate sync
          syncEngine.sync(true).catch(console.error);
          this.render(container);
        } catch (err) {
          Toast.show(`Sign in failed: ${err.message}`, 'error');
        }
      };
    }

    // Sign Out
    const signoutBtn = container.querySelector('#google-signout-btn');
    if (signoutBtn) {
      signoutBtn.onclick = () => {
        GoogleService.signOut();
        store.setSyncState('idle', 'Signed out');
        Toast.show('Signed out from Google', 'info');
        this.render(container);
      };
    }

    // Reconnect
    const reconnectBtn = container.querySelector('#google-reconnect-btn');
    if (reconnectBtn) {
      reconnectBtn.onclick = async () => {
        try {
          await GoogleService.getValidToken(true); // force prompt
          Toast.show('Google session renewed', 'success');
          syncEngine.sync(true).catch(console.error);
          this.render(container);
        } catch (err) {
          Toast.show(`Reconnect failed: ${err.message}`, 'error');
        }
      };
    }

    // Sync Now
    const syncNowBtn = container.querySelector('#sync-now-btn');
    if (syncNowBtn) {
      syncNowBtn.onclick = async () => {
        try {
          syncNowBtn.disabled = true;
          syncNowBtn.textContent = 'Syncing...';
          const res = await syncEngine.sync(true);
          Toast.show(res.conflicts > 0 ? `Sync complete with ${res.conflicts} conflict preserved` : 'Sync complete', 'success');
        } catch (err) {
          Toast.show(`Sync failed: ${err.message}`, 'error');
        } finally {
          this.render(container);
        }
      };
    }

    // Test Connection
    const testSyncBtn = container.querySelector('#test-sync-btn');
    if (testSyncBtn) {
      testSyncBtn.onclick = async () => {
        try {
          testSyncBtn.disabled = true;
          testSyncBtn.textContent = 'Testing...';
          if (settings.supabaseUrl && settings.supabaseKey) {
            await SupabaseService.verify(settings.supabaseUrl, settings.supabaseKey);
            Toast.show('Connection OK! Supabase table is reachable.', 'success');
          } else if (settings.githubToken) {
            const login = await GitHubService.verify();
            Toast.show(`Connection OK! GitHub user ${login}`, 'success');
          } else {
            const token = await GoogleService.getValidToken();
            const folderId = await GoogleService.findOrCreateFolder('MyDesk');
            Toast.show(`Connection OK! Found/Created MyDesk folder on Drive (ID: ${folderId.substring(0, 8)}...)`, 'success');
          }
        } catch (err) {
          Toast.show(`Connection Test Failed: ${err.message}`, 'error');
        } finally {
          testSyncBtn.disabled = false;
          testSyncBtn.textContent = 'Test Connection';
        }
      };
    }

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

    // Load Drive Backups
    const loadBackupsBtn = container.querySelector('#load-backups-btn');
    if (loadBackupsBtn) {
      loadBackupsBtn.onclick = async () => {
        const target = container.querySelector('#drive-backups-list-target');
        target.innerHTML = '<p class="text-sm text-muted">Fetching backups from Google Drive...</p>';

        try {
          const backups = await syncEngine.getDriveBackups();
          if (backups.length === 0) {
            target.innerHTML = '<p class="text-sm text-muted">No backups found in Google Drive Backups folder yet. They are created automatically on sync.</p>';
            return;
          }

          target.innerHTML = `
            <ul class="drive-backup-list mt-2">
              ${backups.map(b => {
                const dateStr = new Date(b.createdTime).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
                const sizeKb = b.size ? Math.round(b.size / 1024) + ' KB' : '';

                return `
                  <li class="drive-backup-row">
                    <div>
                      <strong>${this.escape(b.name)}</strong>
                      <div class="text-xs text-muted">${dateStr} ${sizeKb ? `• ${sizeKb}` : ''}</div>
                    </div>
                    <button type="button" class="btn btn-sm btn-secondary restore-drive-version-btn" data-id="${b.id}" data-name="${this.escape(b.name)}">
                      Restore This Version
                    </button>
                  </li>
                `;
              }).join('')}
            </ul>
          `;

          target.querySelectorAll('.restore-drive-version-btn').forEach(btn => {
            btn.onclick = () => {
              const fileId = btn.dataset.id;
              const fileName = btn.dataset.name;
              Modal.confirm({
                title: 'Restore Google Drive Snapshot?',
                message: `Are you sure you want to restore the snapshot "${fileName}"? This will overwrite local data with that version.`,
                confirmText: 'Restore Version',
                confirmDanger: true,
                onConfirm: async () => {
                  try {
                    await syncEngine.restoreDriveBackup(fileId);
                    Toast.show('Restored snapshot from Google Drive', 'success');
                    this.render(container);
                  } catch (err) {
                    Toast.show(`Restore failed: ${err.message}`, 'error');
                  }
                }
              });
            };
          });
        } catch (err) {
          target.innerHTML = `<p class="text-sm text-danger">Error loading backups: ${this.escape(err.message)}</p>`;
        }
      };
    }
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
