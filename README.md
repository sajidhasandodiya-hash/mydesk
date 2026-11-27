# MyDesk — Personal Productivity App

MyDesk is a fast, installable personal productivity app for your Windows laptop and Android phone. It works offline with IndexedDB and syncs through your own free Supabase database using email + password login. No Google OAuth, no GitHub token, no backend you have to run.

Your data is cached locally and stored in one private Supabase row that only your account can read.

---

## Features

- Dashboard with today's tasks, overdue items, projects, and quick add
- Task manager with priority, due dates, categories, and filters
- File register for links to your important Drive documents
- Important links and software project tracking
- Notes with instant search
- 30-day trash recovery
- Settings for private cloud sync, categories, and JSON backups
- 3-way merge: offline edits from two devices combine; conflicting edits to the same item are preserved as `[Conflict Copy]`

---

## File structure

```text
desk/
├── index.html
├── styles.css
├── manifest.json
├── service-worker.js
├── icons/
└── js/
    ├── app.js          # Router and app startup
    ├── db.js           # IndexedDB local cache
    ├── store.js        # Reactive state and CRUD
    ├── supabase.js     # Email/password auth + private sync transport
    ├── sync.js         # 3-way merge sync engine
    └── ui/             # Dashboard, tasks, files, links, projects, notes, trash, settings
```

---

## Setup

### 1. Host MyDesk on GitHub Pages

Create a GitHub repository, upload these files, then go to **Settings → Pages → Deploy from a branch**, select `main` and `/ (root)`, and save. Your URL will be:

```text
https://<your-username>.github.io/<repository-name>/
```

### 2. Create the private Supabase database

1. Create a free project at [supabase.com/dashboard/new](https://supabase.com/dashboard/new).
2. Go to **Authentication → Users → Add user**, enter your email and a password, and tick **Auto Confirm** if shown.
3. Go to **SQL Editor → New query**, paste this, and click **Run**:

```sql
create table if not exists public.mydesk (
  user_id uuid primary key references auth.users(id),
  data jsonb not null
);

alter table public.mydesk enable row level security;
grant select, insert, update, delete on public.mydesk to authenticated;
grant select on public.mydesk to anon;

drop policy if exists "own data" on public.mydesk;
create policy "own data" on public.mydesk
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

4. Go to **Project Settings → API** and copy the **Project URL** and **anon key**.

### 3. Sign in on both devices

On your laptop and phone:

1. Open the same MyDesk URL.
2. Go to **Settings → 1. Private Cloud Sync**.
3. Paste the same **Project URL** and **anon key**.
4. Enter the same **email and password**, then click **Sign In & Sync**.

That's it. Changes sync automatically after edits, on app open, when you return to the tab, and when the connection comes back online.

---

## Privacy

- The app is public, but your data is protected by Supabase row-level security: only the signed-in user's row is readable or writable.
- Your password is never saved in the app; only the session token is stored in your browser's IndexedDB.
- Do not share your Supabase URL/key or account password.
- Free Supabase projects pause after inactivity and may take a moment to wake up.
