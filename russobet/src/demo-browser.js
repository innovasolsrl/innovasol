// Demo autonoma di RussoBet: genera i campionati simulati, addestra il modello e
// serve le API direttamente nel browser, senza server né chiavi.
import { createDemoProvider } from "./providers/demo.js";
import { createSnapshotProvider } from "./providers/snapshot.js";
import { calibrateLeague } from "./engine/calibrator.js";
import { computeLeaguePredictions, backfillLedger, recalibrateMarketBlend } from "./engine/ledger.js";
import { refreshLeagueOdds } from "./odds/index.js";
import * as core from "./api-core.js";
import { validateRegistration, sanitiseSettings, publicUser, buildSelection, evaluateSlip, DEFAULT_SETTINGS } from "./accounts-core.js";
import { runSantoTool } from "./santo/tools.js";
import * as cm from "./community-core.js";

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
  // Dati reali (istantanea di football-data.org pubblicata accanto alla pagina); se mancano, campionati simulati.
  let provider;
  try {
    const res = await fetch("snapshot.json");
    if (!res.ok) throw new Error(String(res.status));
    provider = createSnapshotProvider(await res.json());
  } catch {
    provider = createDemoProvider();
  }
  db.meta.provider = { name: provider.name, label: provider.label };
  db.meta.snapshotAt = provider.createdAt || null;
  const odds = { label: provider.name === "snapshot" ? "Quote dimostrative" : "Quote simulate (demo)", loadEntries: (league) => provider.loadOdds(league.info) };
  const leagues = await provider.listLeagues();
  for (const [i, info] of leagues.entries()) {
    say(`<span class="spinner"></span><br><br>Il modello si sta addestrando sui risultati di <b>${info.name}</b><br><span class="small">${i + 1} di ${leagues.length} campionati · backtest su 648 configurazioni</span>`);
    await tick();
    const data = await provider.loadLeague(info);
    const league = { info, ...data, updatedAt: new Date().toISOString() };
    league.model = calibrateLeague(league, null);
    await refreshLeagueOdds(league, odds);
    computeLeaguePredictions(league, db);
    backfillLedger(league, db);
    db.leagues[info.id] = league;
  }
  // Auto-calibrazione del peso modello/mercato, poi ricalcolo con il peso trovato.
  say(`<span class="spinner"></span><br><br>Calibrazione modello contro le quote dei bookmaker…`);
  await tick();
  recalibrateMarketBlend(db);
  for (const league of Object.values(db.leagues)) {
    backfillLedger(league, db, { redo: true });
    computeLeaguePredictions(league, db);
  }
  db.meta.odds = { enabled: true, source: odds.label, updatedAt: new Date().toISOString() };
  db.meta.lastFullUpdate = new Date().toISOString();
}

