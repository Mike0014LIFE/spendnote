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
- Guest mode, plus optional bring-your-own Gemini API key (Settings)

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

See `.env.example`. Never commit a real `.env` file — it's git-ignored.

## Deploy (Netlify)

1. Import this repo in Netlify.
2. Set `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`) in Site settings →
   Environment variables.
3. Deploy. The static site is served from the repo root and the parse
   function is picked up from `netlify/functions/`.

## Data & security status

Accounts, expenses, and the optional monthly budget are currently stored
**only in the browser** (localStorage) — there is no cloud database yet, so
data does not sync across devices and is lost if browser storage is cleared.
A database-backed auth/data layer is planned as the next phase, and will
also enable receipt/screenshot import (currently shown as "Phase 2" in the
quick-add menu). AI parsing output is
validated on both the server and the client (amount > 0, valid date,
known categories), and all user/AI text is HTML-escaped before rendering.

## Project structure

```
index.html                  # UI + app logic (single-page app)
netlify/functions/parse.mjs # Gemini expense-parsing endpoint
manifest.webmanifest        # PWA manifest
sw.js                       # Service worker (offline app shell)
icons/                      # PWA / home-screen icons
```
