/**
 * MyDesk - Google Drive Synchronisation Engine
 * Performs 3-way record-level merges, detects concurrent edit conflicts,
 * manages Drive backups, and handles offline queue & auto-sync.
 */

import { store } from './store.js';
import { GoogleService } from './google.js';
import { GitHubService } from './github.js';
import { SupabaseService } from './supabase.js';
import { DB } from './db.js';

class SyncEngine {
  constructor() {
    this.isSyncing = false;
    this.syncTimeout = null;
    this.folders = {
      myDeskFolderId: null,
      backupsFolderId: null,
      dataFileId: null
    };

    // Auto-sync intervals & event listeners
    this.initListeners();
  }

  initListeners() {
    // Online / Offline status
    window.addEventListener('online', () => {
      this.updateStatus('idle', 'Back online. Checking sync...');
      this.triggerDebouncedSync(1000);
    });

    window.addEventListener('offline', () => {
      this.updateStatus('offline', 'Working offline. Changes will sync when reconnected.');
    });

    // Window focus / tab visibility change
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        // Sync remote changes when user returns to tab
        this.triggerDebouncedSync(1500);
      }
    });

    // Periodic sync every 5 minutes if online and active
    setInterval(() => {
      if (navigator.onLine && !this.isSyncing && this.isConfigured()) {
        this.sync();
      }
    }, 5 * 60 * 1000);

    // Register debounced hook in store for local edits
    store.registerSyncHook(() => {
      if (navigator.onLine && this.isConfigured()) {
        this.triggerDebouncedSync(4000); // 4-second debounce after edit
      }
    });
  }

  isConfigured() {
    return SupabaseService.isConfigured() || GitHubService.isConfigured() || !!store.state.settings.googleClientId;
  }

  triggerDebouncedSync(delayMs = 3000) {
    if (this.syncTimeout) clearTimeout(this.syncTimeout);
    this.syncTimeout = setTimeout(() => {
      this.sync().catch(err => {
        console.warn('Debounced sync error:', err);
      });
    }, delayMs);
  }

  updateStatus(status, message) {
    store.setSyncState(status, message);
  }

  /**
   * Main Synchronisation Routine
   */
  async sync(isManual = false) {
    if (this.isSyncing) return;
    if (!navigator.onLine) {
      this.updateStatus('offline', 'Offline. Changes saved locally.');
      return;
    }

    // One provider at a time: Supabase > GitHub > Google.
    const useSupabase = SupabaseService.isConfigured();
    const useGitHub = !useSupabase && GitHubService.isConfigured();
    const useGoogle = !useSupabase && !useGitHub && !!store.state.settings.googleClientId;
    if (!useSupabase && !useGitHub && !useGoogle) {
      this.updateStatus('idle', 'Sync not configured');
      return;
    }

    try {
      this.isSyncing = true;
      this.updateStatus('syncing', useSupabase ? 'Connecting to Supabase...' : (useGitHub ? 'Connecting to GitHub...' : 'Connecting to Google Drive...'));

      const localPackage = store.exportDataPackage();
      let remotePackage = null;
      let writeRemote;
      let isFirstSync = false;

      if (useSupabase) {
        remotePackage = await SupabaseService.read();
        if (!remotePackage) {
          await SupabaseService.write(localPackage);
          isFirstSync = true;
        }
        writeRemote = (pkg) => SupabaseService.write(pkg);
      } else if (useGitHub) {
        if (!store.state.settings.githubGistId) {
          const gistId = await GitHubService.createGist(localPackage);
          await store.saveGitHubGistId(gistId);
          isFirstSync = true;
        } else {
          remotePackage = await GitHubService.readGist();
        }
        writeRemote = (pkg) => GitHubService.writeGist(pkg);
      } else {
        await GoogleService.getValidToken();

        if (!this.folders.myDeskFolderId) {
          this.folders.myDeskFolderId = await GoogleService.findOrCreateFolder('MyDesk');
        }
        if (!this.folders.backupsFolderId) {
          this.folders.backupsFolderId = await GoogleService.findOrCreateFolder('Backups', this.folders.myDeskFolderId);
        }

        const remoteFile = await GoogleService.findFile('MyDesk_Data.json', this.folders.myDeskFolderId);
        if (!remoteFile) {
          this.updateStatus('syncing', 'Uploading initial data to Google Drive...');
          const createdFile = await GoogleService.createFile('MyDesk_Data.json', this.folders.myDeskFolderId, localPackage);
          this.folders.dataFileId = createdFile.id;
          await this.createRemoteBackup(localPackage);
          isFirstSync = true;
        } else {
          this.folders.dataFileId = remoteFile.id;
          this.updateStatus('syncing', 'Checking for remote updates...');
          remotePackage = await GoogleService.readFileContent(remoteFile.id);
        }
        writeRemote = (pkg) => GoogleService.updateFileContent(this.folders.dataFileId, pkg);
      }

      if (isFirstSync) {
        await store.setLastSyncTime(new Date().toISOString());
        this.updateStatus('synced', 'Synced just now');
        return { success: true, message: 'First sync completed successfully' };
      }

      // Safe record-level 3-way merge, then push the result back.
      const mergeResult = this.mergePackages(localPackage, remotePackage, store.state.settings.lastSyncTime);
      await store.importDataPackage(mergeResult.mergedPackage);

      if (mergeResult.hasChanges || mergeResult.conflictCount > 0) {
        this.updateStatus('syncing', 'Uploading merged data...');
        await writeRemote(mergeResult.mergedPackage);
        if (useGoogle) await this.createRemoteBackup(mergeResult.mergedPackage);
      }

      await store.setLastSyncTime(new Date().toISOString());

      let statusMsg = 'Synced just now';
      if (mergeResult.conflictCount > 0) {
        statusMsg = `Synced with ${mergeResult.conflictCount} conflict copy saved safely`;
      }
      this.updateStatus('synced', statusMsg);

      store.notify('remote_synced', {
        conflicts: mergeResult.conflictCount,
        hasChanges: mergeResult.hasChanges
      });

      return {
        success: true,
        conflicts: mergeResult.conflictCount,
        hasChanges: mergeResult.hasChanges
      };
    } catch (err) {
      console.error('Sync failed:', err);
      const isAuthError = err.message?.includes('token') || err.message?.includes('401') || err.message?.includes('Session expired') || err.message?.includes('Bad credentials');
      const errorMsg = isAuthError
        ? (useSupabase ? 'Supabase key rejected. Check the URL and anon key.' : (useGitHub ? 'GitHub token rejected. Check the token and its gist scope.' : 'Google session expired. Please Reconnect.'))
        : (err.message || 'Sync error');
      this.updateStatus('error', errorMsg);
      throw err;
    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Safe Record-Level Smart 3-Way Merge
   * Avoids naive last-write-wins.
   * If both devices edited the same item concurrently, preserves BOTH versions.
   */
  mergePackages(localPkg, remotePkg, lastSyncTime) {
    const lastSyncEpoch = lastSyncTime ? new Date(lastSyncTime).getTime() : 0;
    let conflictCount = 0;
    let hasChanges = false;

    // Collections to merge
    const collections = ['tasks', 'files', 'links', 'projects', 'notes'];
    const mergedPackage = {
      schemaVersion: 1,
      appName: 'MyDesk',
      exportedAt: new Date().toISOString(),
      deviceId: localPkg.deviceId || 'merged_device',
      categories: this.mergeCategories(localPkg.categories || [], remotePkg.categories || [], lastSyncEpoch),
      tasks: [],
      files: [],
      links: [],
      projects: [],
      notes: []
    };

    for (const collName of collections) {
      const localList = localPkg[collName] || [];
      const remoteList = remotePkg[collName] || [];

      const localMap = new Map(localList.map(item => [item.id, item]));
      const remoteMap = new Map(remoteList.map(item => [item.id, item]));
      const allIds = new Set([...localMap.keys(), ...remoteMap.keys()]);

      const mergedList = [];

      for (const id of allIds) {
        const localItem = localMap.get(id);
        const remoteItem = remoteMap.get(id);

        if (localItem && !remoteItem) {
          // Exists locally only.
          const localUpdated = new Date(localItem.updatedAt || localItem.createdAt).getTime();
          if (lastSyncEpoch === 0 || localUpdated > lastSyncEpoch) {
            // Created or edited locally while offline/since last sync
            mergedList.push(localItem);
            hasChanges = true;
          } else {
            // Existed before last sync but absent in remote -> remote deleted it!
            // Respect remote deletion
            hasChanges = true;
          }
        } else if (!localItem && remoteItem) {
          // Exists remotely only.
          const remoteUpdated = new Date(remoteItem.updatedAt || remoteItem.createdAt).getTime();
          if (lastSyncEpoch === 0 || remoteUpdated > lastSyncEpoch) {
            // Created remotely on other device
            mergedList.push(remoteItem);
            hasChanges = true;
          } else {
            // Was deleted locally on this device before sync
            hasChanges = true;
          }
        } else {
          // Exists on both local and remote
          const localUpdated = new Date(localItem.updatedAt || localItem.createdAt).getTime();
          const remoteUpdated = new Date(remoteItem.updatedAt || remoteItem.createdAt).getTime();

          const localChangedSinceSync = localUpdated > lastSyncEpoch + 1000;
          const remoteChangedSinceSync = remoteUpdated > lastSyncEpoch + 1000;

          if (localChangedSinceSync && remoteChangedSinceSync && localUpdated !== remoteUpdated) {
            // CONFLICT DETECTED: Both sides modified this item since last sync!
            // Check if properties actually differ
            const localJson = JSON.stringify(localItem);
            const remoteJson = JSON.stringify(remoteItem);

            if (localJson !== remoteJson) {
              // Preserve BOTH versions!
              conflictCount++;
              hasChanges = true;

              // 1. Keep the remote version with original ID
              mergedList.push(remoteItem);

              // 2. Save the local version as an explicit conflict copy
              const conflictCopy = {
                ...localItem,
                id: `${localItem.id}_conflict_${Date.now()}`,
                title: localItem.title ? `[Conflict Copy] ${localItem.title}` : localItem.name ? `[Conflict Copy] ${localItem.name}` : `[Conflict Copy]`,
                updatedAt: new Date().toISOString()
              };
              mergedList.push(conflictCopy);
            } else {
              mergedList.push(localItem);
            }
          } else if (remoteUpdated > localUpdated) {
            // Remote is newer
            mergedList.push(remoteItem);
            hasChanges = true;
          } else if (localUpdated > remoteUpdated) {
            // Local is newer
            mergedList.push(localItem);
            hasChanges = true;
          } else {
            // Identical timestamps
            mergedList.push(localItem);
          }
        }
      }

      mergedPackage[collName] = mergedList;
    }

    return { mergedPackage, conflictCount, hasChanges };
  }

  /**
   * Category Merging (preserves category IDs and order)
   */
  mergeCategories(localCats, remoteCats, lastSyncEpoch) {
    const localMap = new Map(localCats.map(c => [c.id, c]));
    const remoteMap = new Map(remoteCats.map(c => [c.id, c]));
    const allIds = new Set([...localMap.keys(), ...remoteMap.keys()]);
    const merged = [];

    for (const id of allIds) {
      const localCat = localMap.get(id);
      const remoteCat = remoteMap.get(id);

      if (localCat && !remoteCat) {
        merged.push(localCat);
      } else if (!localCat && remoteCat) {
        merged.push(remoteCat);
      } else {
        const localUpdated = new Date(localCat.updatedAt || 0).getTime();
        const remoteUpdated = new Date(remoteCat.updatedAt || 0).getTime();
        merged.push(remoteUpdated > localUpdated ? remoteCat : localCat);
      }
    }

    return merged.sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  /**
   * Saves a versioned backup snapshot into Drive's Backups folder (keeping last 10).
   */
  async createRemoteBackup(dataObj) {
    try {
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const timestamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
      const backupName = `MyDesk_Backup_${timestamp}.json`;

      await GoogleService.createFile(backupName, this.folders.backupsFolderId, dataObj);
      // Prune older backups
      await GoogleService.pruneBackups(this.folders.backupsFolderId, 10);
    } catch (err) {
      console.warn('Backup creation notice:', err);
    }
  }

  /**
   * Fetches list of available Drive backups for restore in Settings.
   */
  async getDriveBackups() {
    if (!this.folders.backupsFolderId) {
      this.folders.backupsFolderId = await GoogleService.findOrCreateFolder('Backups', this.folders.myDeskFolderId);
    }
    return await GoogleService.listBackups(this.folders.backupsFolderId);
  }

  /**
   * Restores a specific backup from Google Drive.
   */
  async restoreDriveBackup(fileId) {
    const backupData = await GoogleService.readFileContent(fileId);
    await store.importDataPackage(backupData);
    await this.sync();
    return true;
  }
}

export const syncEngine = new SyncEngine();
