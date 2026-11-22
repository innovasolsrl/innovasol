// Logica delle API REST, indipendente da Express: la usano il server Node e la demo nel browser.
import { isFinished } from "./engine/model.js";

// Partita di cartello dei prossimi 7 giorni: quella tra le squadre meglio piazzate.
function featuredMatch(l) {
  const rank = new Map((l.standings?.[0] || []).map((r) => [r.team.id, r.rank]));
  const until = Date.now() + 7 * 864e5;
  let best = null;
  for (const [id, p] of Object.entries(l.predictions || {})) {
    const m = l.matches.find((x) => x.id === id);
    if (!m || Date.parse(m.date) > until) continue;
    const score = (rank.get(m.home.id) ?? 30) + (rank.get(m.away.id) ?? 30);
    if (!best || score < best.score) best = { score, m, p };
  }
  if (!best) return null;
  const { m, p } = best;
  return { id: m.id, date: m.date, home: m.home, away: m.away, probabilities: p.probabilities, mainPick: p.mainPick, topValue: p.odds?.topValue ? { key: p.odds.topValue.key, odds: p.odds.topValue.best, edge: p.odds.topValue.edge } : null };
}

const leagueSummary = (l) => ({
  ...l.info,
  leader: l.standings?.[0]?.[0] ? { team: l.standings[0][0].team, points: l.standings[0][0].points, played: l.standings[0][0].played } : null,
  featured: featuredMatch(l),
  teams: (l.standings?.[0] || []).length,
  played: l.matches.filter(isFinished).length,
  total: l.matches.length,
  upcoming: Object.keys(l.predictions || {}).length,
  model: l.model ? { generation: l.model.generation, metrics: l.model.metrics, calibratedAt: l.model.calibratedAt } : null,
  updatedAt: l.updatedAt,
});

export function findMatch(db, id) {
  for (const l of Object.values(db.leagues)) {
    const m = l.matches.find((x) => x.id === id);
    if (m) return { league: l, match: m };
  }
  return null;
}

function oddsSummary(p) {
  const o = p?.odds;
  if (!o) return null;
  const pick = (k) => {
    const r = o.rows.find((x) => x.key === k);
    return r ? { odds: r.best, bookmaker: r.bestBookmaker, edge: r.edge, value: r.value, movement: r.movement, prob: r.probability } : null;
  };
  return {
    "1": pick("1"), X: pick("X"), "2": pick("2"), "O2.5": pick("O2.5"), "U2.5": pick("U2.5"),
    topValue: o.topValue ? { key: o.topValue.key, label: o.topValue.label, odds: o.topValue.best, edge: o.topValue.edge, stakePct: o.topValue.stakePct, bookmaker: o.topValue.bestBookmaker } : null,
    valueCount: o.valueBets.length,
  };
}

function matchCard(db, l, m) {
  const p = l.predictions?.[m.id];
  const ledger = db.predictions[m.id];
  const ai = db.ai[m.id];
  return {
    ...m,
    league: { id: l.info.id, name: l.info.name, country: l.info.country, logo: l.info.logo, flag: l.info.flag, flagEmoji: l.info.flagEmoji },
    prediction: p
      ? { probabilities: p.probabilities, mainPick: p.mainPick, bestBet: p.bestBet, confidence: p.confidence, expectedGoals: p.expectedGoals,
          over25: p.markets.find((x) => x.key === "O2.5").probability, btts: p.markets.find((x) => x.key === "GG").probability }
      : ledger
        ? { probabilities: ledger.probabilities, mainPick: ledger.mainPick, bestBet: ledger.bestBet, confidence: ledger.confidence, over25: ledger.over25, btts: ledger.btts }
        : null,
    odds: oddsSummary(p),
    outcome: ledger?.settled ? { hit1x2: ledger.hit1x2, hitMain: ledger.hitMain, hitBest: ledger.hitBest, backfilled: Boolean(ledger.backfilled), value: ledger.value || null } : null,
    ai: ai ? { probabilities: ai.probabilities, pick: ai.pick, risk: ai.risk } : null,
  };
}

export function listLeagues(db) {
  return Object.values(db.leagues).map(leagueSummary).sort((a, b) => a.country.localeCompare(b.country) || a.name.localeCompare(b.name));
}

export function leagueDetail(db, id) {
  const l = db.leagues[id];
  if (!l) return null;
  const now = Date.now();
  const upcoming = l.matches.filter((m) => m.status !== "FT" && m.status !== "CANC" && Date.parse(m.date) > now - 3 * 3600e3)
    .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 40).map((m) => matchCard(db, l, m));
  const results = l.matches.filter(isFinished).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40).map((m) => matchCard(db, l, m));
  return { ...leagueSummary(l), standings: l.standings, scorers: l.scorers?.slice(0, 25) || [], assists: l.assists?.slice(0, 15) || [], injuries: l.injuries || [], modelDetail: l.model, upcoming, results };
}

