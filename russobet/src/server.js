// Server HTTP di RussoBet: API REST + interfaccia web.
import express from "express";
import path from "node:path";
import { config, ROOT } from "./config.js";
import * as store from "./store.js";
import { refreshAll, startScheduler, getProvider } from "./updater.js";
import { analyseMatch } from "./ai/analyst.js";
import { isFinished } from "./engine/model.js";

store.load();
const app = express();
app.use(express.json());
app.use(express.static(path.join(ROOT, "public"), { maxAge: "1h" }));

const db = () => store.get();
const leagueSummary = (l) => ({
  ...l.info,
  teams: (l.standings?.[0] || []).length,
  played: l.matches.filter(isFinished).length,
  total: l.matches.length,
  upcoming: Object.keys(l.predictions || {}).length,
  model: l.model ? { generation: l.model.generation, metrics: l.model.metrics, calibratedAt: l.model.calibratedAt } : null,
  updatedAt: l.updatedAt,
});

function findMatch(id) {
  for (const l of Object.values(db().leagues)) {
    const m = l.matches.find((x) => x.id === id);
    if (m) return { league: l, match: m };
  }
  return null;
}

function matchCard(l, m) {
  const p = l.predictions?.[m.id];
  const ledger = db().predictions[m.id];
  const ai = db().ai[m.id];
  return {
    ...m,
    league: { id: l.info.id, name: l.info.name, country: l.info.country, logo: l.info.logo, flag: l.info.flag, flagEmoji: l.info.flagEmoji },
    prediction: p
      ? { probabilities: p.probabilities, mainPick: p.mainPick, bestBet: p.bestBet, confidence: p.confidence, expectedGoals: p.expectedGoals,
          over25: p.markets.find((x) => x.key === "O2.5").probability, btts: p.markets.find((x) => x.key === "GG").probability }
      : ledger
        ? { probabilities: ledger.probabilities, mainPick: ledger.mainPick, bestBet: ledger.bestBet, confidence: ledger.confidence, over25: ledger.over25, btts: ledger.btts }
        : null,
    outcome: ledger?.settled ? { hit1x2: ledger.hit1x2, hitMain: ledger.hitMain, hitBest: ledger.hitBest } : null,
    ai: ai ? { probabilities: ai.probabilities, pick: ai.pick, risk: ai.risk } : null,
  };
}

app.get("/api/status", (_req, res) => {
  const meta = db().meta;
  res.json({
    app: "RussoBet",
    provider: meta.provider || { name: getProvider().name, label: getProvider().label },
    demo: getProvider().name === "demo",
    updating: meta.updating,
    progress: meta.progress || null,
    lastFullUpdate: meta.lastFullUpdate,
    lastLiveUpdate: meta.lastLiveUpdate,
    nextUpdate: meta.nextUpdate,
    lastError: meta.lastError,
    leagues: Object.keys(db().leagues).length,
    aiEnabled: config.aiEnabled,
    aiModel: config.aiEnabled ? config.anthropicModel : null,
  });
});

app.get("/api/leagues", (_req, res) => {
  res.json(Object.values(db().leagues).map(leagueSummary).sort((a, b) => a.country.localeCompare(b.country) || a.name.localeCompare(b.name)));
});

app.get("/api/leagues/:id", (req, res) => {
  const l = db().leagues[req.params.id];
  if (!l) return res.status(404).json({ error: "Campionato non trovato" });
  const now = Date.now();
  const upcoming = l.matches.filter((m) => m.status !== "FT" && m.status !== "CANC" && Date.parse(m.date) > now - 3 * 3600e3)
    .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 40).map((m) => matchCard(l, m));
  const results = l.matches.filter(isFinished).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40).map((m) => matchCard(l, m));
  res.json({ ...leagueSummary(l), standings: l.standings, scorers: l.scorers?.slice(0, 25) || [], assists: l.assists?.slice(0, 15) || [], injuries: l.injuries || [], modelDetail: l.model, upcoming, results });
});

app.get("/api/predictions", (req, res) => {
  const days = Math.min(14, Math.max(1, Number(req.query.days) || 3));
  const from = req.query.date ? Date.parse(req.query.date + "T00:00:00") : Date.now() - 2 * 3600e3;
  const to = req.query.date ? from + 864e5 : Date.now() + days * 864e5;
  const minConf = Number(req.query.minConfidence) || 0;
  const out = [];
  for (const l of Object.values(db().leagues)) {
    for (const m of l.matches) {
      const t = Date.parse(m.date);
      if (t < from || t > to || m.status === "CANC") continue;
      const card = matchCard(l, m);
      if (!card.prediction || card.prediction.confidence < minConf) continue;
      out.push(card);
    }
  }
  out.sort((a, b) => a.date.localeCompare(b.date));
  res.json(out);
});

app.get("/api/matches/:id", (req, res) => {
  const found = findMatch(req.params.id);
  if (!found) return res.status(404).json({ error: "Partita non trovata" });
  const { league: l, match: m } = found;
  const teamIds = [m.home.id, m.away.id];
  const h2h = l.matches.filter((x) => isFinished(x) && teamIds.includes(x.home.id) && teamIds.includes(x.away.id));
  const recent = (id) => l.matches.filter((x) => isFinished(x) && (x.home.id === id || x.away.id === id))
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const rows = (l.standings || []).flat();
  res.json({
    ...matchCard(l, m),
    fullPrediction: l.predictions?.[m.id] || null,
    ledger: db().predictions[m.id] || null,
    aiAnalysis: db().ai[m.id] || null,
    standings: { home: rows.find((r) => r.team.id === m.home.id) || null, away: rows.find((r) => r.team.id === m.away.id) || null, size: (l.standings?.[0] || []).length },
    h2h,
    recent: { home: recent(m.home.id), away: recent(m.away.id) },
    players: {
      home: (l.scorers || []).filter((p) => p.team.id === m.home.id).slice(0, 5),
      away: (l.scorers || []).filter((p) => p.team.id === m.away.id).slice(0, 5),
    },
    injuries: (l.injuries || []).filter((i) => teamIds.includes(i.team.id) && (!i.matchId || i.matchId === m.id)),
  });
});

