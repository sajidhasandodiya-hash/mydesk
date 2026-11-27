/**
 * MyDesk - Google Identity Services & Google Drive API Layer
 * Pure client-side OAuth 2.0 with minimal drive.file scope and silent token refresh.
 */

const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

let tokenClient = null;
let currentAccessToken = null;
let tokenExpiresAt = 0;
let userProfile = null;
let folderCache = { myDeskFolderId: null, backupsFolderId: null, dataFileId: null };

export const GoogleService = {
  /**
   * Initializes the Google Identity Services Token Client.
   */
  async init(clientId, onTokenReceived = null) {
    if (!clientId) return false;

    // Wait until GIS script is loaded
    await this.ensureGISLoaded();

    if (!window.google || !window.google.accounts || !window.google.accounts.oauth2) {
      console.warn('Google Identity Services SDK not yet available.');
      return false;
    }

    try {
      tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: DRIVE_FILE_SCOPE,
        callback: async (resp) => {
          if (resp.error) {
            console.error('GIS Auth Error:', resp);
            throw new Error(resp.error_description || resp.error);
          }
          currentAccessToken = resp.access_token;
          const expiresInSeconds = parseInt(resp.expires_in, 10) || 3500;
          tokenExpiresAt = Date.now() + (expiresInSeconds - 60) * 1000;

          // Fetch user profile info
          try {
            userProfile = await this.fetchUserInfo();
          } catch (e) {
            console.warn('Could not fetch user profile:', e);
          }

          if (onTokenReceived) {
            onTokenReceived(currentAccessToken, userProfile);
          }
        }
      });

      return true;
    } catch (err) {
      console.error('Failed to initialize GIS Token Client:', err);
      return false;
    }
  },

  /**
   * Waits for Google Identity Services script to load if not present.
   */
  async ensureGISLoaded() {
    if (window.google?.accounts?.oauth2) return true;

    return new Promise((resolve) => {
      let attempts = 0;
      const interval = setInterval(() => {
        attempts++;
        if (window.google?.accounts?.oauth2 || attempts > 30) {
          clearInterval(interval);
          resolve(!!window.google?.accounts?.oauth2);
        }
      }, 150);
    });
  },

  /**
   * Prompts user for interactive Google Sign-in.
   */
  async signIn() {
    if (!tokenClient) {
      throw new Error('Please configure a valid Google OAuth Client ID in Settings first.');
    }

    return new Promise((resolve, reject) => {
      // Override callback temporarily to handle promise resolution
      const originalCallback = tokenClient.callback;
      tokenClient.callback = async (resp) => {
        if (resp.error) {
          tokenClient.callback = originalCallback;
          reject(new Error(resp.error_description || resp.error));
          return;
        }

        currentAccessToken = resp.access_token;
        const expiresInSeconds = parseInt(resp.expires_in, 10) || 3500;
        tokenExpiresAt = Date.now() + (expiresInSeconds - 60) * 1000;

        try {
          userProfile = await this.fetchUserInfo();
        } catch (e) {
          console.warn('Could not fetch user profile:', e);
        }

        if (originalCallback) originalCallback(resp);
        resolve({ token: currentAccessToken, user: userProfile });
      };

      tokenClient.requestAccessToken({ prompt: 'consent' });
    });
  },

  /**
   * Silent token renewal without user interaction.
   */
  async getValidToken(forcePrompt = false) {
    if (currentAccessToken && Date.now() < tokenExpiresAt && !forcePrompt) {
      return currentAccessToken;
    }

    if (!tokenClient) {
      throw new Error('Google OAuth Client is not initialized.');
    }

    return new Promise((resolve, reject) => {
      const originalCallback = tokenClient.callback;
      tokenClient.callback = async (resp) => {
        tokenClient.callback = originalCallback;

        if (resp.error) {
          currentAccessToken = null;
          reject(new Error('Session expired or silent renewal blocked. Please click Reconnect.'));
          return;
        }

        currentAccessToken = resp.access_token;
        const expiresInSeconds = parseInt(resp.expires_in, 10) || 3500;
        tokenExpiresAt = Date.now() + (expiresInSeconds - 60) * 1000;

        try {
          userProfile = await this.fetchUserInfo();
        } catch (e) {
          console.warn('Could not fetch user profile:', e);
        }

        if (originalCallback) originalCallback(resp);
        resolve(currentAccessToken);
      };

      // prompt: '' performs silent renewal without displaying a popup
      tokenClient.requestAccessToken({ prompt: forcePrompt ? 'consent' : '' });
    });
  },

  /**
   * Sign out and revoke active access token.
   */
  signOut() {
    if (currentAccessToken && window.google?.accounts?.oauth2) {
      try {
        window.google.accounts.oauth2.revoke(currentAccessToken, () => {
          console.log('Google token revoked');
        });
      } catch (err) {
        console.warn('Revoke error:', err);
      }
    }
    currentAccessToken = null;
    tokenExpiresAt = 0;
    userProfile = null;
    folderCache = { myDeskFolderId: null, backupsFolderId: null, dataFileId: null };
  },

  isSignedIn() {
    return !!currentAccessToken && Date.now() < tokenExpiresAt;
  },

  getUser() {
    return userProfile;
  },

  /**
   * Fetches basic user profile from Google.
   */
  async fetchUserInfo() {
    if (!currentAccessToken) return null;
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${currentAccessToken}` }
    });
    if (!res.ok) throw new Error('Failed to fetch user info');
    return await res.json();
  },

  // --- Google Drive REST API v3 Methods ---

  /**
   * Searches for a folder by name, or creates it if not found.
   */
  async findOrCreateFolder(folderName, parentFolderId = null) {
    const token = await this.getValidToken();

    let query = `name = '${folderName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    if (parentFolderId) {
      query += ` and '${parentFolderId}' in parents`;
    }

    const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name)`;
    const searchRes = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!searchRes.ok) {
      throw new Error(`Drive search failed: ${searchRes.statusText}`);
    }

    const searchData = await searchRes.json();
    if (searchData.files && searchData.files.length > 0) {
      return searchData.files[0].id;
    }

    // Create folder
    const metadata = {
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder'
    };
    if (parentFolderId) {
      metadata.parents = [parentFolderId];
    }

    const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(metadata)
    });

    if (!createRes.ok) {
      throw new Error(`Drive folder creation failed: ${createRes.statusText}`);
    }

    const createdData = await createRes.json();
    return createdData.id;
  },

  /**
   * Finds a file by name inside a specific parent folder.
   */
  async findFile(fileName, parentFolderId) {
    const token = await this.getValidToken();
    const query = `name = '${fileName}' and '${parentFolderId}' in parents and trashed = false`;
    const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name,modifiedTime,version,size)`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!res.ok) {
      throw new Error(`Drive file search failed: ${res.statusText}`);
    }

    const data = await res.json();
    return data.files && data.files.length > 0 ? data.files[0] : null;
  },

  /**
   * Reads raw content of a file from Google Drive.
   */
  async readFileContent(fileId) {
    const token = await this.getValidToken();
    const url = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!res.ok) {
      throw new Error(`Drive read file failed: ${res.statusText}`);
    }

    return await res.json();
  },

  /**
   * Creates a new JSON file inside a parent folder using multipart upload.
   */
  async createFile(fileName, parentFolderId, contentObj) {
    const token = await this.getValidToken();
    const boundary = '-------314159265358979323846';
    const delimiter = `\r\n--${boundary}\r\n`;
    const closeDelimiter = `\r\n--${boundary}--`;

    const metadata = {
      name: fileName,
      mimeType: 'application/json',
      parents: [parentFolderId]
    };

    const multipartRequestBody =
      delimiter +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      JSON.stringify(metadata) +
      delimiter +
      'Content-Type: application/json\r\n\r\n' +
      JSON.stringify(contentObj) +
      closeDelimiter;

    const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`
      },
      body: multipartRequestBody
    });

    if (!res.ok) {
      throw new Error(`Drive create file failed: ${res.statusText}`);
    }

    return await res.json();
  },

  /**
   * Updates an existing file's content in Google Drive.
   */
  async updateFileContent(fileId, contentObj) {
    const token = await this.getValidToken();
    const url = `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`;

    const res = await fetch(url, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(contentObj)
    });

    if (!res.ok) {
      throw new Error(`Drive update file failed: ${res.statusText}`);
    }

    return await res.json();
  },

  /**
   * Lists the last backups stored in the Backups folder.
   */
  async listBackups(backupsFolderId) {
    const token = await this.getValidToken();
    const query = `'${backupsFolderId}' in parents and trashed = false`;
    const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&orderBy=createdTime desc&fields=files(id,name,createdTime,size)`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!res.ok) throw new Error('Failed to list backups');
    const data = await res.json();
    return data.files || [];
  },

  /**
   * Prunes backups in Google Drive, keeping only the newest 10.
   */
  async pruneBackups(backupsFolderId, keepCount = 10) {
    try {
      const backups = await this.listBackups(backupsFolderId);
      if (backups.length > keepCount) {
        const toDelete = backups.slice(keepCount);
        const token = await this.getValidToken();
        for (const file of toDelete) {
          await fetch(`https://www.googleapis.com/drive/v3/files/${file.id}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` }
          });
        }
      }
    } catch (err) {
      console.warn('Backup pruning note:', err);
    }
  }
};
