// Demo autonoma di RussoBet: genera i campionati simulati, addestra il modello e
// serve le API direttamente nel browser, senza server né chiavi.
import { createDemoProvider } from "./providers/demo.js";
import { calibrateLeague } from "./engine/calibrator.js";
import { computeLeaguePredictions, backfillLedger } from "./engine/ledger.js";
import * as core from "./api-core.js";

globalThis.russobetMemoryRouter = true;

const db = {
  meta: { provider: { name: "demo", label: "Demo (dati simulati)" }, lastFullUpdate: null },
  leagues: {},
  predictions: {},
  ai: {},
};

const app = document.getElementById("app");
const say = (html) => { app.innerHTML = `<div class="loader">${html}</div>`; };
const tick = () => new Promise((r) => setTimeout(r, 0));

async function boot() {
  const provider = createDemoProvider();
  const leagues = await provider.listLeagues();
  for (const [i, info] of leagues.entries()) {
    say(`<span class="spinner"></span><br><br>Il modello si sta addestrando sui risultati di <b>${info.name}</b><br><span class="small">${i + 1} di ${leagues.length} campionati · backtest su 648 configurazioni</span>`);
    await tick();
    const data = await provider.loadLeague(info);
    const league = { info, ...data, updatedAt: new Date().toISOString() };
    league.model = calibrateLeague(league, null);
    computeLeaguePredictions(league, db);
    backfillLedger(league, db);
    db.leagues[info.id] = league;
  }
  db.meta.lastFullUpdate = new Date().toISOString();
}

function notFound(what) {
  throw new Error(`${what} non trovato`);
}

globalThis.russobetApi = async (url, opts = {}) => {
  const u = new URL(url, "https://russobet.local");
  const parts = u.pathname.split("/").filter(Boolean).map(decodeURIComponent); // ["api", ...]
  const q = Object.fromEntries(u.searchParams);
  if (opts.method === "POST") {
    throw new Error("L'analista AI (ricerca web su squadre e calciatori con Claude) è attivo nella versione installata con la chiave ANTHROPIC_API_KEY.");
  }
  switch (parts[1]) {
    case "status":
      return {
        app: "RussoBet", provider: db.meta.provider, demo: true, embedded: true, updating: false,
        lastFullUpdate: db.meta.lastFullUpdate, lastLiveUpdate: null, nextUpdate: null, lastError: null,
        leagues: Object.keys(db.leagues).length, aiEnabled: false, aiModel: null,
        bannerText: "<b>Demo online</b> · squadre, calciatori e risultati sono simulati; il motore di calcolo è quello reale e gira nel tuo browser. La versione installata usa i campionati veri e l'analista AI.",
        aiNote: "Nella versione installata, con la chiave Anthropic, questo pannello avvia una ricerca web su squadre e calciatori (infortuni, squalifiche, formazioni, motivazioni) e la incrocia con il modello per un pronostico ragionato. Nella demo online l'analisi AI non è attiva.",
      };
    case "leagues":
      return parts[2] ? core.leagueDetail(db, parts[2]) || notFound("Campionato") : core.listLeagues(db);
    case "predictions":
      return core.listPredictions(db, q);
    case "matches":
      return core.matchDetail(db, parts[2]) || notFound("Partita");
    case "performance":
      return core.performance(db);
    default:
      return notFound("Indirizzo");
  }
};

await boot();
await import("../public/app.js");
