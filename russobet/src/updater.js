// Aggiornamento automatico dei campionati, ricalibrazione del modello,
// generazione dei pronostici e verifica dello storico (pronostici vs risultati).
import * as store from "./store.js";
import { config } from "./config.js";
import { createProvider } from "./providers/index.js";
import { calibrateLeague } from "./engine/calibrator.js";
import { isFinished } from "./engine/model.js";
import { computeLeaguePredictions as computeLeaguePredictionsPure, backfillLedger } from "./engine/ledger.js";
export { evaluateMarket } from "./engine/ledger.js";

let provider = null;
export const getProvider = () => (provider ||= createProvider());

const log = (...a) => console.log(new Date().toISOString(), "[updater]", ...a);

export const computeLeaguePredictions = (league) => computeLeaguePredictionsPure(league, store.get());

async function updateLeague(info) {
  const db = store.get();
  const data = await getProvider().loadLeague(info);
  const prev = db.leagues[info.id];
  const league = { ...prev, info, ...data, updatedAt: new Date().toISOString() };
  const finishedNow = data.matches.filter(isFinished).length;
  if (!prev?.model || prev.model.trainedOn !== finishedNow) {
    league.model = calibrateLeague(league, prev?.model);
  }
  computeLeaguePredictions(league);
  if (!prev) backfillLedger(league, db);
  db.leagues[info.id] = league;
  store.save();
}

export async function refreshAll() {
  const db = store.get();
  if (db.meta.updating) return { skipped: true };
  db.meta.updating = true;
  db.meta.lastError = null;
  const p = getProvider();
  db.meta.provider = { name: p.name, label: p.label };
  try {
    log(`aggiornamento completo con ${p.label}`);
    const leagues = await p.listLeagues();
    if (p.name === "demo") {
      for (const id of Object.keys(db.leagues)) if (!id.startsWith("demo-")) delete db.leagues[id];
    }
    db.meta.progress = { done: 0, total: leagues.length };
    const failures = [];
    for (const info of leagues) {
      try {
        await updateLeague(info);
      } catch (err) {
        log(`errore su ${info.name}: ${err.message}`);
        failures.push(err.message);
      }
      db.meta.progress.done++;
    }
    if (leagues.length && failures.length === leagues.length) {
      db.meta.lastError = /do not have access to this season/i.test(failures[0])
        ? "il piano gratuito di API-Football non include la stagione in corso: serve un piano a pagamento oppure una chiave football-data.org (FOOTBALL_DATA_KEY)."
        : failures[0];
    } else if (!leagues.length) {
      db.meta.lastError = "nessun campionato disponibile dalla fonte dati: controlla la chiave e l'elenco LEAGUES.";
    }
    db.meta.lastFullUpdate = new Date().toISOString();
    log(`completato: ${leagues.length} campionati`);
  } catch (err) {
    db.meta.lastError = err.message;
    log("aggiornamento fallito:", err.message);
  } finally {
    db.meta.updating = false;
    db.meta.progress = null;
    store.save();
  }
  return { ok: true };
}

export async function refreshLive() {
  const db = store.get();
  if (db.meta.updating) return;
  const leagues = Object.values(db.leagues).map((l) => l.info);
  if (!leagues.length) return;
  try {
    const today = new Date().toISOString().slice(0, 10);
    const fixtures = await getProvider().loadDay(today, leagues);
    const touched = new Set();
    for (const f of fixtures) {
      const league = db.leagues[f.leagueId];
      if (!league) continue;
      const i = league.matches.findIndex((m) => m.id === f.id);
      if (i >= 0) league.matches[i] = f; else league.matches.push(f);
      touched.add(league);
    }
    for (const league of touched) {
      const finishedNow = league.matches.filter(isFinished).length;
      if (league.model?.trainedOn !== finishedNow) league.model = calibrateLeague(league, league.model);
      computeLeaguePredictions(league);
    }
    db.meta.lastLiveUpdate = new Date().toISOString();
    store.save();
  } catch (err) {
    log("aggiornamento live fallito:", err.message);
  }
}

export function startScheduler() {
  const db = store.get();
  const full = config.refreshMinutes * 60e3;
  const scheduleNext = () => {
    db.meta.nextUpdate = new Date(Date.now() + full).toISOString();
  };
  const last = db.meta.lastFullUpdate ? Date.parse(db.meta.lastFullUpdate) : 0;
  const providerChanged = db.meta.provider?.name !== getProvider().name;
  if (providerChanged || Date.now() - last > full || !Object.keys(db.leagues).length) {
    refreshAll().then(scheduleNext);
  } else {
    // Dati recenti: si ricalcolano solo i pronostici (es. dopo un riavvio).
    for (const l of Object.values(db.leagues)) computeLeaguePredictions(l);
    store.save();
    scheduleNext();
  }
  setInterval(() => refreshAll().then(scheduleNext), full).unref();
  setInterval(refreshLive, config.liveRefreshMinutes * 60e3).unref();
}