// ---- Account demo: salvato solo in questo browser (localStorage), password come hash SHA-256.
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* non disponibile */ } },
};
let memUsers = ls.get("rb-demo-users", {});
let memSession = ls.get("rb-demo-session", null);
const saveUsers = () => { ls.set("rb-demo-users", memUsers); ls.set("rb-demo-session", memSession); };
async function sha(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const currentUser = () => (memSession ? memUsers[memSession] : null);
const fail = (msg) => { throw new Error(msg); };
const requireUser = () => currentUser() || fail("Accedi o crea un account per continuare.");

// ---- Santo dimostrativo: usa gli stessi strumenti di Santo, ma risponde con regole fisse (senza AI).
const fmt = (v) => String(v).replace(".", ",");
function demoSanto(user, text) {
  const ctx = { db, user, saveSlip: () => ({}) };
  const t = text.toLowerCase();
  const note = "_Risposta dimostrativa: nella demo online Santo usa i dati di RussoBet senza l'intelligenza artificiale. Nella versione installata ragiona, cerca notizie e risponde a qualsiasi domanda._";
  if (/rendiment|andando|performance|storico|roi/.test(t)) {
    const r = runSantoTool("rendimento_modello", {}, ctx);
    return { tools: ["rendimento_modello"], reply: `${note}\n\n**Rendimento verificato di RussoBet**\n- Pronostico principale: ${fmt(r.pronostico_principale?.rate ?? "–")}% su ${r.pronostico_principale?.total ?? 0} partite\n- Value bet: ROI ${fmt(r.value_bet?.roi ?? "–")}% su ${r.value_bet?.bets ?? 0} puntate (quota media ${fmt(r.value_bet?.avgOdds ?? "–")})\n- Under/Over 2,5: ${fmt(r.under_over?.rate ?? "–")}%\n\n${r.nota || ""}` };
  }
  if (/doppia|multipla|schedin|combo/.test(t)) {
    const list = runSantoTool("cerca_partite", { giorni: 3 }, ctx).filter((m) => m.quote && m.pronostico && ["1", "2", "1X", "X2"].includes(m.pronostico.key));
    const picks = list.map((m) => ({ m, q: m.quote[m.pronostico.key] ?? null, p: m.pronostico.probability })).filter((x) => x.q && x.q < 1.8).sort((a, b) => b.p - a.p).slice(0, 2);
    if (picks.length < 2) return { tools: ["cerca_partite"], reply: `${note}\n\nOggi non trovo due pronostici con quota sotto 1,80 abbastanza solidi.` };
    const prob = picks.reduce((a, x) => a * x.p / 100, 1), quota = picks.reduce((a, x) => a * x.q, 1);
    return { tools: ["cerca_partite"], reply: `${note}\n\n**Doppia prudente**\n${picks.map((x) => `- ${x.m.casa} - ${x.m.trasferta}: **${x.m.pronostico.label}** · prob. ${fmt(x.p)}% · quota ${fmt(x.q)}`).join("\n")}\n\nQuota totale **${fmt(quota.toFixed(2))}**, probabilità complessiva **${fmt((prob * 100).toFixed(1))}%**. Anche una doppia prudente perde circa ${Math.round((1 - prob) * 10)} volte su 10: punta solo importi che puoi permetterti di perdere.` };
  }
  if (/value|valore|quota alta|conviene/.test(t)) {
    const v = runSantoTool("value_bet", { giorni: 3 }, ctx).slice(0, 3);
    if (!v.length) return { tools: ["value_bet"], reply: `${note}\n\nAl momento non ci sono value bet nei prossimi 3 giorni.` };
    return { tools: ["value_bet"], reply: `${note}\n\n**I migliori value bet dei prossimi giorni**\n${v.map((x) => `- ${x.partita} (${x.campionato}): **${x.mercato}** a **${fmt(x.quota)}** su ${x.bookmaker} · probabilità RussoBet ${fmt(x.prob_finale)}% · vantaggio +${fmt(x.vantaggio)}% · puntata suggerita ${fmt(x.puntata_suggerita_euro)} €`).join("\n")}\n\nIl vantaggio è una stima: un value bet perde spesso, conta il rendimento su molte selezioni.` };
  }
  const list = runSantoTool("cerca_partite", { giorni: 7 }, ctx).sort((a, b) => (b.affidabilita ?? 0) - (a.affidabilita ?? 0));
  const d = list[0] && runSantoTool("dettaglio_partita", { partita_id: list[0].partita_id }, ctx);
  if (!d || d.errore) return { tools: ["cerca_partite"], reply: `${note}\n\nNon trovo partite in programma.` };
  return { tools: ["cerca_partite", "dettaglio_partita"], reply: `${note}\n\n**${d.casa} - ${d.trasferta}** (${d.campionato})\n- Probabilità: 1 ${fmt(d.probabilita.home)}% · X ${fmt(d.probabilita.draw)}% · 2 ${fmt(d.probabilita.away)}%\n- Gol attesi: ${fmt(d.gol_attesi.home)} - ${fmt(d.gol_attesi.away)}; risultato più probabile ${d.risultati_esatti[0].score}\n- Pronostico: **${d.pronostico.label}** (${fmt(d.pronostico.probability)}%), affidabilità ${d.affidabilita}/100\n${d.value_bet ? `- Value bet: **${d.value_bet.label}** a ${fmt(d.value_bet.odds)} (vantaggio +${fmt(d.value_bet.edge)}%)` : "- Nessun value bet: le quote sono in linea con le probabilità."}` };
}

// ---- Community demo: salvata in questo browser.
let memCommunity = ls.get("rb-demo-community", cm.emptyCommunity());
const saveCommunity = () => ls.set("rb-demo-community", memCommunity);
function communityApi(parts, method, body, q) {
  const c = memCommunity;
  const route = parts.slice(2).join("/");
  if (method === "GET" && !route) return { posts: cm.feed(c, db, currentUser(), { filter: q.filter }), leaderboard: cm.leaderboard(c, db), santoPick: cm.santoPick(db) };
  if (method === "GET" && route === "chat") return cm.chatMessages(c, q.after);
  const user = requireUser();
  let out;
  if (route === "posts" && method === "POST") out = cm.createPost(c, db, user, body);
  else if (route === "chat") out = cm.sendChat(c, user, body.text);
  else if (parts[3] && parts[4] === "like") out = cm.toggleLike(c, db, user, parts[3]);
  else if (parts[3] && parts[4] === "comments") out = cm.addComment(c, db, user, parts[3], body.text);
  else if (parts[3] && parts[4] === "report") out = cm.reportPost(c, user, parts[3]);
  else if (parts[3] && method === "DELETE") out = cm.deletePost(c, user, parts[3]);
  else return notFound("Indirizzo");
  saveCommunity();
  return out;
}

async function accountApi(parts, method, body) {
  const route = parts.slice(1).join("/");
  if (route === "auth/register") {
    const err = validateRegistration(body); if (err) fail(err);
    const email = body.email.trim().toLowerCase();
    if (Object.values(memUsers).some((u) => u.email === email)) fail("Esiste già un account con questa email. Accedi.");
    const id = crypto.randomUUID();
    memUsers[id] = { id, name: body.name.trim(), email, password: await sha(email + body.password), createdAt: new Date().toISOString(), settings: { ...DEFAULT_SETTINGS }, slips: [], santo: { conversations: [] } };
    memSession = id; saveUsers();
    return publicUser(memUsers[id]);
  }
  if (route === "auth/login") {
    const email = String(body.email || "").trim().toLowerCase();
    const u = Object.values(memUsers).find((x) => x.email === email);
    if (!u || u.password !== (await sha(email + body.password))) fail("Email o password non corretti.");
    memSession = u.id; saveUsers();
    return publicUser(u);
  }
  if (route === "auth/logout") { memSession = null; saveUsers(); return { ok: true }; }
  if (route === "me") return currentUser() ? publicUser(currentUser()) : null;
  const user = requireUser();
  if (route === "me/settings") { user.settings = sanitiseSettings(body, user.settings); saveUsers(); return publicUser(user); }
  if (route === "me/slips" && method === "GET") return user.slips.map((s) => evaluateSlip(db, s)).reverse();
  if (route === "me/slips" && method === "POST") {
    const selections = [];
    for (const p of body.selections || []) {
      const r = buildSelection(db, p.matchId, p.key);
      if (r.error) fail(r.error);
      selections.push(r.selection);
    }
    if (!selections.length) fail("La schedina è vuota.");
    const slip = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), stake: Number(body.stake) || 0, note: "", selections };
    user.slips.push(slip); saveUsers();
    return evaluateSlip(db, slip);
  }
  if (parts[1] === "me" && parts[2] === "slips" && method === "DELETE") { user.slips = user.slips.filter((s) => s.id !== parts[3]); saveUsers(); return { ok: true }; }
  const convs = (user.santo ||= { conversations: [] }).conversations;
  if (route === "santo") return { ready: true, conversations: convs.map((c) => ({ id: c.id, title: c.title, updatedAt: c.updatedAt, messages: c.messages.length })).reverse(), current: convs[convs.length - 1] || null };
  if (route === "santo/chat") {
    const text = String(body.message || "").trim();
    if (!text) fail("Scrivi un messaggio per Santo.");
    let conv = convs.find((c) => c.id === body.conversationId);
    if (!conv) { conv = { id: crypto.randomUUID(), title: text.slice(0, 60), messages: [] }; convs.push(conv); }
    const out = demoSanto(user, text);
    conv.messages.push({ role: "user", text }, { role: "santo", text: out.reply, tools: out.tools });
    conv.updatedAt = new Date().toISOString(); saveUsers();
    await new Promise((r) => setTimeout(r, 700));
    return { conversation: conv };
  }
  if (parts[1] === "santo" && parts[2]) return convs.find((c) => c.id === parts[2]) || fail("Conversazione non trovata");
  return notFound("Indirizzo");
}

