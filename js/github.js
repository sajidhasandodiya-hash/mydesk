/**
 * MyDesk - GitHub Gist sync transport.
 * A secret gist holds MyDesk_Data.json; only the user's token can read it.
 */

import { store } from './store.js';

const API = 'https://api.github.com';
const FILE_NAME = 'MyDesk_Data.json';

function request(path, token, options = {}) {
  return fetch(`${API}${path}`, {
    ...options,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json'
    }
  }).then(async (res) => {
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.message || `GitHub request failed (${res.status})`);
    }
    return res.status === 204 ? null : res.json();
  });
}

export const GitHubService = {
  isConfigured() {
    const s = store.state.settings;
    return !!(s.githubToken && s.githubGistId);
  },

  async verify(token) {
    const user = await request('/user', token || store.state.settings.githubToken);
    return user.login;
  },

  async createGist(pkg) {
    // shortcut: GitHub truncates gist files over 1 MB, switch to a repo file if data grows
    const gist = await request('/gists', store.state.settings.githubToken, {
      method: 'POST',
      body: JSON.stringify({
        description: 'MyDesk private sync data',
        public: false,
        files: { [FILE_NAME]: { content: JSON.stringify(pkg) } }
      })
    });
    return gist.id;
  },

  async readGist() {
    const s = store.state.settings;
    const gist = await request(`/gists/${s.githubGistId}`, s.githubToken);
    const file = gist.files?.[FILE_NAME];
    if (!file) throw new Error(`Sync file ${FILE_NAME} missing from gist`);
    return JSON.parse(file.content);
  },

  async writeGist(pkg) {
    const s = store.state.settings;
    await request(`/gists/${s.githubGistId}`, s.githubToken, {
      method: 'PATCH',
      body: JSON.stringify({
        files: { [FILE_NAME]: { content: JSON.stringify(pkg) } }
      })
    });
  }
};
