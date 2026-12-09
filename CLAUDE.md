# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

The repository holds one app, `russobet/`: a site for football predictions only. It calculates match probabilities, compares them with bookmaker odds to find value bets, and offers an AI assistant called "Santo". It does **not** accept bets. Code comments, UI text, commit messages and the README are in **Italian**: keep that language.

## Commands

All commands run from `russobet/` (Node ≥ 20, ESM, no build step for the server).

```bash
npm install
cp .env.example .env                 # with no keys, the app starts in demo mode with simulated data
npm start                            # http://localhost:3000
npm run dev                          # node --watch
npm test                             # node --test test/*.test.js
node --test --test-name-pattern="verifica dei mercati" test/*.test.js   # run a single test
npm run build:demo                   # dist/russobet-demo.html (single self-contained page)
npm run build:snapshot               # dist/snapshot.json + dist/crests/ from real data in data/db.json
npm run santo:setup                  # once, after ANTHROPIC_API_KEY: creates the Santo agent/environment
```

Behind a corporate proxy: `NODE_USE_ENV_PROXY=1 npm start`. There is no linter or formatter configured.

## Architecture

**Two runtimes, one shared core.** The same logic runs in the Node server and entirely in the browser (the online demo). That's why the modules come in pairs:
- `*-core.js` files (`api-core.js`, `accounts-core.js`, `community-core.js`) are pure logic with no Express, filesystem or Node APIs. Keep them that way: `scripts/build-demo.mjs` bundles them for the browser with esbuild.
- `server.js`, `accounts.js`, `community.js` and `santo/routes.js` mount those cores on Express and persist through `store.js`.
- `demo-browser.js` builds an in-memory `db` and sets `globalThis.russobetApi`, which routes the same REST URLs to the cores. It then imports `public/app.js`. `app.js` calls `globalThis.russobetApi` when it's present, and `fetch` otherwise. Any new endpoint therefore needs adding in **both** `server.js` (or its route modules) and the `russobetApi` router in `demo-browser.js`.

**Persistence.** `store.js` keeps the whole state in `data/db.json` with debounced saves. Its shape is `meta`, `leagues[leagueId]` (info, standings, matches, scorers, injuries, model, predictions), `predictions[matchId]` (frozen pre-match predictions used for performance tracking) and `ai[matchId]`. Users and sessions are kept in `data/users.json` (`accounts.js`) and the community in `data/community.json` (`community.js`). All of `data/*.json` is git-ignored. There is no database.

**Data pipeline** (`updater.js`, run by `startScheduler`):
1. `providers/` (`index.js` picks one) loads leagues through API-Football, football-data.org, `demo` (simulated) or `snapshot` (saved real data, used by the online demo). `DATA_PROVIDER=auto` uses whichever keys are set. Every provider returns the same normalised league shape. HTTP goes through `http.js` (rate-limited fetcher).
2. `engine/calibrator.js` retrains the model (`engine/model.js`: Poisson + Dixon-Coles + time decay, Elo, form, absences) whenever the count of finished matches changes. It grid-searches parameters by replaying the season, and each retrain bumps `model.generation`.
3. `engine/ledger.js` computes predictions. It blends the model with market probabilities using a weight that `recalibrateMarketBlend` calibrates on settled predictions. It also freezes predictions before kick-off, settles them afterwards (`evaluateMarket` handles market keys like `1X`, `O2.5`, `GG`, `MG23`), and backfills about 21 days of history for new leagues.
4. `odds/` fetches odds from The Odds API (or demo odds), matches team names with `matcher.js`, and computes margin, de-vigged probabilities, edge and Kelly stakes in `analysis.js`.

There are two refresh cycles: a full one (`REFRESH_MINUTES`) and a live one for today's matches (`LIVE_REFRESH_MINUTES`). Odds refresh separately (`ODDS_REFRESH_MINUTES`), because the free Odds API plan allows only 500 requests a month.

**AI (Anthropic SDK, model from `ANTHROPIC_MODEL`):**
- Santo uses **Claude Managed Agents**. `santo/definition.js` holds the system prompt, the allowed news domains and the agent/environment params. `santo:setup` creates the agent and environment once and stores their ids in `data/santo.json`, or reads them from `SANTO_AGENT_ID` / `SANTO_ENVIRONMENT_ID`. To change Santo's behaviour, update the existing agent; don't create a new one.
- `santo/agent.js` opens one session per user conversation, with a spend cap of `SANTO_SESSION_BUDGET_CENTS`. It streams events and runs the custom tools from `santo/tools.js` on the server against `db`. The demo calls `runSantoTool` directly, without AI.
- `ai/analyst.js` writes the per-match analysis (web search plus reasoning). The result is anchored to the model's probabilities, within ±12 points.

**Frontend.** `public/app.js` is a dependency-free SPA. It routes on the URL hash, or on an in-memory path in the embedded demo (`russobetMemoryRouter`). In the demo, downloads go through `window.claude.use("downloads")`.

**Accounts.** Passwords are hashed with scrypt, and sessions use an HttpOnly cookie (`rb_session`). Registration requires confirming the user is an adult. Each user has a bankroll, a risk profile (which sets the Kelly fraction) and an optional weekly limit. `POST /api/refresh` requires the `x-admin-token` header when `ADMIN_TOKEN` is set.

## Conventions

- Keep the responsible-gambling framing: show probabilities as estimates, cap suggested stakes (fractional Kelly, at most 5% of bankroll), and keep the adult-only check.
- Tests use `node:test` and run on the demo provider, so they need no API keys.
