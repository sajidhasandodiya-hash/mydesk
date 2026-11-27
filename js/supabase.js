/**
 * MyDesk - Supabase REST sync transport.
 * One row per sync code in a public.mydesk table; the code acts as the key.
 */

import { store } from './store.js';

function apiFetch(base, path, key, options = {}) {
  return fetch(`${base.replace(/\/+$/, '')}/rest/v1/${path}`, {
    ...options,
    headers: {
      'apikey': key,
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  }).then(async (res) => {
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Supabase ${res.status}: ${body.slice(0, 180)}`);
    }
    return res.status === 204 ? null : res.json();
  });
}

export const SupabaseService = {
  isConfigured() {
    const s = store.state.settings;
    return !!(s.supabaseUrl && s.supabaseKey && s.supabaseRoom);
  },

  async verify(url, key) {
    await apiFetch(url, 'mydesk?select=id&limit=1', key);
    return true;
  },

  async createRoom(pkg) {
    const room = 'sync_' + crypto.randomUUID().replace(/-/g, '');
    await store.saveSupabaseConfig(store.state.settings.supabaseUrl, store.state.settings.supabaseKey, room);
    await this.write(pkg);
    return room;
  },

  async read() {
    const s = store.state.settings;
    const rows = await apiFetch(s.supabaseUrl, `mydesk?id=eq.${encodeURIComponent(s.supabaseRoom)}&select=data`, s.supabaseKey);
    return rows?.[0]?.data || null;
  },

  async write(pkg) {
    const s = store.state.settings;
    await apiFetch(s.supabaseUrl, 'mydesk', s.supabaseKey, {
      method: 'POST',
      headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ id: s.supabaseRoom, data: pkg })
    });
  }
};
