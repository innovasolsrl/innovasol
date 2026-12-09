# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Il repository contiene due parti indipendenti:
- `direzione-aziendale/`: la Direzione Aziendale di Innovasol, una raccolta di note in Markdown con un proprio `CLAUDE.md` e la skill `revisione-settimanale`. Per lavorarci segui il suo `CLAUDE.md`; il resto di questo file non la riguarda.
- `russobet/`: un sito di soli pronostici calcistici. Calcola le probabilità delle partite, le confronta con le quote dei bookmaker per trovare i value bet e offre un assistente AI chiamato "Santo". **Non** accetta scommesse. Commenti nel codice, testi dell'interfaccia, messaggi di commit e README sono in **italiano**: mantieni questa lingua.

## Comandi

Tutti i comandi si lanciano da `russobet/` (Node ≥ 20, ESM, nessuna build per il server).

```bash
npm install
cp .env.example .env                 # senza chiavi l'app parte in modalità demo con dati simulati
npm start                            # http://localhost:3000
npm run dev                          # node --watch
npm test                             # node --test test/*.test.js
node --test --test-name-pattern="verifica dei mercati" test/*.test.js   # un solo test
npm run build:demo                   # dist/russobet-demo.html (pagina unica autonoma)
npm run build:snapshot               # dist/snapshot.json + dist/crests/ dai dati reali in data/db.json
npm run santo:setup                  # una volta, dopo ANTHROPIC_API_KEY: crea agente e ambiente di Santo
```

Dietro un proxy aziendale: `NODE_USE_ENV_PROXY=1 npm start`. Non sono configurati linter né formattatori.

## Architettura

**Due ambienti, una logica condivisa.** La stessa logica gira nel server Node e interamente nel browser (la demo online). Per questo i moduli vanno in coppia:
- I file `*-core.js` (`api-core.js`, `accounts-core.js`, `community-core.js`) contengono solo logica pura, senza Express, filesystem o API di Node. Devono restare così: `scripts/build-demo.mjs` li impacchetta per il browser con esbuild.
- `server.js`, `accounts.js`, `community.js` e `santo/routes.js` montano questa logica su Express e salvano i dati tramite `store.js`.
- `demo-browser.js` crea un `db` in memoria e imposta `globalThis.russobetApi`, che instrada gli stessi URL REST verso la logica condivisa. Poi importa `public/app.js`, che chiama `globalThis.russobetApi` quando esiste e `fetch` altrimenti. Ogni nuovo endpoint va quindi aggiunto in **entrambi** i posti: in `server.js` (o nei suoi moduli di route) e nel router `russobetApi` di `demo-browser.js`.

**Salvataggio dei dati.** `store.js` tiene tutto lo stato in `data/db.json` con salvataggi ritardati (debounce). La struttura è `meta`, `leagues[leagueId]` (info, classifiche, partite, marcatori, infortuni, modello, pronostici), `predictions[matchId]` (pronostici pre-partita congelati per lo storico delle performance) e `ai[matchId]`. Utenti e sessioni stanno in `data/users.json` (`accounts.js`), la community in `data/community.json` (`community.js`). Tutti i `data/*.json` sono esclusi da git. Non c'è un database.

**Percorso dei dati** (`updater.js`, avviato da `startScheduler`):
1. `providers/` (la scelta avviene in `index.js`) carica i campionati da API-Football, football-data.org, `demo` (dati simulati) o `snapshot` (dati reali salvati, usati dalla demo online). Con `DATA_PROVIDER=auto` usa le chiavi presenti. Ogni provider restituisce la stessa struttura normalizzata del campionato. Le richieste HTTP passano da `http.js` (fetch con limite di frequenza).
2. `engine/calibrator.js` riaddestra il modello (`engine/model.js`: Poisson + Dixon-Coles + decadimento temporale, Elo, forma, assenze) quando cambia il numero di partite concluse. Cerca i parametri migliori rigiocando la stagione, e ogni riaddestramento incrementa `model.generation`.
3. `engine/ledger.js` calcola i pronostici, combinando il modello con le probabilità del mercato secondo un peso che `recalibrateMarketBlend` calibra sui pronostici già verificati. Congela inoltre i pronostici prima del calcio d'inizio, li verifica a fine partita (`evaluateMarket` gestisce chiavi di mercato come `1X`, `O2.5`, `GG`, `MG23`) e ricostruisce circa 21 giorni di storico per i campionati nuovi.
4. `odds/` scarica le quote da The Odds API (o quote demo), abbina i nomi delle squadre con `matcher.js` e calcola in `analysis.js` margine, probabilità senza margine, vantaggio e puntate Kelly.

Ci sono due cicli di aggiornamento: uno completo (`REFRESH_MINUTES`) e uno rapido per le partite del giorno (`LIVE_REFRESH_MINUTES`). Le quote si aggiornano a parte (`ODDS_REFRESH_MINUTES`), perché il piano gratuito di The Odds API consente solo 500 richieste al mese.

**AI (SDK Anthropic, modello da `ANTHROPIC_MODEL`):**
- Santo usa **Claude Managed Agents**. `santo/definition.js` contiene il prompt di sistema, i domini di notizie consentiti e i parametri di agente e ambiente. `santo:setup` crea agente e ambiente una sola volta e ne salva gli id in `data/santo.json`; in alternativa li legge da `SANTO_AGENT_ID` / `SANTO_ENVIRONMENT_ID`. Per cambiare il comportamento di Santo aggiorna l'agente esistente, non crearne uno nuovo.
- `santo/agent.js` apre una sessione per ogni conversazione dell'utente, con un tetto di spesa di `SANTO_SESSION_BUDGET_CENTS`. Riceve gli eventi in streaming ed esegue sul server, sul `db`, gli strumenti personalizzati di `santo/tools.js`. La demo chiama direttamente `runSantoTool`, senza AI.
- `ai/analyst.js` scrive l'analisi di ogni partita (ricerca web più ragionamento). Il risultato resta ancorato alle probabilità del modello, entro ±12 punti.

**Interfaccia.** `public/app.js` è una SPA senza dipendenze. Instrada sull'hash dell'indirizzo, oppure su un percorso in memoria nella demo incorporata (`russobetMemoryRouter`). Nella demo i download passano da `window.claude.use("downloads")`.

**Account.** Le password sono salvate come hash scrypt e le sessioni usano un cookie HttpOnly (`rb_session`). La registrazione richiede la conferma della maggiore età. Ogni utente ha un bankroll, un profilo di rischio (che determina la frazione di Kelly) e un limite settimanale facoltativo. `POST /api/refresh` richiede l'header `x-admin-token` quando `ADMIN_TOKEN` è impostato.

## Convenzioni

- Mantieni l'impostazione da gioco responsabile: presenta le probabilità come stime, limita le puntate suggerite (Kelly frazionato, al massimo il 5% del bankroll) e conserva il controllo della maggiore età.
- I test usano `node:test` e girano sul provider demo, quindi non servono chiavi API.
