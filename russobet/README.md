# RussoBet ⚽ — Pronostici calcio professionali con AI

RussoBet funziona come un'app di scommesse, ma **solo per i pronostici**: non accetta puntate.
Calcola le **percentuali di vincita** delle partite dei campionati europei e del mondo, le confronta con le
**quote aggiornate dei bookmaker** per trovare i **value bet**, e affianca ogni cliente con **Santo**,
l'esperto di pronostici basato sull'intelligenza artificiale.

## Funzioni

| Area | Cosa fa |
|---|---|
| **Dati** | API-Football (1000+ campionati, tutte le serie) o football-data.org (12 competizioni, gratis). Aggiornamento automatico. Senza chiavi parte la *demo* con dati simulati. |
| **Modello statistico** | Poisson con correzione Dixon-Coles e decadimento temporale + Elo + forma + assenze di marcatori e assistman. Mercati: 1X2, doppia chance, Under/Over, Goal/NoGoal, Multigol, risultato esatto. |
| **Auto-calibrazione** | A ogni aggiornamento il modello rigioca la stagione partita per partita e prova 648 configurazioni, tenendo la più precisa ("generazioni" del modello). |
| **Quote** | The Odds API: miglior quota e bookmaker, quota media, margine, probabilità di mercato senza margine, movimento rispetto all'apertura. |
| **Value bet** | Probabilità RussoBet = modello + mercato, con il peso del mercato calibrato automaticamente sui pronostici verificati. Vantaggio, puntata suggerita (Kelly frazionato, max 5% del bankroll), segnalazione delle quote anomale. |
| **Schedina** | Tocca una quota per costruire singole e multiple: quota totale, probabilità reale, valore atteso, vincita potenziale. Si salva nel profilo. |
| **Account** | Registrazione con conferma di maggiore età, password cifrate (scrypt), sessioni sicure, bankroll, profilo di rischio, limite settimanale, storico schedine. |
| **Santo** | Assistente AI (Claude Managed Agents) per i clienti registrati: legge pronostici, quote, value bet, classifiche e marcatori di RussoBet, cerca notizie su siti sportivi affidabili, propone e salva schedine. Ogni conversazione ha un tetto di spesa. |
| **Analisi di Santo** | Per ogni partita: ricerca web aggiornata su squadre e calciatori e pronostico ragionato, ancorato al modello (max ±12 punti). |
| **Performance** | Ogni pronostico viene congelato prima del calcio d'inizio e verificato a fine partita: percentuali vinte, ROI dei value bet e del pronostico principale. |

## Avvio

```bash
cd russobet
npm install
cp .env.example .env      # inserisci le chiavi
npm start                 # http://localhost:3000
```

Requisiti: Node.js 20 o superiore. Dietro un proxy aziendale avvia con `NODE_USE_ENV_PROXY=1 npm start`.

### Chiavi
| Chiave | Serve per | Note |
|---|---|---|
| `FOOTBALL_DATA_KEY` | Campionati, classifiche, marcatori | Gratis, stagione in corso, 12 competizioni. Imposta `DATA_PROVIDER=football-data`. |
| `API_FOOTBALL_KEY` | Tutte le serie, infortuni | Il piano gratuito **non** include la stagione in corso: serve un piano a pagamento. |
| `ODDS_API_KEY` | Quote dei bookmaker | Piano gratuito 500 richieste/mese: con 12 campionati e 1 regione, aggiorna ogni 12-24 ore (`ODDS_REFRESH_MINUTES`). |
| `ANTHROPIC_API_KEY` | Santo e le sue analisi | Dopo averla inserita esegui **una volta** `npm run santo:setup` (crea l'agente Santo e salva gli id in `data/santo.json`). |

### Costi dell'AI
Santo gira su Claude Managed Agents: oltre ai token si paga il tempo di sessione, e le conversazioni restano
salvate da Anthropic finché non vengono eliminate. Ogni conversazione ha un tetto di spesa
(`SANTO_SESSION_BUDGET_CENTS`, predefinito 2 $): raggiunto il tetto, il cliente apre una nuova chat.

## Demo online
`npm run build:demo` crea `dist/russobet-demo.html`: un'unica pagina con motore, dati e quote simulati,
account e schedine salvati nel browser, e Santo in modalità dimostrativa (senza AI).

## API REST principali

| Metodo | Endpoint | Descrizione |
|---|---|---|
| GET | `/api/predictions?days=3` | Pronostici con quote e value bet |
| GET | `/api/value-bets?days=7&minEdge=5` | Value bet ordinati per vantaggio |
| GET | `/api/matches/:id` | Partita: mercati, quote, valore, fattori |
| GET | `/api/leagues`, `/api/leagues/:id` | Campionati, classifica, marcatori, modello |
| GET | `/api/performance` | Storico verificato e ROI |
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` | Account |
| GET/PUT | `/api/me`, `/api/me/settings` | Profilo |
| GET/POST/DELETE | `/api/me/slips` | Schedine |
| GET/POST | `/api/santo`, `/api/santo/chat` | Conversazioni con Santo |
| POST | `/api/matches/:id/ai` | Analisi di Santo sulla partita |
| POST | `/api/refresh` (`?only=odds`) | Aggiornamento manuale (header `x-admin-token` se `ADMIN_TOKEN` è impostato) |

## Struttura

```
src/
  server.js              API e interfaccia
  updater.js             aggiornamento automatico di dati e quote
  engine/                modello, auto-calibrazione, storico verificato
  odds/                  The Odds API, abbinamento squadre, analisi delle quote
  accounts*.js           account, sessioni, schedine
  santo/                 Santo: definizione, strumenti, sessioni, API
  ai/analyst.js          analisi di Santo sulla singola partita
  providers/             API-Football, football-data.org, demo
public/                  interfaccia web
scripts/                 build della demo, setup di Santo
test/                    test (npm test)
```

## Gioco responsabile
RussoBet fornisce pronostici e analisi, non accetta scommesse. Le percentuali sono stime, non garanzie.
Il servizio è riservato ai maggiorenni. In Italia: Telefono Verde Nazionale per le problematiche legate al gioco d'azzardo, 800 558 822.
