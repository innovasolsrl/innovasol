// Analisi delle quote: miglior quota, media, probabilità implicita senza margine,
// margine del bookmaker, vantaggio (edge) del modello, puntata Kelly e movimento quote.

export const ODDS_MARKETS = ["1", "X", "2", "O1.5", "U1.5", "O2.5", "U2.5", "O3.5", "U3.5", "GG", "NG"];
const GROUPS = [["1", "X", "2"], ["O1.5", "U1.5"], ["O2.5", "U2.5"], ["O3.5", "U3.5"], ["GG", "NG"]];
export const MARKET_LABEL = {
  "1": "1", X: "X", "2": "2", "O1.5": "Over 1.5", "U1.5": "Under 1.5", "O2.5": "Over 2.5", "U2.5": "Under 2.5",
  "O3.5": "Over 3.5", "U3.5": "Under 3.5", GG: "Goal", NG: "No Goal",
};

const r2 = (x) => Math.round(x * 100) / 100;
const r1 = (x) => Math.round(x * 10) / 10;

/** Riassume le quote di più bookmaker per ogni mercato. */
export function summariseOdds(entry) {
  const out = {};
  for (const key of ODDS_MARKETS) {
    const prices = entry.bookmakers.filter((b) => b.markets[key] > 1).map((b) => ({ odds: b.markets[key], bookmaker: b.title }));
    if (!prices.length) continue;
    const best = prices.reduce((a, c) => (c.odds > a.odds ? c : a));
    const avg = prices.reduce((s, p) => s + p.odds, 0) / prices.length;
    out[key] = { best: best.odds, bestBookmaker: best.bookmaker, avg: r2(avg), books: prices.length };
  }
  // Probabilità "di mercato" senza margine (normalizzazione delle quote medie) e margine medio.
  const groups = [];
  for (const g of GROUPS) {
    if (!g.every((k) => out[k])) continue;
    const inv = g.map((k) => 1 / out[k].avg);
    const sum = inv.reduce((a, b) => a + b, 0);
    g.forEach((k, i) => (out[k].marketProbability = r1((inv[i] / sum) * 100)));
    groups.push({ markets: g, margin: r1((sum - 1) * 100) });
  }
  return { markets: out, groups };
}

/** Confronta il pronostico del modello con le quote: value bet e puntata suggerita. */
// Probabilità finale = (1 - w) * modello + w * mercato senza margine.
// Il peso w del mercato è calibrato automaticamente sui pronostici verificati (vedi calibrateMarketWeight).
export const DEFAULT_MARKET_WEIGHT = 0.5;
const MAX_CREDIBLE_EDGE = 0.3;

export function analyseOdds(entry, prediction, { opening, edgeMin = 0.04, kellyFraction = 0.25, marketWeight = DEFAULT_MARKET_WEIGHT } = {}) {
  if (!entry || !prediction) return null;
  const { markets, groups } = summariseOdds(entry);
  const modelP = Object.fromEntries(prediction.markets.map((m) => [m.key, m.probability / 100]));
  const rows = [];
  for (const [key, m] of Object.entries(markets)) {
    const pm = modelP[key];
    if (pm == null) continue;
    const pk = m.marketProbability != null ? m.marketProbability / 100 : null;
    const p = pk == null ? pm : (1 - marketWeight) * pm + marketWeight * pk;
    const edge = p * m.best - 1;
    const kelly = edge > 0 ? edge / (m.best - 1) : 0;
    const open = opening?.[key];
    rows.push({
      key,
      label: MARKET_LABEL[key],
      best: m.best,
      bestBookmaker: m.bestBookmaker,
      avg: m.avg,
      books: m.books,
      modelProbability: r1(pm * 100),
      probability: r1(p * 100),
      impliedProbability: r1(100 / m.best),
      marketProbability: m.marketProbability ?? null,
      fairOdds: r2(1 / p),
      edge: r1(edge * 100),
      stakePct: r1(Math.min(0.05, kelly * kellyFraction) * 100),
      opening: open ?? null,
      movement: open ? r1(((m.avg - open) / open) * 100) : null,
      value: edge >= edgeMin && edge <= MAX_CREDIBLE_EDGE && p >= 0.2,
      anomaly: edge > MAX_CREDIBLE_EDGE,
    });
  }
  const values = rows.filter((r) => r.value).sort((a, b) => b.edge - a.edge);
  return {
    updatedAt: entry.updatedAt,
    bookmakers: entry.bookmakers.map((b) => ({ title: b.title, lastUpdate: b.lastUpdate, markets: b.markets })),
    margins: groups,
    marketWeight,
    market1x2: markets["1"]?.marketProbability != null && markets.X && markets["2"]
      ? { home: markets["1"].marketProbability, draw: markets.X.marketProbability, away: markets["2"].marketProbability } : null,
    rows,
    valueBets: values,
    topValue: values[0] || null,
  };
}

/** Quote medie correnti, usate come "apertura" alla prima rilevazione. */
export function averageOdds(entry) {
  const { markets } = summariseOdds(entry);
  return Object.fromEntries(Object.entries(markets).map(([k, v]) => [k, v.avg]));
}

/**
 * Auto-calibrazione del peso del mercato: sui pronostici già verificati confronta
 * modello, mercato e loro combinazioni, e sceglie il peso con log-loss minima sull'esito 1X2.
 */
export function calibrateMarketWeight(entries, minSamples = 40) {
  const data = entries.filter((e) => e.settled && e.market1x2 && e.result);
  if (data.length < minSamples) return { weight: DEFAULT_MARKET_WEIGHT, samples: data.length, calibrated: false };
  const key = { "1": "home", X: "draw", "2": "away" };
  const ll = (w) => -data.reduce((s, e) => {
    const k = key[e.result];
    const p = (1 - w) * e.probabilities[k] / 100 + w * e.market1x2[k] / 100;
    return s + Math.log(Math.max(1e-9, p));
  }, 0) / data.length;
  let best = 0;
  for (let w = 0; w <= 1.0001; w += 0.05) if (ll(w) < ll(best)) best = Math.round(w * 100) / 100;
  return {
    weight: best, samples: data.length, calibrated: true,
    logLossModel: Math.round(ll(0) * 1000) / 1000, logLossMarket: Math.round(ll(1) * 1000) / 1000, logLossBlend: Math.round(ll(best) * 1000) / 1000,
  };
}
