# RussoBet ⚽ — Pronostici calcio professionali con AI

RussoBet calcola le **percentuali di vincita** delle partite dei campionati europei e del mondo (tutte le serie),
partendo da classifiche, partite giocate, forma delle squadre e rendimento dei calciatori.
I dati si **aggiornano automaticamente** e il modello si **ri-addestra da solo** ad ogni aggiornamento.

## Come funziona

| Livello | Cosa fa |
|---|---|
| **Fonte dati** | API-Football (1000+ campionati, tutte le serie, marcatori, assist, infortuni) oppure football-data.org. Senza chiavi parte in *modalità demo* con dati simulati. |
| **Modello statistico** | Poisson bivariato con correzione **Dixon-Coles** e decadimento temporale + rating **Elo** con margine gol + **forma** (ultime 5) + **fattore giocatori** (assenza di marcatori/assistman pesata sulla loro quota di gol della squadra). |
| **AI auto-generativa** | Ad ogni aggiornamento il motore rigioca la stagione partita per partita (backtest walk-forward, senza "vedere il futuro"), prova 648 configurazioni e adotta quella con log-loss minima. Ogni ricalibrazione crea una nuova *generazione* del modello, con precisione misurata. |
| **Analista AI (Claude)** | Su richiesta (o automaticamente sulle partite migliori) Claude fa una **ricerca web** aggiornata su squadre e calciatori (infortuni, squalifiche, formazioni, motivazioni), la incrocia con il modello e restituisce probabilità corrette (max ±12 punti dal modello), fattori chiave, giocatori da seguire e il pronostico. |
| **Verifica** | Ogni pronostico viene congelato prima del calcio d'inizio e confrontato col risultato reale: la pagina *Performance* mostra le percentuali di successo. |

Mercati calcolati per ogni partita: 1X2, doppia chance, Under/Over 1.5-2.5-3.5, Goal/NoGoal, Multigol,
risultati esatti (mappa 6×6), gol attesi, quota equa (1/probabilità) e indice di affidabilità 0-100.

## Avvio rapido

```bash
cd russobet
npm install
cp .env.example .env      # inserisci le chiavi (facoltative: senza chiavi parte la demo)
npm start                 # http://localhost:3000
```

Requisiti: Node.js 20 o superiore.

### Chiavi
- **API_FOOTBALL_KEY** – consigliata. Il piano gratuito ha 100 richieste/giorno: ogni campionato usa ~5 richieste
  per aggiornamento, quindi con il piano gratuito limita `LEAGUES` a pochi campionati e porta `REFRESH_MINUTES` a 720+.
  Con un piano a pagamento puoi seguire l'elenco completo o `TRACK_ALL_LEAGUES=true`.
- **FOOTBALL_DATA_KEY** – alternativa gratuita (Serie A, Premier, Liga, Bundesliga, Ligue 1, Eredivisie, Portogallo, Championship, Brasile, Champions, Europei, Mondiali).
- **ANTHROPIC_API_KEY** – attiva l'analista AI. Ogni analisi esegue una ricerca web e un'analisi con Claude
  (costo per chiamata; le analisi restano in cache 6 ore).

## API REST

| Metodo | Endpoint | Descrizione |
|---|---|---|
| GET | `/api/status` | Fonte dati, stato aggiornamento, AI |
| GET | `/api/leagues` | Campionati con metriche del modello |
| GET | `/api/leagues/:id` | Classifica, marcatori, assist, pronostici, risultati, modello |
| GET | `/api/predictions?days=3&minConfidence=50` | Pronostici delle prossime partite |
| GET | `/api/matches/:id` | Dettaglio partita con tutti i mercati e fattori |
| POST | `/api/matches/:id/ai` | Analisi AI (aggiungi `?force=1` per rigenerarla) |
| GET | `/api/performance` | Storico pronostici verificati e precisione dei modelli |
| POST | `/api/refresh` | Aggiornamento manuale (header `x-admin-token` se `ADMIN_TOKEN` è impostato) |

## Struttura

```
src/
  server.js            API + interfaccia web
  updater.js           aggiornamento automatico, pronostici, verifica risultati
  engine/model.js      Poisson Dixon-Coles, Elo, forma, assenze, mercati
  engine/calibrator.js auto-calibrazione (backtest walk-forward)
  ai/analyst.js        analista Claude (ricerca web + output strutturato)
  providers/           API-Football, football-data.org, demo
public/                interfaccia web (HTML/CSS/JS)
test/                  test del motore (npm test)
```

## Avvertenze
Le percentuali sono stime statistiche, non garanzie. Il gioco è vietato ai minori di 18 anni e può causare dipendenza: gioca responsabilmente.
