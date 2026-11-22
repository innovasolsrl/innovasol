// Server HTTP di RussoBet: API REST + interfaccia web.
import express from "express";
import path from "node:path";
import { config, ROOT } from "./config.js";
import * as store from "./store.js";
import { refreshAll, refreshOdds, startScheduler, getProvider } from "./updater.js";
import { analyseMatch } from "./ai/analyst.js";
import * as core from "./api-core.js";
import { mountAccountRoutes } from "./accounts.js";
import { mountSantoRoutes } from "./santo/routes.js";
import { mountCommunityRoutes } from "./community.js";
import { santoReady } from "./santo/agent.js";

store.load();
const app = express();
app.use(express.json());
app.use(express.static(path.join(ROOT, "public"), { maxAge: "1h" }));

const db = () => store.get();

mountAccountRoutes(app, db);
mountSantoRoutes(app, db);
mountCommunityRoutes(app, db);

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
    odds: meta.odds || { enabled: false },
    santo: santoReady(),
  });
});

app.get("/api/leagues", (_req, res) => res.json(core.listLeagues(db())));

app.get("/api/leagues/:id", (req, res) => {
  const out = core.leagueDetail(db(), req.params.id);
  if (!out) return res.status(404).json({ error: "Campionato non trovato" });
  res.json(out);
});

app.get("/api/predictions", (req, res) => res.json(core.listPredictions(db(), req.query)));

app.get("/api/value-bets", (req, res) => res.json(core.listValueBets(db(), req.query)));

app.get("/api/matches/:id", (req, res) => {
  const out = core.matchDetail(db(), req.params.id);
  if (!out) return res.status(404).json({ error: "Partita non trovata" });
  res.json(out);
});

const aiRunning = new Map();
async function runAi(id) {
  if (aiRunning.has(id)) return aiRunning.get(id);
  const job = (async () => {
    const found = core.findMatch(db(), id);
    if (!found) throw Object.assign(new Error("Partita non trovata"), { status: 404 });
    const { league: l, match: m } = found;
    const prediction = l.predictions?.[m.id];
    if (!prediction) throw Object.assign(new Error("Pronostico non disponibile per questa partita"), { status: 400 });
    const h2h = core.h2hOf(l, m).map((x) => `${x.date.slice(0, 10)} ${x.home.name} ${x.goals.home}-${x.goals.away} ${x.away.name}`);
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

app.get("/api/performance", (_req, res) => res.json(core.performance(db())));

app.post("/api/refresh", (req, res) => {
  if (config.adminToken && req.get("x-admin-token") !== config.adminToken) return res.status(401).json({ error: "Non autorizzato" });
  if (req.query.only === "odds") refreshOdds(); else refreshAll();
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
