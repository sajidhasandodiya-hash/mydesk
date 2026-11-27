# MyDesk — Personal Productivity App

**MyDesk** is a fast, clean, minimal, installable personal productivity application designed for everyday use on your **Windows laptop** and **Android smartphone**.

It operates with **no traditional database**, **no Node.js server**, **no Firebase/Supabase**, and **no Google Apps Script**. All your data is cached locally in your browser's **IndexedDB** for instantaneous offline access, and synchronized automatically through your private **Google Drive** using the Google Identity Services OAuth 2.0 Token Client and Google Drive API v3.

---

## 🌟 Key Features

1. **Modern, Clean, Minimal Interface**:
   - Single distraction-free light theme.
   - Desktop layout with a fixed sidebar and top global search bar.
   - Mobile layout with a sticky bottom navigation bar (Home, Tasks, Files, Notes, Settings) and a quick drawer for Projects and Links.
   - Fast, snappy performance with no unnecessary animations or clutter.

2. **Core Modules**:
   - **Dashboard**: Today's tasks, pending task counts, overdue notices, active software projects, recently accessed files, important links, and a single-field quick task input.
   - **Task Manager**: Add, edit, prioritize (High, Medium, Low), set due dates, assign dynamic categories, filter (pending, today, overdue, completed), and toggle completion with one click.
   - **File Register**: Personal index of your important Google Drive documents, spreadsheets, slides, and folders. Fast search, tags, and 1-click direct opening in Google Drive.
   - **Important Links**: Bookmark manager for web portals, documentation, and tools with 1-click launch in a new tab.
   - **Software Projects**: Track software initiatives, target completion dates, next immediate actions, notes, and GitHub repository links.
   - **Notes**: Distraction-free notes editor with categories and instant full-text search.
   - **Trash (30-Day Recovery)**: Soft-deletion safety net. Any deleted task, note, project, file, or link is kept recoverable for 30 days before automatic purge.
   - **Settings**: Complete control over Google Cloud connection, dynamic category management (with internal ID preservation), and data backups.

3. **Google Drive Cloud Synchronisation**:
   - **Privacy First (`drive.file` scope)**: Only reads and writes files created specifically by MyDesk inside a folder named `MyDesk`. It never accesses or scans your private documents.
   - **Zero Naive Overwrites (Smart 3-Way Merge)**: If you edit an item on your laptop while offline, and edit another item on your phone, both changes merge together seamlessly. If the *exact same item* was edited concurrently on both devices, **both versions are preserved** (one becomes `[Conflict Copy] <Title>`), guaranteeing zero data loss.
   - **Drive Backups**: Keeps snapshots of your last 10 backups in `MyDesk/Backups/` on Google Drive, accessible and restorable directly from the Settings tab.
   - **Offline-First**: Tasks, notes, and searches work immediately even if you are not signed into Google. Sync is an add-on layer that kicks in when you're online.

---

## 📁 File Structure

```text
desk/
├── index.html            # Main semantic HTML structure & layout
├── styles.css            # Clean, minimal light theme & responsive CSS
├── manifest.json         # PWA configuration for Windows & Android installation
├── service-worker.js     # Offline caching & Stale-While-Revalidate engine
├── icons/
│   ├── icon.svg          # Vector icon for sharp displays
│   ├── icon-192.png      # 192x192 PWA icon
│   └── icon-512.png      # 512x512 PWA splash icon
├── js/
│   ├── app.js            # App router, global search, and PWA installer
│   ├── db.js             # IndexedDB local cache layer
│   ├── store.js          # Reactive state, CRUD, categories & 30-day purge
│   ├── google.js         # Google Identity Services OAuth & Drive API v3 client
│   ├── sync.js           # 3-way merge sync engine & Drive backup manager
│   └── ui/
│       ├── modal.js      # Modal dialogs & toast alerts
│       ├── dashboard.js  # Dashboard overview & quick-add task
│       ├── tasks.js      # Task Manager module
│       ├── files.js      # Google Drive file register
│       ├── links.js      # Important links bookmarks
│       ├── projects.js   # Software projects tracker
│       ├── notes.js      # Personal notes editor
│       ├── trash.js      # 30-day trash recovery module
│       └── settings.js   # Google connection, categories & data backups
└── README.md             # This guide
```

