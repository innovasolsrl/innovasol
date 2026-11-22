// Pronostici di un campionato e storico verificato (pronostico congelato vs risultato).
// Modulo puro: funziona sia nel server Node sia nel browser (demo).
import { buildContext, predictMatch, isFinished, DEFAULT_PARAMS } from "./model.js";

const HORIZON_DAYS = 14;

export function computeLeaguePredictions(league, db, now = Date.now()) {
  const params = league.model?.params || DEFAULT_PARAMS;
  const ctx = buildContext(league, params, now);
  const until = now + HORIZON_DAYS * 864e5;
  const predictions = {};
  for (const m of league.matches) {
    const t = Date.parse(m.date);
    if (m.status !== "NS" || t < now - 3 * 3600e3 || t > until) continue;
    predictions[m.id] = predictMatch(m, ctx);
  }
  league.predictions = predictions;
  for (const [id, p] of Object.entries(predictions)) {
    if (db.predictions[id]?.settled) continue;
    freeze(db, league, league.matches.find((x) => x.id === id), p, db.ai[id]);
  }
  settle(league, db);
}

function freeze(db, league, m, p, ai, extra = {}) {
  db.predictions[m.id] = {
    matchId: m.id,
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
    ai: ai ? { probabilities: ai.probabilities, pick: ai.pick } : null,
    frozenAt: new Date().toISOString(),
    ...extra,
  };
}

export function settle(league, db) {
  for (const m of league.matches) {
    const entry = db.predictions[m.id];
    if (!entry || entry.settled || !isFinished(m)) continue;
    const h = m.goals.home, a = m.goals.away;
    const res = h > a ? "1" : h === a ? "X" : "2";
    const top = Object.entries(entry.probabilities).reduce((x, y) => (y[1] > x[1] ? y : x))[0];
    Object.assign(entry, {
      settled: true,
      score: `${h}-${a}`,
      result: res,
      hit1x2: { home: "1", draw: "X", away: "2" }[top] === res,
      hitMain: evaluateMarket(entry.mainPick.key, h, a),
      hitBest: evaluateMarket(entry.bestBet.key, h, a),
      hitOver25: (entry.over25 > 50) === h + a > 2,
      hitBtts: (entry.btts > 50) === (h > 0 && a > 0),
      hitAi: entry.ai ? evaluateMarket(entry.ai.pick.market, h, a) : null,
    });
  }
}

/**
 * Verifica retroattiva: per le partite giocate negli ultimi `days` giorni calcola il
 * pronostico usando SOLO le partite precedenti a quel giorno, poi lo confronta col risultato.
 * Serve a popolare subito lo storico quando un campionato viene aggiunto.
 */
export function backfillLedger(league, db, { days = 21, now = Date.now() } = {}) {
  const params = league.model?.params || DEFAULT_PARAMS;
  const recent = league.matches.filter((m) => isFinished(m) && Date.parse(m.date) > now - days * 864e5 && !db.predictions[m.id]);
  const byDay = new Map();
  for (const m of recent) {
    const d = m.date.slice(0, 10);
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(m);
  }
  for (const [d, ms] of byDay) {
    const ref = Date.parse(d + "T00:00:00Z");
    const past = { ...league, matches: league.matches.filter((m) => isFinished(m) && Date.parse(m.date) < ref), injuries: [] };
    if (past.matches.length < 10) continue;
    const ctx = buildContext(past, params, ref);
    for (const m of ms) freeze(db, league, m, predictMatch(m, ctx), null, { backfilled: true });
  }
  settle(league, db);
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