function notFound(what) {
  throw new Error(`${what} non trovato`);
}

globalThis.russobetApi = async (url, opts = {}) => {
  const u = new URL(url, "https://russobet.local");
  const parts = u.pathname.split("/").filter(Boolean).map(decodeURIComponent); // ["api", ...]
  const q = Object.fromEntries(u.searchParams);
  const method = opts.method || "GET";
  if (["auth", "me", "santo"].includes(parts[1])) return accountApi(parts, method, opts.body ? JSON.parse(opts.body) : {});
  if (parts[1] === "community") return communityApi(parts, method, opts.body ? JSON.parse(opts.body) : {}, q);
  if (opts.method === "POST") {
    throw new Error("L'analisi di Santo (ricerca web su squadre e calciatori con Claude) è attiva nella versione installata con la chiave ANTHROPIC_API_KEY.");
  }
  switch (parts[1]) {
    case "status":
      return {
        app: "RussoBet", provider: db.meta.provider, demo: true, embedded: true, updating: false,
        lastFullUpdate: db.meta.lastFullUpdate, lastLiveUpdate: null, nextUpdate: null, lastError: null,
        leagues: Object.keys(db.leagues).length, aiEnabled: false, aiModel: null,
        bannerText: db.meta.snapshotAt
          ? `<b>Demo online con dati reali</b> · campionati, squadre, risultati, classifiche e marcatori di football-data.org aggiornati al ${new Date(db.meta.snapshotAt).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" })}. Le quote sono dimostrative, non di bookmaker reali. La versione installata si aggiorna da sola, usa le quote vere e Santo con l'AI.`
          : "<b>Demo online</b> · squadre, calciatori, risultati e quote sono simulati; il motore di calcolo è quello reale e gira nel tuo browser.",
        odds: db.meta.odds,
        aiNote: "Nella versione installata, con la chiave Anthropic, Santo avvia una ricerca web su squadre e calciatori (infortuni, squalifiche, formazioni, motivazioni) e la incrocia con il modello per un pronostico ragionato. Nella demo online l'analisi AI non è attiva.",
      };
    case "leagues":
      return parts[2] ? core.leagueDetail(db, parts[2]) || notFound("Campionato") : core.listLeagues(db);
    case "predictions":
      return core.listPredictions(db, q);
    case "value-bets":
      return core.listValueBets(db, q);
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