export function listPredictions(db, query = {}) {
  const days = Math.min(14, Math.max(1, Number(query.days) || 3));
  const from = query.date ? Date.parse(query.date + "T00:00:00") : Date.now() - 2 * 3600e3;
  const to = query.date ? from + 864e5 : Date.now() + days * 864e5;
  const minConf = Number(query.minConfidence) || 0;
  const out = [];
  for (const l of Object.values(db.leagues)) {
    for (const m of l.matches) {
      const t = Date.parse(m.date);
      if (t < from || t > to || m.status === "CANC") continue;
      const card = matchCard(db, l, m);
      if (!card.prediction || card.prediction.confidence < minConf) continue;
      out.push(card);
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Value bet delle prossime partite, ordinati per vantaggio del modello sulla quota. */
export function listValueBets(db, query = {}) {
  const days = Math.min(14, Math.max(1, Number(query.days) || 7));
  const minEdge = Number(query.minEdge) || 0;
  const to = Date.now() + days * 864e5;
  const out = [];
  for (const l of Object.values(db.leagues)) {
    for (const [id, p] of Object.entries(l.predictions || {})) {
      const m = l.matches.find((x) => x.id === id);
      if (!m || !p.odds || Date.parse(m.date) > to) continue;
      for (const v of p.odds.valueBets) {
        if (v.edge < minEdge) continue;
        out.push({ match: matchCard(db, l, m), bet: v, confidence: p.confidence });
      }
    }
  }
  return out.sort((a, b) => b.bet.edge - a.bet.edge);
}

export function h2hOf(l, m) {
  const ids = [m.home.id, m.away.id];
  return l.matches.filter((x) => isFinished(x) && ids.includes(x.home.id) && ids.includes(x.away.id));
}

export function matchDetail(db, id) {
  const found = findMatch(db, id);
  if (!found) return null;
  const { league: l, match: m } = found;
  const teamIds = [m.home.id, m.away.id];
  const recent = (tid) => l.matches.filter((x) => isFinished(x) && (x.home.id === tid || x.away.id === tid))
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const rows = (l.standings || []).flat();
  return {
    ...matchCard(db, l, m),
    fullPrediction: l.predictions?.[m.id] || null,
    ledger: db.predictions[m.id] || null,
    aiAnalysis: db.ai[m.id] || null,
    standings: { home: rows.find((r) => r.team.id === m.home.id) || null, away: rows.find((r) => r.team.id === m.away.id) || null, size: (l.standings?.[0] || []).length },
    h2h: h2hOf(l, m),
    recent: { home: recent(m.home.id), away: recent(m.away.id) },
    players: {
      home: (l.scorers || []).filter((p) => p.team.id === m.home.id).slice(0, 5),
      away: (l.scorers || []).filter((p) => p.team.id === m.away.id).slice(0, 5),
    },
    injuries: (l.injuries || []).filter((i) => teamIds.includes(i.team.id) && (!i.matchId || i.matchId === m.id)),
  };
}

export function performance(db) {
  const all = Object.values(db.predictions).filter((p) => p.settled);
  const rate = (arr, key) => {
    const v = arr.filter((p) => p[key] !== null && p[key] !== undefined);
    const hits = v.filter((p) => p[key]).length;
    return v.length ? { hits, total: v.length, rate: Math.round((hits / v.length) * 1000) / 10 } : null;
  };
  const byLeague = {};
  for (const p of all) (byLeague[p.leagueId] ||= []).push(p);
  const money = (arr, get) => {
    const bets = arr.map(get).filter(Boolean);
    if (!bets.length) return null;
    const profit = bets.reduce((s, b) => s + b.profit, 0);
    const wins = bets.filter((b) => b.profit > 0).length;
    return { bets: bets.length, wins, rate: Math.round((wins / bets.length) * 1000) / 10, profit: Math.round(profit * 100) / 100,
      roi: Math.round((profit / bets.length) * 1000) / 10, avgOdds: Math.round((bets.reduce((s, b) => s + b.odds, 0) / bets.length) * 100) / 100 };
  };
  return {
    valueBets: money(all, (p) => (p.value && p.value.profit != null ? p.value : null)),
    mainPickMoney: money(all, (p) => (p.mainOdds && p.mainProfit != null ? { profit: p.mainProfit, odds: p.mainOdds } : null)),
    settled: all.length,
    backfilled: all.filter((p) => p.backfilled).length,
    pending: Object.values(db.predictions).filter((p) => !p.settled).length,
    main: rate(all, "hitMain"),
    best: rate(all, "hitBest"),
    oneXTwo: rate(all, "hit1x2"),
    over25: rate(all, "hitOver25"),
    btts: rate(all, "hitBtts"),
    ai: rate(all, "hitAi"),
    byConfidence: [[0, 50], [50, 65], [65, 101]].map(([lo, hi]) => ({
      range: `${lo}-${Math.min(hi, 100)}`, ...rate(all.filter((p) => p.confidence >= lo && p.confidence < hi), "hitMain"),
    })),
    byLeague: Object.entries(byLeague).map(([id, arr]) => ({ id, name: db.leagues[id]?.info.name || id, ...rate(arr, "hitMain") }))
      .sort((a, b) => (b.total || 0) - (a.total || 0)),
    recent: [...all].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30),
    models: Object.values(db.leagues).filter((l) => l.model?.metrics).map((l) => ({ id: l.info.id, name: l.info.name, country: l.info.country, generation: l.model.generation, ...l.model.metrics })),
  };
}
