# Finances

A self-hosted, single-user personal finance tracker built for Kenyan money habits —
**M-Pesa-first**, plus bank accounts, cash, and SACCO. Track **income, expenses, bills,
and loans**, with a dashboard focused on *where the money goes*.

Because there is no personal-account read API for M-Pesa or Kenyan retail banks, money
enters the ledger through three interchangeable sources that all write one schema:

1. **Manual entry** (always available, friction-optimized).
2. **Statement import** — PDF/CSV/Excel parsers behind an adapter registry (Phase 3).
3. **Daraja STK Push** — only for payments the app itself initiates (Phase 5).

## Stack

| Layer | Choice |
|---|---|
| Frontend | React + Vite (JavaScript) |
| Backend | Node.js + Express |
| Database | MongoDB + Mongoose |
| Auth | Passkeys / WebAuthn (`@simplewebauthn`) |
| Charts | Recharts |

Monorepo with npm workspaces: [`client/`](client), [`server/`](server),
[`shared/`](shared) (enums/constants used by both).

## Build status

- **Phase 0 — Scaffolding ✅** monorepo, Vite client shell, Express server, Mongo
  connection, health check. Docker/compose files are present but **not yet
  build-tested** (no Docker in the dev environment) — verify `docker compose build`
  on your target host.
- **Phase 1 — Foundation ✅** 9 Mongoose models, passkey auth, CRUD API, derived
  balances, 26 server tests.
- **Phase 2 — Manual tracking MVP ✅** React app (passkey login, dashboard with
  charts, transactions + quick-add + splits, accounts, bills, loans, categories),
  plus dashboard/bills/loans API endpoints. 32 server tests; full API chain
  verified against real MongoDB. **Live passkey ceremony not yet exercised in a
  browser** (Chrome extension wasn't available) — the SimpleWebAuthn v13 client
  and server API shapes were verified statically against the installed packages.
- **Phase 3 — Statement import ✅** adapter registry (M-Pesa + Equity, CSV & Excel),
  header auto-detection, dedup by reference, keyword category proposals, and a
  review-before-commit UI. 44 server tests; real multipart upload verified.
  **Built against synthetic samples matching the assumed formats** — send a real
  M-Pesa Excel/CSV and Equity statement to confirm/adjust the column mappings.
  PDF import is deliberately deferred (see below).
- **Phase 4 — Bills & loans depth ✅** loan amortization (flat + reducing, schedule
  view), recurring bill roll-forward on pay, persisted overdue transitions,
  recurring-income templates materialized on read + a daily tick, and in-app
  reminders on the dashboard. 53 server tests; amortization + recurring
  materialization verified against real MongoDB.
- **Phase 5 — Daraja STK Push ✅** initiate M-Pesa payments (Lipa na M-Pesa
  Online) from the app, OAuth token caching, and a public callback endpoint that
  writes a deduped expense (and settles a linked bill). 66 server tests (Daraja
  flow covered with a stubbed HTTP client). **Needs your Daraja sandbox keys**
  in `.env` and a public callback URL to run live.
- **Phase 6 — Polish ✅** custom auto-categorization rules (+ "apply to existing")
  managed from the Categories page, CSV export (transactions + category summary),
  an optional M-Pesa **SMS paste** import source, and a dashboard period selector.
  73 server tests; SMS import + CSV export verified against real MongoDB.

**All six build phases are implemented.** Remaining before production use is your
own verification pass (below) and supplying real credentials/samples.

## Local development

Prerequisites: **Node ≥ 18** and a local **MongoDB** (or Docker).

```bash
cp .env.example .env      # then edit — at minimum set JWT_SECRET
npm install               # installs all workspaces

# start a MongoDB if you don't have one:
#   docker run -d --name finances-mongo -p 27017:27017 mongo:7

npm run dev               # server on :4000, client on :5173 (proxies /api)
```

Open http://localhost:5173 — the shell shows a green "Connected" line once it reaches
the API. Run the server tests with `npm test`.

### Passkeys in dev vs deployment — read this

WebAuthn requires a **secure context** and an **`RP_ID` that is a registrable domain, not
an IP**. Consequences:

- **Local dev** works over `http://localhost` (a special-cased secure origin): keep
  `RP_ID=localhost`, `RP_ORIGIN=http://localhost:5173`.
- **Deployed**, a raw Tailscale IP (`http://100.x.x.x`) will **not** work. Serve on a
  stable hostname over HTTPS — the clean path is `tailscale serve` in front of the
  `client` container, giving you `https://finances.<tailnet>.ts.net`. Set `RP_ID` to that
  hostname and `RP_ORIGIN` to the `https://` URL.
- **`RP_ID` is permanent**: changing it invalidates every passkey already registered.
- **Lockout recovery**: passkey-only + a lost device = no reset. Set `ALLOW_REGISTRATION=true`,
  restart, register a new passkey from the login screen, then set it back to `false`.
  `npm run enroll -w server` lists enrolled devices; `-- --prune <email> <deviceName>` drops
  the lost one afterwards.

## Deployment (Docker)

```bash
cp .env.example .env      # set JWT_SECRET, RP_ID, RP_NAME, RP_ORIGIN for your hostname
docker compose up -d --build
# then expose it over your tailnet with HTTPS:
tailscale serve --bg http://localhost:8080
```

The compose stack runs `mongo`, `server`, and `client` (nginx serving the built SPA and
reverse-proxying `/api`). Mongo data persists in the `mongo-data` volume.

## What you'll need to supply later

- **Phase 3 (import):** a real **M-Pesa statement** (password-protected PDF *or* the
  emailed Excel/CSV — the structured export is far more reliable) and a **bank statement**
  (Equity assumed for the first adapter). Set `MPESA_STATEMENT_PASSWORD` for the PDF path.
- **Phase 5 (Daraja):** create an app at https://developer.safaricom.co.ke and fill
  `DARAJA_CONSUMER_KEY/SECRET/SHORTCODE/PASSKEY` and a public `DARAJA_CALLBACK_URL`.
  Start with `DARAJA_ENV=sandbox`.

## Configuration

All secrets live in `.env` (never committed). See [`.env.example`](.env.example) for the
full annotated list.
