// Aggiornamento automatico dei campionati, ricalibrazione del modello,
// generazione dei pronostici e verifica dello storico (pronostici vs risultati).
import * as store from "./store.js";
import { config } from "./config.js";
import { createProvider } from "./providers/index.js";
import { calibrateLeague } from "./engine/calibrator.js";
import { buildContext, predictMatch, isFinished, DEFAULT_PARAMS } from "./engine/model.js";

let provider = null;
export const getProvider = () => (provider ||= createProvider());

const HORIZON_DAYS = 14;
const log = (...a) => console.log(new Date().toISOString(), "[updater]", ...a);

export function computeLeaguePredictions(league) {
  const params = league.model?.params || DEFAULT_PARAMS;
  const ctx = buildContext(league, params);
  const now = Date.now();
  const until = now + HORIZON_DAYS * 864e5;
  const predictions = {};
  for (const m of league.matches) {
    const t = Date.parse(m.date);
    if (m.status !== "NS" || t < now - 3 * 3600e3 || t > until) continue;
    predictions[m.id] = predictMatch(m, ctx);
  }
  league.predictions = predictions;
  freezeAndSettle(league);
}

// Il pronostico viene "congelato" fino al calcio d'inizio, poi confrontato con il risultato reale.
function freezeAndSettle(league) {
  const db = store.get();
  for (const [id, p] of Object.entries(league.predictions)) {
    const prev = db.predictions[id];
    if (prev?.settled) continue;
    const m = league.matches.find((x) => x.id === id);
    db.predictions[id] = {
      matchId: id,
      leagueId: league.info.id,
      date: m.date,
      home: m.home.name,
      away: m.away.name,
      probabilities: p.probabilities,
      mainPick: p.mainPick,
      bestBet: p.bestBet,
      over25: p.markets.find((x) => x.key === "O2.5").probability,
      btts: p.markets.find((x) => x.key === "GG").probability,
      confidence: p.confidence,
      ai: db.ai[id] ? { probabilities: db.ai[id].probabilities, pick: db.ai[id].pick } : null,
      frozenAt: new Date().toISOString(),
    };
  }
  for (const m of league.matches) {
    const entry = db.predictions[m.id];
    if (!entry || entry.settled || !isFinished(m)) continue;
    const h = m.goals.home, a = m.goals.away;
    const res = h > a ? "1" : h === a ? "X" : "2";
    const hit = (key) => evaluateMarket(key, h, a);
    const top = Object.entries(entry.probabilities).reduce((x, y) => (y[1] > x[1] ? y : x))[0];
    Object.assign(entry, {
      settled: true,
      score: `${h}-${a}`,
      result: res,
      hit1x2: { home: "1", draw: "X", away: "2" }[top] === res,
      hitMain: hit(entry.mainPick.key),
      hitBest: hit(entry.bestBet.key),
      hitOver25: (entry.over25 > 50) === h + a > 2,
      hitBtts: (entry.btts > 50) === (h > 0 && a > 0),
      hitAi: entry.ai ? hit(entry.ai.pick.market) : null,
    });
  }
}

export function evaluateMarket(key, h, a) {
  const g = h + a;
  switch (key) {
    case "1": return h > a;
    case "X": return h === a;
    case "2": return h < a;
    case "1X": return h >= a;
    case "X2": return h <= a;
    case "12": return h !== a;
    case "O1.5": return g > 1;
    case "U1.5": return g < 2;
    case "O2.5": return g > 2;
    case "U2.5": return g < 3;
    case "O3.5": return g > 3;
    case "U3.5": return g < 4;
    case "GG": return h > 0 && a > 0;
    case "NG": return h === 0 || a === 0;
    case "MG01": return g <= 1;
    case "MG23": return g >= 2 && g <= 3;
    case "MG4+": return g >= 4;
    default: return null;
  }
}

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
    for (const info of leagues) {
      try {
        await updateLeague(info);
      } catch (err) {
        log(`errore su ${info.name}: ${err.message}`);
      }
      db.meta.progress.done++;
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
