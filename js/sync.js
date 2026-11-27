/**
 * MyDesk - Supabase Synchronisation Engine
 * Performs 3-way record-level merges, detects concurrent edit conflicts,
 * and handles offline queue & auto-sync.
 */

import { store } from './store.js';
import { SupabaseService } from './supabase.js';

class SyncEngine {
  constructor() {
    this.isSyncing = false;
    this.syncTimeout = null;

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
    return SupabaseService.isConfigured();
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

    if (!SupabaseService.isConfigured()) {
      this.updateStatus('idle', 'Sync not configured');
      return;
    }

    try {
      this.isSyncing = true;
      this.updateStatus('syncing', 'Connecting to Supabase...');

      const localPackage = store.exportDataPackage();
      let remotePackage = await SupabaseService.read();
      let isFirstSync = false;

      if (!remotePackage) {
        await SupabaseService.write(localPackage);
        isFirstSync = true;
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
        await SupabaseService.write(mergeResult.mergedPackage);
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
      const isAuthError = err.message?.includes('401') || err.message?.toLowerCase().includes('session expired');
      const errorMsg = isAuthError ? 'Supabase sign-in expired. Please sign in again.' : (err.message || 'Sync error');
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

}

export const syncEngine = new SyncEngine();