---

## 🚀 Step-by-Step Setup Guide (For Non-Technical Users)

### Step 1: Host MyDesk on GitHub Pages (Free Static HTTPS)

1. Create a free account at [github.com](https://github.com) if you don't already have one.
2. Click **New Repository**.
   - Name it `mydesk` (or any name you prefer).
   - Set it to **Public**.
   - Click **Create repository**.
3. Upload all the files from this folder (`index.html`, `styles.css`, `manifest.json`, `service-worker.js`, `icons/`, `js/`) into the repository.
4. In your GitHub repository:
   - Click **Settings** (gear icon at the top).
   - In the left sidebar, click **Pages**.
   - Under **Build and deployment > Source**, select **Deploy from a branch**.
   - Under **Branch**, select `main` (or `master`) and `/ (root)`. Click **Save**.
5. Wait 1–2 minutes. Refresh the page to see your published URL, which looks like:
   ```text
   https://<your-username>.github.io/<repository-name>/
   ```
   *(Save this URL — you will need it in Step 2!)*

---

### Step 1a: Sync with Supabase (recommended)

Skip Steps 2–3 below if you use this. Setup is one time, about 5 minutes.

1. Create a free project at [supabase.com/dashboard/new](https://supabase.com/dashboard/new).
2. In **SQL Editor → New query**, paste and **Run** this:

   ```sql
   create table if not exists public.mydesk (
     id text primary key,
     data jsonb not null
   );
   alter table public.mydesk disable row level security;
   grant all on public.mydesk to anon;
   ```

3. In **Project Settings → API**, copy the **Project URL** and the **anon key**.
4. On your laptop, open MyDesk → **Settings → Supabase Database Sync** → paste both → **Connect Supabase**.
5. The app creates a **Sync Code** — click **Copy Code**.
6. On your phone, open the same MyDesk URL → Settings → paste the **same URL, key and Sync Code** → **Connect Supabase**.

Both devices now sync automatically. Your data sits in your own Supabase table.

---

### Step 1b (alternative): Sync with GitHub instead of Supabase

Skip Steps 2–3 below if you use this. It takes about 2 minutes and needs no Google account.

1. Open [this pre-filled GitHub token link](https://github.com/settings/personal-access-tokens/new?name=MyDesk%20Sync&description=MyDesk%20private%20data%20sync&gists=write&expires_in=365). Everything is already selected — just click **Generate token** and copy it (starts with `github_pat_`).
2. On your laptop, open MyDesk → **Settings → GitHub Sync** → paste the token → **Save Token** → **Connect GitHub**.
3. The app creates a secret gist and shows its **Gist ID** — click **Copy Gist ID**.
4. On your phone, open the same MyDesk URL → Settings → GitHub Sync → paste the **same token** and **same Gist ID** → **Save Token**, **Save ID**, **Connect GitHub**.

Both devices now sync automatically after every edit. Your data lives in a secret gist readable only with your token.

---

### Step 2: Create your Google OAuth Client ID (3 Minutes) — alternative to Step 1b

Google requires a **Client ID** so your browser can request permission to store `MyDesk_Data.json` in your Google Drive. A Client ID is **public**; it does not require any passwords or client secrets.

1. Go to the [Google Cloud Console](https://console.cloud.google.com/) and sign in with your Google account.
2. In the top navigation bar, click the project dropdown and click **New Project**.
   - Project name: `MyDesk`
   - Click **Create**.
3. **Enable Google Drive API**:
   - Go to **APIs & Services > Library**.
   - In the search bar, type `Google Drive API`.
   - Click on **Google Drive API** and click the blue **Enable** button.
4. **Configure OAuth Consent Screen**:
   - In the left sidebar, click **OAuth consent screen**.
   - Select **External** and click **Create**.
   - **App name**: `MyDesk`
   - **User support email**: Select your own Google email.
   - **Developer contact information**: Enter your own email.
   - Click **Save and Continue**.
   - On the **Scopes** page: Click **Add or Remove Scopes**, check `.../auth/drive.file`, and click **Update**, then **Save and Continue**.
   - On the **Test users** page: Click **+ Add Users** and enter your own Google email address. (*Important: In Google's Testing mode, only users added here can sign in.*)
   - Click **Save and Continue**.
5. **Create OAuth Client ID**:
   - In the left sidebar, click **Credentials**.
   - Click **+ Create Credentials** at the top and select **OAuth client ID**.
   - **Application type**: Select **Web application**.
   - **Name**: `MyDesk Web Client`
   - Under **Authorized JavaScript origins**:
     - Click **+ Add URI**.
     - Enter your GitHub Pages URL (e.g. `https://<your-username>.github.io`).
     - *(If you also test on a local laptop server, you can also add `http://localhost:8080` or `http://127.0.0.1:8080`)*.
   - Leave **Authorized redirect URIs** blank.
   - Click **Create**.
6. Copy the **Client ID** shown in the popup (it looks like `1234567890-abcdef...apps.googleusercontent.com`).

---

### Step 3: Connect MyDesk to Your Google Drive

1. Open your published MyDesk app in your browser (on your laptop or phone).
2. Go to **Settings** (gear icon in the sidebar or bottom navigation).
3. Paste your **Client ID** into the **Google OAuth Client ID** field and click **Save ID**.
4. Click **Sign In with Google**.
5. Select your Google account and grant permission for MyDesk to save its data file.
6. Click **Sync Now** or **Test Connection**.
   - You will see the green status dot: **Synced with Drive**.
   - MyDesk will automatically create the `MyDesk/` folder in your Google Drive with `MyDesk_Data.json` and a `Backups/` folder.

---

### Step 4: Install as an App on Laptop and Phone

#### On Windows Laptop (Google Chrome or Microsoft Edge):
1. Open your MyDesk app URL.
2. In the browser address bar, click the **Install** icon (a computer monitor with a small down arrow), or click the **Install App** button in the top header.
3. MyDesk will now open in its own clean window and be added to your Windows Start Menu and Taskbar!

#### On Android Smartphone (Google Chrome):
1. Open your MyDesk app URL in Chrome on your phone.
2. Tap the three dots menu (**⋮**) in the top right corner.
3. Tap **Add to Home screen** or **Install app**.
4. Tap **Install**.
5. MyDesk now appears on your home screen with its desktop icon, opening in full-screen standalone mode just like a native app.
6. Open **Settings** on your phone, paste the same Client ID, and sign in. Both your laptop and phone will now automatically keep each other in sync!

---

## 🔄 How Synchronisation Works

- **Auto-Sync on Load**: When you open MyDesk, it checks Google Drive for any changes made on other devices.
- **Auto-Sync on Tab Focus**: When you switch back to the MyDesk tab on your laptop or phone, it pulls any new updates.
- **Auto-Sync After Edits**: Whenever you add, complete, edit, or delete tasks or notes, MyDesk saves locally immediately (so there is zero lag), and then debounces an automatic background sync to Google Drive.
- **Offline Reliability**: If you lose internet or enter airplane mode, MyDesk continues working normally with your local IndexedDB cache. Once internet returns, pending changes automatically sync to Google Drive.
- **Zero Data Loss Guarantee**: If you edit a note or task on your phone while offline, and also edit that same item on your laptop, MyDesk will keep both: the newer version remains the primary record, and a safe duplicate named `[Conflict Copy] <Title>` is saved so you never lose any written work.

---

## 🛡️ Privacy & Security

- **No Server**: There is no middleman server reading or logging your personal tasks or notes.
- **No Client Secret**: Standard OAuth 2.0 PKCE / GIS Token Client architecture is used.
- **Scoped Drive Access**: With `drive.file`, MyDesk cannot see your personal photos, files, or docs in Google Drive. It is sandboxed strictly to the files it creates itself.
- **Local JSON Export**: You can download a complete backup of all your data at any time under **Settings > Export Local Backup (JSON)**.
