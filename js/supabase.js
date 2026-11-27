/**
 * MyDesk - Supabase Auth + REST sync transport.
 * Each signed-in user gets one private row; RLS enforces ownership on the server.
 */

import { store } from './store.js';

function baseUrl(url) {
  return (url || store.state.settings.supabaseUrl).replace(/\/+$/, '');
}

function fail(res, body) {
  const err = new Error(`Supabase ${res.status}: ${body.slice(0, 180)}`);
  err.status = res.status;
  return err;
}

function userId(token) {
  const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  const payload = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '=')));
  return payload.sub;
}

async function request(path, options = {}, retry = true) {
  const s = store.state.settings;
  const res = await fetch(`${baseUrl(s.supabaseUrl)}/rest/v1/${path}`, {
    ...options,
    headers: {
      'apikey': s.supabaseKey,
      'Authorization': `Bearer ${s.supabaseToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  if (res.status === 401 && retry) {
    await SupabaseService.refresh();
    return request(path, options, false);
  }
  if (!res.ok) throw fail(res, await res.text());
  return res.status === 204 ? null : res.json();
}

export const SupabaseService = {
  isConfigured() {
    const s = store.state.settings;
    return !!(s.supabaseUrl && s.supabaseKey && s.supabaseToken);
  },

  async signIn(url, key, email, password) {
    const res = await fetch(`${baseUrl(url)}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { 'apikey': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    if (!res.ok) throw fail(res, await res.text());
    const data = await res.json();
    await store.saveSupabaseConfig(url, key, email, data.access_token, data.refresh_token);
    return data.user?.email || email;
  },

  async refresh() {
    const s = store.state.settings;
    if (!s.supabaseRefreshToken) {
      store.clearSupabaseSession();
      throw new Error('Supabase session expired. Please sign in again.');
    }
    const res = await fetch(`${baseUrl(s.supabaseUrl)}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { 'apikey': s.supabaseKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: s.supabaseRefreshToken })
    });
    if (!res.ok) {
      store.clearSupabaseSession();
      throw new Error('Supabase session expired. Please sign in again.');
    }
    const data = await res.json();
    await store.saveSupabaseConfig(s.supabaseUrl, s.supabaseKey, s.supabaseEmail, data.access_token, data.refresh_token || s.supabaseRefreshToken);
  },

  async verify(url, key) {
    const res = await fetch(`${baseUrl(url)}/rest/v1/mydesk?select=user_id&limit=1`, {
      headers: { 'apikey': key }
    });
    if (!res.ok) throw fail(res, await res.text());
    return true;
  },

  async read() {
    const rows = await request('mydesk?select=data');
    return rows?.[0]?.data || null;
  },

  async write(pkg) {
    await request('mydesk', {
      method: 'POST',
      headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        user_id: userId(store.state.settings.supabaseToken),
        data: pkg
      })
    });
  }
};
