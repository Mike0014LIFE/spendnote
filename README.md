# SpendNote

A natural-language expense tracker. Type what you spent in plain words —
e.g. *"3500 on lunch and 1200 for keke"* or *"bought 15k groceries yesterday"* —
and SpendNote parses it into dated, categorised expenses you can chart and export.

## Features

- Log expenses in natural language (AI parsing via Gemini, with an offline
  regex fallback that handles multi-item notes and relative dates)
- Light, consumer-style UI: personalised greeting with initials avatar, dark
  monthly-spend hero card, Type/Voice/Manual quick actions, local smart
  notification alerts (budget and logging reminders), frequent-expense
  one-tap re-logging, and a floating bottom nav (Home / Calendar / + /
  Analytics / Profile) with the quick-add menu on the centre button
- Dashboard with monthly totals, category doughnut (with centre total)/bar charts, category icon cards, expense search, and an optional monthly budget with progress
- Calendar view with per-day totals — tap a day to see or add its expenses
- Month picker to review any month's spending
- Floating bottom navigation (Home / Calendar / + / Analytics / Profile); the centre "+" opens a quick-add menu — the natural-language composer (with voice input) opens as a bottom sheet, or use the structured manual-add form. Home stays clutter-free with no permanent composer
- Time-aware greeting and a "today so far" summary on the Log screen
- Sample expenses on first run so new users can see how it works
- Installable PWA (manifest, icons, offline app shell via service worker)
- Live currency conversion (NGN/USD/GBP): each expense keeps its original
  currency, dashboard figures convert to your display currency using cached
  exchange rates (refreshable with ↻), and CSV export preserves the original
  amount + currency. Legacy local expenses without a currency are treated as NGN.
- CSV export, shareable monthly summary, per-expense delete, clear-all with confirmation
- Danger-zone deletions in Settings (both require re-entering your
  password and typing DELETE): *Delete my cloud data* removes expenses,
  budget, profile and receipt files but keeps the login; *Delete account
  permanently* additionally removes the login itself via a server-side
  admin endpoint (`netlify/functions/delete-account.mjs`)
- Edit any expense (dashboard/calendar pencil button, reusing the manual
  entry form) with Undo toasts for edits, deletes, and clear-all; editable
  display name and current-password-verified password change in Settings
- Receipt import (cloud accounts): photograph a receipt — it's compressed,
  uploaded to private per-user Supabase Storage, read by a vision model via
  the parse endpoint, and presented for review/editing before being saved
  as expenses linked to the receipt image (`source: "receipt"`)
- Real accounts with cloud sync (Supabase Auth + Postgres): expenses and
  the monthly budget follow you across devices, protected by per-user Row
  Level Security. Guest mode still works fully offline/local, and you're
  offered a one-tap import of on-device expenses right after signing up.
  Optional bring-your-own Gemini API key stays in Settings.

## Run locally

Frontend only (AI parsing falls back to the built-in local parser):

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Full app including the Netlify parse function:

```bash
netlify dev   # requires the Netlify CLI and GEMINI_API_KEY set (see below)
```

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes (for AI parsing on Netlify) | Server-side Gemini key used by `netlify/functions/parse.mjs` |
| `GEMINI_MODEL` | No | Overrides the default Gemini model in the parse function |
| `GEMINI_VISION_MODEL` | No | Vision model for receipt reading; falls back to `gemini-2.5-flash` if unset/failing |
| `SUPABASE_URL` | Yes (Phase 2) | Project URL from Supabase Settings → API; used by the server functions to verify sign-in tokens |
| `SUPABASE_ANON_KEY` | Yes (Phase 2) | The **publishable/anon** key (safe to expose in the frontend; RLS protects data) |
| `SUPABASE_SERVICE_ROLE_KEY` | Only for account deletion | Server-only secret used by `delete-account.mjs` to delete the auth user (database rows then cascade). Bypasses RLS — set it only in Netlify's server environment, never in frontend code or chat |

See `.env.example`. Never commit a real `.env` file — it's git-ignored.

## Deploy (Netlify)

1. Import this repo in Netlify.
2. Set `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`) in Site settings →
   Environment variables.
3. Deploy. The static site is served from the repo root and the parse
   function is picked up from `netlify/functions/`.

## Phase 2 setup (Supabase)

1. Create a Supabase project and open **SQL Editor → New query**.
2. Paste the whole of [`supabase/schema.sql`](supabase/schema.sql) and click
   **Run**. This creates `profiles`, `expenses`, `budgets` with owner-only
   Row Level Security, plus a private `receipts` storage bucket ready for
   future receipt uploads. Safe to re-run.
3. In Netlify (**Site settings → Environment variables**) add
   `SUPABASE_URL` and `SUPABASE_ANON_KEY` (values from Supabase
   **Settings → API**; the frontend already ships with the project's
   publishable key). Redeploy so the parse function picks them up.
4. In Supabase (**Authentication → URL Configuration**) set the **Site URL**
   to your production address (e.g. `https://spendnoter.netlify.app`) and add
   it to **Redirect URLs** as `https://spendnoter.netlify.app/**`. Without
   this, confirmation emails redirect to the default
   `http://localhost:3000` and the app's `emailRedirectTo` (its own origin)
   is ignored as not allowlisted.
5. Create an account in the app. If email confirmation is enabled in
   Supabase Auth settings, confirm via the email link — it should land back
   on the app already signed in — then sign in if prompted.

Signed-in users' expenses/budget sync to Postgres (with an on-device cache
and a pending-sync queue for offline edits). Guest mode never leaves the
browser. The AI parse endpoint now requires a valid Supabase sign-in token
to use the server Gemini key — guests use their own key (Settings) or the
offline fallback parser.

## Data & security status

Cloud accounts: data lives in Supabase Postgres under per-user RLS
policies (`auth.uid() = user_id`); the frontend only ever sees the signed-in
user's own rows. Guests and pre-Phase-2 local accounts remain in browser
localStorage only. AI parsing output is validated on both the server and
the client (amount > 0, valid date, known categories), and all user/AI
text is HTML-escaped before rendering. The server Gemini key is never
exposed to the browser.

## Project structure

```
index.html                  # UI + app logic (single-page app)
netlify/functions/parse.mjs # Gemini expense-parsing endpoint
manifest.webmanifest        # PWA manifest
sw.js                       # Service worker (offline app shell)
icons/                      # PWA / home-screen icons
```
