# Sync and sign-in with Supabase

Intertitle is local-first. Everything you log lives in your browser (IndexedDB) and works with no account and no internet. **Sync is optional.** If you connect a free [Supabase](https://supabase.com) project, you can sign in and keep the same archive on your phone and your laptop.

If you skip this page, nothing breaks. Settings → Account just says "Sync isn't set up on this copy", and the app runs fully on the device.

This guide assumes you have never used Supabase. It takes about 15 minutes, or 25 with Google sign-in.

---

## What you'll end up with

- A Supabase project holding three tables: `profiles`, `entries` and `watchlist`. Each user can only ever read and write their own rows, which is enforced by row-level security in the database.
- Sign-in with a **username and password**, with **Google**, and optionally with **Apple**.
- Two values in `app/.env.local`, the project URL and the anon key, which switch sync on.

---

## 1. Create the project

1. Go to <https://supabase.com> and sign up. The free plan is plenty.
2. Click **New project**.
3. Fill in the form:
   - **Name:** `intertitle`, or anything you like.
   - **Database password:** click *Generate a password* and save it in your password manager. The app never needs it, but you'll want it if you ever connect to the database directly.
   - **Region:** pick the one closest to you.
4. Click **Create new project** and wait a minute or two while it sets up.

## 2. Create the tables (run the SQL)

1. In the left sidebar, open **SQL Editor**.
2. Click **New query**.
3. Open [`migrations/0001_init.sql`](migrations/0001_init.sql) from this folder, copy all of it, and paste it into the editor.
4. Click **Run**, or press Ctrl/Cmd + Enter. You should see "Success. No rows returned".
5. To check it worked, open **Table Editor**. You should see `profiles`, `entries` and `watchlist`, each with a "RLS enabled" badge.

It's safe to run the file again later, because every statement is written to be re-runnable.

6. **Set up before December 2026?** Also run [`migrations/0002_entries_per_user_key.sql`](migrations/0002_entries_per_user_key.sql) the same way. It re-keys `entries` per account, so a phone that switches accounts with its data kept can't get stuck at "Sync paused". On a fresh project it does nothing, so running it is always safe.

> **Using the Supabase CLI instead?** From the repo root, run `npx supabase link --project-ref <your-ref>`, then `npx supabase db push`. The migration is already in the folder the CLI expects.

## 3. Turn off "Confirm email" (needed for username accounts)

Username accounts work by turning `ugetsu_53` into a made-up address, `ugetsu_53@users.intertitle.app`, and using Supabase's email + password sign-in behind the scenes. Nobody can receive mail at that address, so Supabase must not wait for someone to click a confirmation link.

1. Open **Authentication** → **Sign In / Providers**. In older dashboards this is **Authentication → Providers**.
2. Open **Email**.
3. Make sure **Enable Email provider** is **on**.
4. Turn **Confirm email** **off**.
5. Click **Save**.

If you forget this step, creating an account shows *"This Supabase project still asks accounts to confirm an email"*.

> **About forgotten passwords:** a username account has no real email address behind it, so its password can't be reset by email. The Create account screen says so. Google and Apple accounts don't have this problem.

### 3a. Keep password-reset mail away from strangers (important)

Anyone who has your project's public anon key can ask Supabase to send a password-reset email to any address, including `someone@users.intertitle.app`. **You don't control `intertitle.app`.** If your project ever sends real mail (you add **custom SMTP** under **Project Settings → Authentication → SMTP**), a reset link for a username account would go to whoever runs that domain's mail, and they could take the account over.

Pick one of these before you add custom SMTP. If you never add custom SMTP, Supabase's built-in mailer only sends to your own team's addresses, and you're fine as you are.

- **Best: use a domain you own.** Set `VITE_USERNAME_EMAIL_DOMAIN` in `app/.env.local` (and in Cloudflare Pages) to a subdomain of a domain you control that has **no mail (MX) records**, for example `users.yourname.dev`. Then mail for it goes nowhere. Do this **before anyone creates a username account**: the domain is part of each account's sign-in address, so changing it later locks existing username accounts out.
- **Or: don't send auth mail at all.** Leave custom SMTP off. If you need it for something else, turn off password recovery for these accounts: in **Authentication → Emails**, edit the **Reset password** template so it carries no link, or block the recovery endpoint in front of Supabase.

## 4. Turn on Google sign-in (optional)

You'll create an OAuth client in Google Cloud and give its ID and secret to Supabase.

### 4a. Find your Supabase callback URL

1. In Supabase, open **Authentication** → **Sign In / Providers** → **Google**.
2. Copy the **Callback URL (for OAuth)**. It looks like `https://abcdefghijkl.supabase.co/auth/v1/callback`. Keep this tab open.

### 4b. Create the OAuth client in Google Cloud

1. Go to <https://console.cloud.google.com> and sign in.
2. Use the project picker at the top to choose **New project**. Call it `intertitle` and create it, then make sure it's selected.
3. Open **APIs & Services** → **OAuth consent screen**. In newer consoles this is **Google Auth Platform**.
   - Click **Get started** or **Configure consent screen**.
   - **App name:** Intertitle. **User support email:** your email.
   - **Audience:** **External**.
   - **Contact email:** your email. Agree to the policy, then click **Create**.
   - Under **Audience**, or **Test users**, add your own Google address while the app is in "Testing". You can publish it later.
4. Open **Clients** (or **APIs & Services → Credentials**), then choose **Create client** (or **Create credentials → OAuth client ID**).
   - **Application type:** **Web application**.
   - **Name:** Intertitle web.
   - **Authorized JavaScript origins:** add
     - `http://localhost:5174`
     - your live site, for example `https://intertitle.pages.dev`
   - **Authorized redirect URIs:** add the Supabase **Callback URL** from step 4a. This is the Supabase one, *not* your site's address.
   - Click **Create**.
5. Copy the **Client ID** and the **Client secret**.

### 4c. Paste them into Supabase

1. Go back to the Supabase **Google** provider tab.
2. Turn **Enable Sign in with Google** on.
3. Paste the **Client ID** and the **Client secret**.
4. Click **Save**.

## 5. Tell Supabase where the app lives (site URL and redirect URLs)

After Google (or Apple) sign-in, Supabase sends the browser back to the app at `/settings/account`. It only does that for addresses you allow.

1. Open **Authentication** → **URL Configuration**.
2. **Site URL:** your live site, for example `https://intertitle.pages.dev`. Until you deploy, use `http://localhost:5174`.
3. Under **Redirect URLs**, click **Add URL** and add each of these:
   - `http://localhost:5174/**`
   - `https://intertitle.pages.dev/**`, using your real Pages URL
   - Optionally, `https://*.intertitle.pages.dev/**` so Cloudflare preview deployments can sign in too.
4. Click **Save**.

## 6. Connect the app

1. In Supabase, open **Project Settings**, the gear icon, then **API**. In newer dashboards, the URL is under **Data API** and the key is under **API Keys**.
2. Copy the **Project URL**, for example `https://abcdefghijkl.supabase.co`.
3. Copy the **anon public** key, a long string starting `eyJ…`. If your dashboard offers a **publishable** key (`sb_publishable_…`), that works too.
   - **Never** copy the `service_role` or **secret** key into the app. That key bypasses every security rule.
4. In the `app/` folder, copy `.env.example` to a new file named `.env.local`:

   ```sh
   cd app
   cp .env.example .env.local
   ```

5. Open `app/.env.local` and fill in the two values:

   ```sh
   VITE_SUPABASE_URL=https://abcdefghijkl.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
   ```

6. Restart the dev server (stop `npm run dev` with Ctrl + C and start it again), because Vite only reads `.env` files on start.
7. Open <http://localhost:5174/settings/account>. You should now see the sign-in options instead of the setup steps.

`.env.local` is git-ignored. The anon key is **meant to be public**, since it ships inside the app anyway. Your data is protected by the row-level security policies from step 2, not by hiding the key.

### In production (Cloudflare Pages)

Vite bakes these values into the build, so set them where the site is built:

1. Open Cloudflare dashboard → **Workers & Pages** → your Pages project → **Settings** → **Variables and Secrets**. This is "Environment variables" on older dashboards.
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for **Production**, and for **Preview** too if you use previews.
3. Redeploy, by retrying the latest deployment or pushing a commit.

---

## 7. Sign in with Apple (optional; needs a paid Apple Developer account)

Apple sign-in needs a membership in the Apple Developer Program, which costs US$99 a year. Without it, leave this off and the button never appears.

1. In <https://developer.apple.com/account>, under **Certificates, Identifiers & Profiles**:
   - Create an **App ID** with **Sign in with Apple** enabled.
   - Create a **Services ID**, for example `app.intertitle.web`. Enable **Sign in with Apple** on it and configure it:
     - **Domains:** `abcdefghijkl.supabase.co`, which is your Supabase project's domain.
     - **Return URLs:** the Supabase **Callback URL** from step 4a.
   - Create a **Key** with **Sign in with Apple** enabled. Download the `.p8` file, and note the **Key ID** and your **Team ID**.
2. In Supabase, open **Authentication** → **Sign In / Providers** → **Apple**. Turn it on and fill in the Services ID (as the client ID), Team ID, Key ID and the contents of the `.p8` file. Supabase generates the client secret from these. Click **Save**.
   - Apple's generated secret expires after at most 6 months, so set a reminder to renew it.
3. In `app/.env.local` (and in Pages for production), add:

   ```sh
   VITE_AUTH_APPLE=1
   ```

4. Restart the dev server. **Continue with Apple** now appears on the Account screen.

---

## How sync behaves

- **Local first.** Every change is written to the device first, together with a small "outbox" note. Logging never waits for the network.
- **When it syncs:** when the app opens, when you come back online, every 60 seconds while the app is visible, 2 seconds after any change, and when you tap **Sync now**.
- **Push, then pull.** The outbox is sent in batches of 200 rows. Then the app asks for every row changed since its last pull (minus 5 seconds of overlap, to be safe).
- **Conflicts: the newest edit wins.** The comparison uses the time the edit was made on the device, not the time it reached the server. The database enforces this too, so a phone that was offline for a week can't overwrite a newer edit made on your laptop. On an exact tie, the device keeps its own copy.
- **Deletes are tombstones.** Deleting an entry marks it deleted so the deletion reaches your other devices. Rows are never removed from the server.
- **First sign-in on a device:** anything you logged before signing in is uploaded to your account, and then your account's history is downloaded and merged.
- **Signing out** asks whether to keep the archive on this device or erase it from here. Your account keeps everything either way.
- **Status line:** `ON THIS PHONE · SYNCED 14:02`, `ON THIS PHONE · 2 WAITING`, `ON THIS PHONE · OFFLINE` (never shown in red; offline is normal) and `SYNC PAUSED` when the server refuses something. In that last case the Account screen explains why.

Only your diary entries and watchlist sync. Film and show details come from TMDB, so each device caches its own copy. Appearance settings stay per device on purpose, so your phone can be in Screening Room while your laptop is in Cyanotype.

---

## Backups

Supabase's free plan keeps no backups. `backup.mjs` saves every account, diary and watchlist to a file on your computer, and can put back anything that goes missing.

The files hold everyone's diary, email address and password hash. Keep them private: `supabase/backups/` is git-ignored, and they must never go in the repository, which is public.

### Set it up once

1. In the Supabase dashboard press **Connect**, choose **Session pooler**, and copy the connection string. Replace `[YOUR-PASSWORD]` in it with your database password. (Forgotten it? Reset it under **Project Settings → Database**. The app doesn't use it, so nothing breaks.)
2. Copy `supabase/.env.example` to `supabase/.env` and paste the string after `SUPABASE_DB_URL=`.
3. In the `supabase/` folder, run `npm.cmd install`.

### Save a backup

```powershell
npm.cmd run backup
```

It writes `supabase/backups/love-cinema-<time>.json.gz`, prints how many rows it saved, and keeps the newest 30. To save somewhere else, such as a synced private folder, set `BACKUP_DIR` in `supabase/.env`.

To run it every day at 20:00 (the computer has to be on), run this from the `supabase/` folder after one backup by hand:

```powershell
schtasks /Create /SC DAILY /ST 20:00 /TN "Love Cinema backup" /TR "cmd /c cd /d $PWD && node backup.mjs save >> backups\log.txt 2>&1"
```

### Put a backup back

```powershell
npm.cmd run restore -- backups/<file>
```

That changes nothing: it says what is missing from the database. Add `--yes` to put the missing rows back. A restore only adds rows; it never changes or deletes one. For a new, empty project, run the SQL in step 2 first.

---

## Troubleshooting

| You see | Fix |
|---|---|
| "Sync isn't set up on this copy" after adding the keys | Check that the file is named exactly `app/.env.local` and that both variable names start with `VITE_`, then restart `npm run dev`. |
| "This Supabase project still asks accounts to confirm an email" | Step 3: turn off **Confirm email**. Delete any half-created user under **Authentication → Users**, then try again. |
| "That username is taken" | Someone, possibly you, already created it. Sign in instead. |
| Google shows `redirect_uri_mismatch` | In Google Cloud, the **Authorized redirect URI** must be the Supabase callback URL (`https://<ref>.supabase.co/auth/v1/callback`). |
| After Google sign-in you land on the wrong site, or see "redirect URL not allowed" | Step 5: add your app's address with `/**` to the **Redirect URLs**, and check the **Site URL**. |
| "That sign-in method isn't enabled on this Supabase project yet" | The provider (Google or Apple) is switched off in **Sign In / Providers**. |
| "The sync tables are missing" | Step 2 didn't run, or ran in another project. Run the SQL again. |
| "Too many tries" | Supabase rate-limits sign-ups and sign-ins per hour. Wait, or raise the limits under **Authentication → Rate Limits**. |
| `SYNC PAUSED` with "row-level security" | Sign out and sign in again. If it keeps happening, re-run the SQL so the policies exist. |

To start over, delete the rows in **Table Editor** (or the users in **Authentication → Users**, which deletes their rows too). Then, on each device, sign out and choose **Erase here**, or keep the data and sign in again to re-upload it.
