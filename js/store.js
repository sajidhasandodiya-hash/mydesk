/**
 * MyDesk - Central Reactive Data Store
 * In-memory state with IndexedDB persistence, soft-deletes, category integrity, and subscriptions.
 */

import { DB } from './db.js';

// Default Categories with permanent IDs
export const DEFAULT_CATEGORIES = [
  { id: 'cat_college', name: 'College', order: 1, isDefault: true, color: '#3b82f6' },
  { id: 'cat_hospital', name: 'Hospital', order: 2, isDefault: true, color: '#ef4444' },
  { id: 'cat_personal', name: 'Personal', order: 3, isDefault: true, color: '#10b981' },
  { id: 'cat_software', name: 'Software Development', order: 4, isDefault: true, color: '#8b5cf6' },
  { id: 'cat_other', name: 'Other', order: 5, isDefault: true, color: '#64748b' }
];

class AppStore {
  constructor() {
    this.state = {
      categories: [],
      tasks: [],
      files: [],
      links: [],
      projects: [],
      notes: [],
      settings: {
        googleClientId: '',
        githubToken: '',
        githubGistId: '',
        supabaseUrl: '',
        supabaseKey: '',
        supabaseRoom: '',
        userEmail: '',
        lastSyncTime: null,
        autoSync: true,
        deviceId: this.getOrCreateDeviceId()
      },
      syncState: {
        status: 'idle', // 'idle' | 'syncing' | 'synced' | 'offline' | 'error'
        message: 'Ready',
        lastAttempt: null
      }
    };

    this.subscribers = new Set();
    this.syncHook = null; // Bound by sync engine for auto-sync debouncing
  }

  getOrCreateDeviceId() {
    let id = localStorage.getItem('mydesk_device_id');
    if (!id) {
      id = 'dev_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now();
      localStorage.setItem('mydesk_device_id', id);
    }
    return id;
  }

  generateId(prefix = 'item') {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  }

  subscribe(listener) {
    this.subscribers.add(listener);
    return () => this.subscribers.delete(listener);
  }

  notify(event, data) {
    for (const listener of this.subscribers) {
      try {
        listener(event, data, this.state);
      } catch (err) {
        console.error('Subscriber error:', err);
      }
    }

    // Trigger debounced auto-sync if hook is registered
    if (this.syncHook && event !== 'sync_status' && event !== 'remote_synced') {
      this.syncHook();
    }
  }

  registerSyncHook(fn) {
    this.syncHook = fn;
  }

  /**
   * Initializes store from IndexedDB and runs 30-day trash purge.
   */
  async init() {
    await DB.getDB();

    // Load Settings
    const clientId = await DB.getSetting('googleClientId', '');
    const githubToken = await DB.getSetting('githubToken', '');
    const githubGistId = await DB.getSetting('githubGistId', '');
    const supabaseUrl = await DB.getSetting('supabaseUrl', '');
    const supabaseKey = await DB.getSetting('supabaseKey', '');
    const supabaseRoom = await DB.getSetting('supabaseRoom', '');
    const userEmail = await DB.getSetting('userEmail', '');
    const lastSyncTime = await DB.getSetting('lastSyncTime', null);

    this.state.settings.googleClientId = clientId || '';
    this.state.settings.githubToken = githubToken || '';
    this.state.settings.githubGistId = githubGistId || '';
    this.state.settings.supabaseUrl = supabaseUrl || '';
    this.state.settings.supabaseKey = supabaseKey || '';
    this.state.settings.supabaseRoom = supabaseRoom || '';
    this.state.settings.userEmail = userEmail || '';
    this.state.settings.lastSyncTime = lastSyncTime || null;

    // Load Records
    const allRecords = await DB.getAllRecords();

    const categories = [];
    const tasks = [];
    const files = [];
    const links = [];
    const projects = [];
    const notes = [];

    const now = Date.now();
    const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
    const expiredTrashIds = [];

    for (const item of allRecords) {
      // 30-day soft delete purge check
      if (item.deletedAt) {
        const deletedTime = new Date(item.deletedAt).getTime();
        if (now - deletedTime > THIRTY_DAYS_MS) {
          expiredTrashIds.push(item.id);
          continue; // skip loading expired item
        }
      }

      switch (item.type) {
        case 'category':
          categories.push(item);
          break;
        case 'task':
          tasks.push(item);
          break;
        case 'file':
          files.push(item);
          break;
        case 'link':
          links.push(item);
          break;
        case 'project':
          projects.push(item);
          break;
        case 'note':
          notes.push(item);
          break;
      }
    }

    // Delete expired trash in background
    if (expiredTrashIds.length > 0) {
      DB.bulkDeleteRecords(expiredTrashIds).catch(console.error);
    }

    // Default categories if empty
    if (categories.length === 0) {
      const nowIso = new Date().toISOString();
      const defaultCatsWithTime = DEFAULT_CATEGORIES.map(c => ({
        ...c,
        type: 'category',
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null
      }));
      await DB.bulkSaveRecords(defaultCatsWithTime);
      this.state.categories = defaultCatsWithTime;
    } else {
      categories.sort((a, b) => (a.order || 0) - (b.order || 0));
      this.state.categories = categories;
    }

    this.state.tasks = tasks;
    this.state.files = files;
    this.state.links = links;
    this.state.projects = projects;
    this.state.notes = notes;

    this.notify('initialized', null);
  }