const aiRunning = new Map();
async function runAi(id) {
  if (aiRunning.has(id)) return aiRunning.get(id);
  const job = (async () => {
    const found = findMatch(id);
    if (!found) throw Object.assign(new Error("Partita non trovata"), { status: 404 });
    const { league: l, match: m } = found;
    const prediction = l.predictions?.[m.id];
    if (!prediction) throw Object.assign(new Error("Pronostico non disponibile per questa partita"), { status: 400 });
    const teamIds = [m.home.id, m.away.id];
    const h2h = l.matches.filter((x) => isFinished(x) && teamIds.includes(x.home.id) && teamIds.includes(x.away.id))
      .map((x) => `${x.date.slice(0, 10)} ${x.home.name} ${x.goals.home}-${x.goals.away} ${x.away.name}`);
    const analysis = await analyseMatch({ match: m, league: l.info, prediction, standings: l.standings, scorers: l.scorers, injuries: l.injuries, h2h });
    db().ai[m.id] = analysis;
    const ledger = db().predictions[m.id];
    if (ledger && !ledger.settled) ledger.ai = { probabilities: analysis.probabilities, pick: analysis.pick };
    store.save();
    return analysis;
  })();
  aiRunning.set(id, job);
  try { return await job; } finally { aiRunning.delete(id); }
}

app.post("/api/matches/:id/ai", async (req, res) => {
  try {
    const cached = db().ai[req.params.id];
    const fresh = cached && Date.now() - Date.parse(cached.createdAt) < 6 * 3600e3;
    if (fresh && !req.query.force) return res.json(cached);
    res.json(await runAi(req.params.id));
  } catch (err) {
    console.error("[ai]", err.message);
    res.status(err.status || 502).json({ error: err.message });
  }
});

app.get("/api/performance", (_req, res) => {
  const all = Object.values(db().predictions).filter((p) => p.settled);
  const rate = (arr, key) => {
    const v = arr.filter((p) => p[key] !== null && p[key] !== undefined);
    return v.length ? { hits: v.filter((p) => p[key]).length, total: v.length, rate: Math.round((v.filter((p) => p[key]).length / v.length) * 1000) / 10 } : null;
  };
  const byConf = [[0, 50], [50, 65], [65, 101]].map(([lo, hi]) => {
    const s = all.filter((p) => p.confidence >= lo && p.confidence < hi);
    return { range: `${lo}-${Math.min(hi, 100)}`, ...rate(s, "hitMain") };
  });
  const byLeague = {};
  for (const p of all) (byLeague[p.leagueId] ||= []).push(p);
  res.json({
    settled: all.length,
    pending: Object.values(db().predictions).filter((p) => !p.settled).length,
    main: rate(all, "hitMain"),
    best: rate(all, "hitBest"),
    oneXTwo: rate(all, "hit1x2"),
    over25: rate(all, "hitOver25"),
    btts: rate(all, "hitBtts"),
    ai: rate(all, "hitAi"),
    byConfidence: byConf,
    byLeague: Object.entries(byLeague).map(([id, arr]) => ({ id, name: db().leagues[id]?.info.name || id, ...rate(arr, "hitMain") }))
      .sort((a, b) => (b.total || 0) - (a.total || 0)),
    recent: all.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30),
    models: Object.values(db().leagues).filter((l) => l.model?.metrics).map((l) => ({ id: l.info.id, name: l.info.name, country: l.info.country, generation: l.model.generation, ...l.model.metrics })),
  });
});

app.post("/api/refresh", (req, res) => {
  if (config.adminToken && req.get("x-admin-token") !== config.adminToken) return res.status(401).json({ error: "Non autorizzato" });
  refreshAll();
  res.json({ started: true });
});

app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(ROOT, "public", "index.html")));

// Analisi AI automatiche sulle partite più affidabili delle prossime 24 ore.
async function autoAi() {
  if (!config.aiEnabled || !config.aiAutoTopMatches) return;
  const soon = [];
  for (const l of Object.values(db().leagues)) {
    for (const [id, p] of Object.entries(l.predictions || {})) {
      const m = l.matches.find((x) => x.id === id);
      if (Date.parse(m.date) - Date.now() < 864e5 && !db().ai[id]) soon.push({ id, c: p.confidence });
    }
  }
  for (const { id } of soon.sort((a, b) => b.c - a.c).slice(0, config.aiAutoTopMatches)) {
    try { await runAi(id); } catch (err) { console.warn("[ai auto]", err.message); }
  }
}

app.listen(config.port, () => {
  console.log(`RussoBet attivo su http://localhost:${config.port}  (fonte dati: ${getProvider().label}, AI: ${config.aiEnabled ? config.anthropicModel : "disattivata"})`);
  startScheduler();
  setInterval(autoAi, 60 * 60e3).unref();
});
