# SpendNote

A natural-language expense tracker. Type what you spent in plain words —
e.g. *"3500 on lunch and 1200 for keke"* or *"bought 15k groceries yesterday"* —
and SpendNote parses it into dated, categorised expenses you can chart and export.

## Features

- Log expenses in natural language (AI parsing via Gemini, with an offline
  regex fallback that handles multi-item notes and relative dates)
- Dashboard with monthly totals, category doughnut/bar charts, and breakdown
- Month picker to review any month's spending
- Live currency conversion (NGN/USD/GBP): each expense keeps its original
  currency, dashboard figures convert to your display currency using cached
  exchange rates (refreshable with ↻), and CSV export preserves the original
  amount + currency. Legacy local expenses without a currency are treated as NGN.
- CSV export, per-expense delete, clear-all with confirmation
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

Accounts and expenses are currently stored **only in the browser**
(localStorage) — there is no cloud database yet, so data does not sync
across devices and is lost if browser storage is cleared. A database-backed
auth/data layer is planned as the next phase. AI parsing output is
validated on both the server and the client (amount > 0, valid date,
known categories), and all user/AI text is HTML-escaped before rendering.

## Project structure

```
index.html                  # UI + app logic (single-page app)
netlify/functions/parse.mjs # Gemini expense-parsing endpoint
```