  // --- Category Methods ---

  getCategories() {
    return this.state.categories.filter(c => !c.deletedAt).sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  getCategory(id) {
    return this.state.categories.find(c => c.id === id) || { id: 'cat_other', name: 'Other', color: '#64748b' };
  }

  getCategoryName(id) {
    const cat = this.state.categories.find(c => c.id === id);
    return cat ? cat.name : 'Other';
  }

  async addCategory(name, color = '#64748b') {
    const nowIso = new Date().toISOString();
    const newCat = {
      id: this.generateId('cat'),
      type: 'category',
      name: name.trim(),
      color: color || '#64748b',
      order: this.state.categories.length + 1,
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null
    };

    this.state.categories.push(newCat);
    await DB.saveRecord(newCat);
    this.notify('category_added', newCat);
    return newCat;
  }

  async updateCategory(id, updates) {
    const cat = this.state.categories.find(c => c.id === id);
    if (!cat) return null;

    Object.assign(cat, updates, {
      updatedAt: new Date().toISOString()
    });

    await DB.saveRecord(cat);
    this.notify('category_updated', cat);
    return cat;
  }

  async reorderCategories(orderedIds) {
    const nowIso = new Date().toISOString();
    const updated = [];

    orderedIds.forEach((id, index) => {
      const cat = this.state.categories.find(c => c.id === id);
      if (cat) {
        cat.order = index + 1;
        cat.updatedAt = nowIso;
        updated.push(cat);
      }
    });

    await DB.bulkSaveRecords(updated);
    this.state.categories.sort((a, b) => (a.order || 0) - (b.order || 0));
    this.notify('categories_reordered', this.state.categories);
  }

  async deleteCategory(id, fallbackCategoryId = 'cat_other') {
    const catIndex = this.state.categories.findIndex(c => c.id === id);
    if (catIndex === -1) return;

    const cat = this.state.categories[catIndex];
    const nowIso = new Date().toISOString();

    // Soft delete the category
    cat.deletedAt = nowIso;
    cat.updatedAt = nowIso;
    await DB.saveRecord(cat);

    // Reassign all active items linked to this category to fallbackCategoryId
    const itemsToReassign = [];
    const collections = [this.state.tasks, this.state.files, this.state.links, this.state.projects, this.state.notes];

    for (const coll of collections) {
      for (const item of coll) {
        if (item.categoryId === id) {
          item.categoryId = fallbackCategoryId;
          item.updatedAt = nowIso;
          itemsToReassign.push(item);
        }
      }
    }

    if (itemsToReassign.length > 0) {
      await DB.bulkSaveRecords(itemsToReassign);
    }

    this.notify('category_deleted', { id, fallbackCategoryId });
  }

  // --- CRUD for Tasks, Files, Links, Projects, Notes ---

  async saveItem(type, itemData) {
    const nowIso = new Date().toISOString();
    let item;
    const collection = this._getCollection(type);

    if (itemData.id) {
      // Update existing item
      const index = collection.findIndex(i => i.id === itemData.id);
      if (index !== -1) {
        item = {
          ...collection[index],
          ...itemData,
          type,
          updatedAt: nowIso
        };
        collection[index] = item;
      } else {
        item = {
          ...itemData,
          type,
          createdAt: itemData.createdAt || nowIso,
          updatedAt: nowIso,
          deletedAt: null
        };
        collection.push(item);
      }
    } else {
      // Create new item
      item = {
        ...itemData,
        id: this.generateId(type),
        type,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null
      };
      collection.unshift(item);
    }

    await DB.saveRecord(item);
    this.notify(`${type}_saved`, item);
    return item;
  }

  async softDeleteItem(type, id) {
    const collection = this._getCollection(type);
    const item = collection.find(i => i.id === id);
    if (!item) return;

    const nowIso = new Date().toISOString();
    item.deletedAt = nowIso;
    item.updatedAt = nowIso;

    await DB.saveRecord(item);
    this.notify(`${type}_deleted`, item);
  }

  async restoreItem(id) {
    const record = await DB.getRecord(id);
    if (!record) return;

    const nowIso = new Date().toISOString();
    record.deletedAt = null;
    record.updatedAt = nowIso;

    // Update in-memory
    const collection = this._getCollection(record.type);
    const existingIndex = collection.findIndex(i => i.id === id);
    if (existingIndex !== -1) {
      collection[existingIndex] = record;
    } else {
      collection.unshift(record);
    }

    await DB.saveRecord(record);
    this.notify(`${record.type}_restored`, record);
  }

  async permanentlyDeleteItem(id) {
    const record = await DB.getRecord(id);
    if (record) {
      const collection = this._getCollection(record.type);
      const index = collection.findIndex(i => i.id === id);
      if (index !== -1) collection.splice(index, 1);
    }

    await DB.deleteRecord(id);
    this.notify('record_purged', { id });
  }

  async emptyTrash() {
    const allRecords = await DB.getAllRecords();
    const trashRecords = allRecords.filter(r => !!r.deletedAt);
    const ids = trashRecords.map(r => r.id);

    // Remove from in-memory arrays
    for (const r of trashRecords) {
      const coll = this._getCollection(r.type);
      const idx = coll.findIndex(i => i.id === r.id);
      if (idx !== -1) coll.splice(idx, 1);
    }

    await DB.bulkDeleteRecords(ids);
    this.notify('trash_emptied', ids);
  }

  getTrashItems() {
    const collections = [
      ...this.state.tasks,
      ...this.state.files,
      ...this.state.links,
      ...this.state.projects,
      ...this.state.notes,
      ...this.state.categories
    ];
    return collections.filter(i => !!i.deletedAt).sort((a, b) => new Date(b.deletedAt) - new Date(a.deletedAt));
  }

  // --- Collection Queries (Active items only) ---

  getTasks(filter = 'all', categoryId = null) {
    let list = this.state.tasks.filter(t => !t.deletedAt);

    if (categoryId && categoryId !== 'all') {
      list = list.filter(t => t.categoryId === categoryId);
    }

    const todayStr = new Date().toISOString().split('T')[0];

    switch (filter) {
      case 'pending':
        list = list.filter(t => !t.completed);
        break;
      case 'completed':
        list = list.filter(t => t.completed);
        break;
      case 'overdue':
        list = list.filter(t => !t.completed && t.dueDate && t.dueDate < todayStr);
        break;
      case 'today':
        list = list.filter(t => !t.completed && t.dueDate && t.dueDate === todayStr);
        break;
      case 'priority_high':
        list = list.filter(t => t.priority === 'High');
        break;
      case 'priority_medium':
        list = list.filter(t => t.priority === 'Medium');
        break;
      case 'priority_low':
        list = list.filter(t => t.priority === 'Low');
        break;
    }

    return list.sort((a, b) => {
      // Completed items go to bottom
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      // High priority first
      const pMap = { High: 3, Medium: 2, Low: 1 };
      const pDiff = (pMap[b.priority] || 0) - (pMap[a.priority] || 0);
      if (pDiff !== 0) return pDiff;
      // Due date earliest first
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
  }

  getFiles(searchQuery = '', categoryId = null) {
    let list = this.state.files.filter(f => !f.deletedAt);

    if (categoryId && categoryId !== 'all') {
      list = list.filter(f => f.categoryId === categoryId);
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(f => 
        (f.name && f.name.toLowerCase().includes(q)) ||
        (f.description && f.description.toLowerCase().includes(q)) ||
        (f.tags && f.tags.some(t => t.toLowerCase().includes(q)))
      );
    }

    return list.sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
  }

  getLinks(categoryId = null) {
    let list = this.state.links.filter(l => !l.deletedAt);
    if (categoryId && categoryId !== 'all') {
      list = list.filter(l => l.categoryId === categoryId);
    }
    return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  getProjects(statusFilter = 'all') {
    let list = this.state.projects.filter(p => !p.deletedAt);
    if (statusFilter && statusFilter !== 'all') {
      list = list.filter(p => p.status === statusFilter);
    }
    return list.sort((a, b) => {
      // Active projects first
      const statusOrder = { 'In Progress': 1, 'Planning': 2, 'On Hold': 3, 'Completed': 4 };
      const sDiff = (statusOrder[a.status] || 9) - (statusOrder[b.status] || 9);
      if (sDiff !== 0) return sDiff;
      return new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt);
    });
  }

  getNotes(searchQuery = '', categoryId = null) {
    let list = this.state.notes.filter(n => !n.deletedAt);
    if (categoryId && categoryId !== 'all') {
      list = list.filter(n => n.categoryId === categoryId);
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(n => 
        (n.title && n.title.toLowerCase().includes(q)) ||
        (n.content && n.content.toLowerCase().includes(q))
      );
    }
    return list.sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
  }

  // --- Global Search ---

  globalSearch(query) {
    if (!query || !query.trim()) return [];
    const q = query.trim().toLowerCase();
    const results = [];

    // Search tasks
    for (const t of this.state.tasks.filter(t => !t.deletedAt)) {
      if ((t.title && t.title.toLowerCase().includes(q)) ||
          (t.description && t.description.toLowerCase().includes(q))) {
        results.push({
          type: 'task',
          id: t.id,
          title: t.title,
          subtitle: `${t.priority || 'Normal'} Priority • ${t.completed ? 'Completed' : 'Pending'}`,
          category: this.getCategoryName(t.categoryId),
          item: t
        });
      }
    }

    // Search notes
    for (const n of this.state.notes.filter(n => !n.deletedAt)) {
      if ((n.title && n.title.toLowerCase().includes(q)) ||
          (n.content && n.content.toLowerCase().includes(q))) {
        results.push({
          type: 'note',
          id: n.id,
          title: n.title,
          subtitle: n.content ? n.content.substring(0, 70) + '...' : '',
          category: this.getCategoryName(n.categoryId),
          item: n
        });
      }
    }

    // Search files
    for (const f of this.state.files.filter(f => !f.deletedAt)) {
      if ((f.name && f.name.toLowerCase().includes(q)) ||
          (f.description && f.description.toLowerCase().includes(q)) ||
          (f.tags && f.tags.some(tag => tag.toLowerCase().includes(q)))) {
        results.push({
          type: 'file',
          id: f.id,
          title: f.name,
          subtitle: f.description || 'Google Drive File',
          category: this.getCategoryName(f.categoryId),
          item: f
        });
      }
    }

    // Search links
    for (const l of this.state.links.filter(l => !l.deletedAt)) {
      if ((l.title && l.title.toLowerCase().includes(q)) ||
          (l.url && l.url.toLowerCase().includes(q)) ||
          (l.description && l.description.toLowerCase().includes(q))) {
        results.push({
          type: 'link',
          id: l.id,
          title: l.title,
          subtitle: l.url,
          category: this.getCategoryName(l.categoryId),
          item: l
        });
      }
    }

    // Search projects
    for (const p of this.state.projects.filter(p => !p.deletedAt)) {
      if ((p.name && p.name.toLowerCase().includes(q)) ||
          (p.description && p.description.toLowerCase().includes(q)) ||
          (p.nextAction && p.nextAction.toLowerCase().includes(q))) {
        results.push({
          type: 'project',
          id: p.id,
          title: p.name,
          subtitle: `Status: ${p.status} • Next: ${p.nextAction || 'None'}`,
          category: this.getCategoryName(p.categoryId),
          item: p
        });
      }
    }

    return results;
  }

  // --- Settings & Metadata ---

  async saveGoogleClientId(clientId) {
    this.state.settings.googleClientId = clientId.trim();
    await DB.setSetting('googleClientId', this.state.settings.googleClientId);
    this.notify('settings_updated', this.state.settings);
  }

  async saveSupabaseConfig(url, key, room) {
    const s = this.state.settings;
    s.supabaseUrl = (url || s.supabaseUrl).trim();
    s.supabaseKey = (key || s.supabaseKey).trim();
    s.supabaseRoom = (room || s.supabaseRoom).trim();
    await Promise.all([
      DB.setSetting('supabaseUrl', s.supabaseUrl),
      DB.setSetting('supabaseKey', s.supabaseKey),
      DB.setSetting('supabaseRoom', s.supabaseRoom)
    ]);
    this.notify('settings_updated', s);
  }

  async saveGitHubToken(token) {
    this.state.settings.githubToken = token.trim();
    await DB.setSetting('githubToken', this.state.settings.githubToken);
    this.notify('settings_updated', this.state.settings);
  }

  async saveGitHubGistId(gistId) {
    this.state.settings.githubGistId = gistId.trim();
    await DB.setSetting('githubGistId', this.state.settings.githubGistId);
    this.notify('settings_updated', this.state.settings);
  }

  async saveUserEmail(email) {
    this.state.settings.userEmail = email;
    await DB.setSetting('userEmail', email);
    this.notify('settings_updated', this.state.settings);
  }

  async setLastSyncTime(isoString) {
    this.state.settings.lastSyncTime = isoString;
    await DB.setSetting('lastSyncTime', isoString);
    this.notify('sync_time_updated', isoString);
  }

  setSyncState(status, message = '') {
    this.state.syncState.status = status;
    this.state.syncState.message = message;
    this.state.syncState.lastAttempt = new Date().toISOString();
    this.notify('sync_status', this.state.syncState);
  }

  // --- Export & Import Backup ---

  exportDataPackage() {
    return {
      schemaVersion: 1,
      appName: 'MyDesk',
      exportedAt: new Date().toISOString(),
      deviceId: this.state.settings.deviceId,
      categories: this.state.categories,
      tasks: this.state.tasks,
      files: this.state.files,
      links: this.state.links,
      projects: this.state.projects,
      notes: this.state.notes
    };
  }

  async importDataPackage(pkg) {
    if (!pkg || typeof pkg !== 'object') {
      throw new Error('Invalid backup file format');
    }

    const allNewRecords = [];

    if (Array.isArray(pkg.categories)) {
      this.state.categories = pkg.categories;
      allNewRecords.push(...pkg.categories);
    }
    if (Array.isArray(pkg.tasks)) {
      this.state.tasks = pkg.tasks;
      allNewRecords.push(...pkg.tasks);
    }
    if (Array.isArray(pkg.files)) {
      this.state.files = pkg.files;
      allNewRecords.push(...pkg.files);
    }
    if (Array.isArray(pkg.links)) {
      this.state.links = pkg.links;
      allNewRecords.push(...pkg.links);
    }
    if (Array.isArray(pkg.projects)) {
      this.state.projects = pkg.projects;
      allNewRecords.push(...pkg.projects);
    }
    if (Array.isArray(pkg.notes)) {
      this.state.notes = pkg.notes;
      allNewRecords.push(...pkg.notes);
    }

    if (allNewRecords.length > 0) {
      await DB.bulkSaveRecords(allNewRecords);
    }

    this.notify('imported', null);
  }

  _getCollection(type) {
    switch (type) {
      case 'task': return this.state.tasks;
      case 'file': return this.state.files;
      case 'link': return this.state.links;
      case 'project': return this.state.projects;
      case 'note': return this.state.notes;
      case 'category': return this.state.categories;
      default: throw new Error(`Unknown type: ${type}`);
    }
  }
}

export const store = new AppStore();
