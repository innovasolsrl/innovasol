// RussoBet - interfaccia web (SPA senza dipendenze, routing su hash).
const $app = document.getElementById("app");
const $status = document.getElementById("status");
const $banner = document.getElementById("banner");
const $tip = document.getElementById("tooltip");

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// In modalità demo (pagina unica) le API sono servite nel browser da globalThis.russobetApi.
const api = async (url, opts) => {
  if (globalThis.russobetApi) return globalThis.russobetApi(url, opts);
  const res = await fetch(url, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Errore ${res.status}`);
  return data;
};
const fmtTime = (d) => new Date(d).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
const fmtDay = (d) => new Date(d).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
const fmtShort = (d) => new Date(d).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" });
const localDay = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
const ago = (d) => {
  if (!d) return "mai";
  const m = Math.round((Date.now() - Date.parse(d)) / 60000);
  if (m < 1) return "ora";
  if (m < 60) return `${m} min fa`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h fa` : `${Math.round(h / 24)} g fa`;
};
const pct = (v) => (v == null ? "–" : `${Number(v).toFixed(1).replace(".", ",")}%`);
const odds = (v) => (v == null ? "–" : Number(v).toFixed(2).replace(".", ","));

function hashColor(s) {
  let h = 0;
  for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `hsl(${h % 360} 45% 38%)`;
}
function crest(team, cls = "") {
  if (team?.logo) return `<img class="crest ${cls}" src="${esc(team.logo)}" alt="" loading="lazy">`;
  const ini = String(team?.name || "?").split(/\s+/).filter((w) => w.length > 2 || /^[A-Z]/.test(w)).slice(-2).map((w) => w[0]).join("").toUpperCase();
  return `<span class="crest initials ${cls}" style="background:${hashColor(team?.name)}">${esc(ini || "?")}</span>`;
}
function leagueIcon(l) {
  if (l?.logo) return `<img src="${esc(l.logo)}" alt="" loading="lazy">`;
  return `<span>${esc(l?.flagEmoji || "⚽")}</span>`;
}
function probBar(p, { large = false } = {}) {
  if (!p) return "";
  const seg = (cls, label, v) => `<div class="seg ${cls}" style="flex:${Math.max(v, 0.5)}" data-tip="${esc(label)}: ${pct(v)}">${v >= 13 ? `${label} ${Math.round(v)}%` : ""}</div>`;
  return `<div class="probbar ${large ? "lg" : ""}" role="img" aria-label="1 ${pct(p.home)}, X ${pct(p.draw)}, 2 ${pct(p.away)}">
    ${seg("h", "1", p.home)}${seg("d", "X", p.draw)}${seg("a", "2", p.away)}</div>`;
}
const legend = () => `<div class="legend"><span><i style="background:var(--series-home)"></i>1 Casa</span><span><i style="background:var(--series-draw)"></i>X Pareggio</span><span><i style="background:var(--series-away)"></i>2 Trasferta</span></div>`;
const confMeter = (c) => `<div class="conf" data-tip="Affidabilità del pronostico: ${c}/100"><span>Affidabilità</span><div class="meter"><i style="width:${c}%"></i></div><b class="tnum">${c}</b></div>`;
const outcomeBadge = (ok) => (ok == null ? "" : ok ? `<span class="badge hit">✓ Vinto</span>` : `<span class="badge miss">✗ Perso</span>`);

function matchRow(m, { showLeague = true } = {}) {
  const p = m.prediction;
  const live = m.status === "LIVE";
  const done = m.status === "FT";
  const score = (side) => (done || live) && m.goals[side] != null ? `<span class="score tnum">${m.goals[side]}</span>` : "";
  return `<a class="match" href="#/match/${encodeURIComponent(m.id)}">
    <div class="when">${done ? `<b>${fmtShort(m.date)}</b>Finale` : live ? `<b>${m.elapsed ? m.elapsed + "'" : "LIVE"}</b><span class="badge live">● In corso</span>` : `<b>${fmtTime(m.date)}</b>${fmtShort(m.date)}`}</div>
    <div class="teams">
      ${showLeague && m.league ? `<span class="league-tag">${leagueIcon(m.league)}${esc(m.league.country)} · ${esc(m.league.name)}</span>` : ""}
      <div class="team">${crest(m.home)}<span class="name">${esc(m.home.name)}</span>${score("home")}</div>
      <div class="team">${crest(m.away)}<span class="name">${esc(m.away.name)}</span>${score("away")}</div>
    </div>
    <div class="probs">${p ? probBar(p.probabilities) + confMeter(p.confidence) : `<span class="muted small">Pronostico non disponibile</span>`}</div>
    <div class="pick">${p ? `<span class="tag">${esc(p.mainPick.key)}</span><span class="pct">${pct(p.mainPick.probability)} · quota equa ${odds(p.mainPick.fairOdds)}</span>` : ""}
      ${m.ai ? `<span class="badge ai">★ AI: ${esc(m.ai.pick.market)}</span>` : ""}
      ${m.outcome ? outcomeBadge(m.outcome.hitMain) : ""}</div>
  </a>`;
}

function groupByDay(list) {
  const out = new Map();
  for (const m of list) {
    const k = localDay(m.date);
    if (!out.has(k)) out.set(k, []);
    out.get(k).push(m);
  }
  return out;
}

// ---------------------------------------------------------------- Stato
let statusData = null;
async function refreshStatus() {
  try {
    statusData = await api("/api/status");
    const s = statusData;
    const upd = s.updating
      ? `<span class="pill upd"><span class="dot busy"></span>Aggiornamento ${s.progress ? `${s.progress.done}/${s.progress.total}` : "…"}</span>`
      : `<span class="pill upd" title="Prossimo aggiornamento: ${s.nextUpdate ? new Date(s.nextUpdate).toLocaleString("it-IT") : "–"}"><span class="dot"></span>Aggiornato ${ago(s.lastLiveUpdate && s.lastLiveUpdate > s.lastFullUpdate ? s.lastLiveUpdate : s.lastFullUpdate)}</span>`;
    $status.innerHTML = `<span class="pill src">Dati: ${esc(s.provider?.label)}</span>${s.aiEnabled ? `<span class="pill" style="color:var(--gold)">★ AI attiva</span>` : ""}${upd}`;
    $banner.innerHTML = s.bannerText
      ? `<div class="banner"><div class="wrap">${s.bannerText}</div></div>`
      : s.demo
      ? `<div class="banner"><div class="wrap"><b>Modalità demo</b> · squadre e risultati sono simulati. Inserisci una chiave API-Football o football-data.org nel file <code>.env</code> per i campionati reali.</div></div>`
      : s.lastError ? `<div class="banner"><div class="wrap">Ultimo aggiornamento non riuscito: ${esc(s.lastError)}</div></div>` : "";
  } catch {
    $status.innerHTML = `<span class="pill"><span class="dot busy"></span>Server non raggiungibile</span>`;
  }
}

// ---------------------------------------------------------------- Pagine
const state = { range: "3", league: "", q: "", minConf: 0 };

async function pageHome() {
  const [preds, leagues, perf] = await Promise.all([api("/api/predictions?days=7"), api("/api/leagues"), api("/api/performance")]);
  const models = perf.models.filter((m) => m.tested);
  const wAcc = models.length ? models.reduce((s, m) => s + m.accuracy1x2 * m.tested, 0) / models.reduce((s, m) => s + m.tested, 0) : null;
  const upcoming = preds.filter((m) => m.status === "NS");
  const top = [...upcoming].filter((m) => Date.parse(m.date) < Date.now() + 3 * 864e5).sort((a, b) => b.prediction.confidence - a.prediction.confidence).slice(0, 6);

  const render = () => {
    const today = localDay(new Date());
    const tomorrow = localDay(new Date(Date.now() + 864e5));
    const limit = Date.now() + Number(state.range === "today" || state.range === "tomorrow" ? 7 : state.range) * 864e5;
    const q = state.q.trim().toLowerCase();
    const list = preds.filter((m) => {
      const d = localDay(m.date);
      if (state.range === "today" && d !== today) return false;
      if (state.range === "tomorrow" && d !== tomorrow) return false;
      if (!["today", "tomorrow"].includes(state.range) && Date.parse(m.date) > limit) return false;
      if (state.league && m.league.id !== state.league) return false;
      if (q && !`${m.home.name} ${m.away.name} ${m.league.name}`.toLowerCase().includes(q)) return false;
      return m.prediction.confidence >= state.minConf;
    });
    const groups = groupByDay(list);
    document.getElementById("list").innerHTML = list.length
      ? [...groups].map(([d, ms]) => `<div class="day-title">${esc(fmtDay(d + "T12:00:00"))} · ${ms.length} partite</div><div class="match-list">${ms.map((m) => matchRow(m)).join("")}</div>`).join("")
      : `<div class="empty">Nessuna partita con questi filtri.</div>`;
    document.querySelectorAll("[data-range]").forEach((b) => b.classList.toggle("on", b.dataset.range === state.range));
    document.querySelectorAll("[data-conf]").forEach((b) => b.classList.toggle("on", Number(b.dataset.conf) === state.minConf));
  };

  $app.innerHTML = `
    <div class="page-head"><div><h1>Pronostici calcio</h1><p class="sub">Percentuali di vincita calcolate su classifica, partite giocate, forma, squadre e calciatori. Aggiornamento automatico.</p></div></div>
    <div class="grid kpis">
      <div class="card kpi"><div class="label">Campionati monitorati</div><div class="value tnum">${leagues.length}</div><div class="hint">${new Set(leagues.map((l) => l.country)).size} nazioni e competizioni</div></div>
      <div class="card kpi"><div class="label">Partite pronosticate</div><div class="value tnum">${upcoming.length}</div><div class="hint">nei prossimi 7 giorni</div></div>
      <div class="card kpi"><div class="label">Precisione modello 1X2</div><div class="value tnum">${wAcc ? pct(wAcc) : "–"}</div><div class="hint">backtest su ${models.reduce((s, m) => s + m.tested, 0)} partite già giocate</div></div>
      <div class="card kpi"><div class="label">Pronostici vinti (storico)</div><div class="value tnum">${perf.main ? pct(perf.main.rate) : "–"}</div><div class="hint">${perf.main ? `${perf.main.hits} su ${perf.main.total} verificati` : "in raccolta: si aggiorna a fine partita"}</div></div>
    </div>
    ${top.length ? `<h2>Le migliori occasioni</h2><div class="grid three">${top.map((m) => `
      <a class="card" href="#/match/${encodeURIComponent(m.id)}">
        <span class="league-tag">${leagueIcon(m.league)}${esc(m.league.name)} · ${fmtShort(m.date)} ${fmtTime(m.date)}</span>
        <div class="team" style="margin:6px 0 4px">${crest(m.home)}<span class="name">${esc(m.home.name)}</span></div>
        <div class="team" style="margin-bottom:10px">${crest(m.away)}<span class="name">${esc(m.away.name)}</span></div>
        ${probBar(m.prediction.probabilities)}
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px">
          <span>Consiglio <b>${esc(m.prediction.mainPick.label)}</b></span><span class="tag" style="font-weight:800;color:var(--gold)">${pct(m.prediction.mainPick.probability)}</span>
        </div>${confMeter(m.prediction.confidence)}
      </a>`).join("")}</div>${legend()}` : ""}
    <div class="section">
      <h2>Calendario pronostici</h2>
      <div class="filters">
        <div class="chips">${[["today", "Oggi"], ["tomorrow", "Domani"], ["3", "3 giorni"], ["7", "7 giorni"]].map(([k, l]) => `<button data-range="${k}">${l}</button>`).join("")}</div>
        <select class="input" id="f-league"><option value="">Tutti i campionati</option>${leagues.map((l) => `<option value="${esc(l.id)}">${esc(l.country)} · ${esc(l.name)}</option>`).join("")}</select>
        <input class="input" id="f-q" placeholder="Cerca squadra…" value="${esc(state.q)}">
        <div class="chips" title="Affidabilità minima">${[[0, "Tutti"], [50, "≥ 50"], [65, "≥ 65"]].map(([k, l]) => `<button data-conf="${k}">${l}</button>`).join("")}</div>
      </div>
      <div id="list"></div>
    </div>`;
  document.getElementById("f-league").value = state.league;
  document.querySelectorAll("[data-range]").forEach((b) => b.onclick = () => { state.range = b.dataset.range; render(); });
  document.querySelectorAll("[data-conf]").forEach((b) => b.onclick = () => { state.minConf = Number(b.dataset.conf); render(); });
  document.getElementById("f-league").onchange = (e) => { state.league = e.target.value; render(); };
  document.getElementById("f-q").oninput = (e) => { state.q = e.target.value; render(); };
  render();
}

async function pageLeagues() {
  const leagues = await api("/api/leagues");
  const byCountry = new Map();
  for (const l of leagues) {
    if (!byCountry.has(l.country)) byCountry.set(l.country, []);
    byCountry.get(l.country).push(l);
  }
  $app.innerHTML = `
    <div class="page-head"><div><h1>Campionati</h1><p class="sub">${leagues.length} competizioni aggiornate automaticamente, di tutte le serie.</p></div>
      <input class="input" id="lq" placeholder="Cerca campionato o nazione…"></div>
    <div id="lgrid">${[...byCountry].map(([c, ls]) => `
      <div class="country" data-c="${esc(c.toLowerCase())} ${esc(ls.map((l) => l.name.toLowerCase()).join(" "))}"><div class="day-title">${esc(c)}</div>
      <div class="grid three">${ls.map((l) => `
        <a class="league-card" href="#/league/${encodeURIComponent(l.id)}">
          ${l.logo ? `<img src="${esc(l.logo)}" alt="" loading="lazy">` : `<span class="ph">${esc(l.flagEmoji || "⚽")}</span>`}
          <div style="min-width:0"><b>${esc(l.name)}</b>
          <div class="meta">Stagione ${esc(l.season)}/${String(Number(l.season) + 1).slice(2)} · ${l.played}/${l.total} partite · ${l.upcoming} pronostici</div>
          ${l.model?.metrics ? `<div class="meta">Modello gen. ${l.model.generation} · precisione 1X2 ${pct(l.model.metrics.accuracy1x2)}</div>` : ""}</div>
        </a>`).join("")}</div></div>`).join("") || `<div class="empty">Nessun campionato caricato: il primo aggiornamento è in corso.</div>`}</div>`;
  document.getElementById("lq").oninput = (e) => {
    const q = e.target.value.toLowerCase();
    document.querySelectorAll(".country").forEach((el) => (el.style.display = el.dataset.c.includes(q) ? "" : "none"));
  };
}

function standingsTable(groups, highlight = []) {
  return groups.map((rows) => `
    ${rows[0]?.group && groups.length > 1 ? `<h3 style="margin-top:16px">${esc(rows[0].group)}</h3>` : ""}
    <div class="table-wrap"><table>
      <thead><tr><th class="num">#</th><th>Squadra</th><th class="num">PG</th><th class="num">V</th><th class="num">N</th><th class="num">P</th><th class="num">GF</th><th class="num">GS</th><th class="num">DR</th><th class="num">Pt</th><th>Forma</th></tr></thead>
      <tbody>${rows.map((r) => `<tr class="${highlight.includes(r.team.id) ? "hl" : ""}">
        <td class="num">${r.rank}</td><td><div class="team">${crest(r.team)}<span class="name">${esc(r.team.name)}</span></div></td>
        <td class="num">${r.played}</td><td class="num">${r.win}</td><td class="num">${r.draw}</td><td class="num">${r.lose}</td>
        <td class="num">${r.gf}</td><td class="num">${r.ga}</td><td class="num">${r.gd > 0 ? "+" : ""}${r.gd}</td><td class="num"><b>${r.points}</b></td>
        <td>${formChips(r.form)}</td></tr>`).join("")}</tbody></table></div>`).join("");
}
const formChips = (f) => `<span class="form">${String(f || "").slice(-5).split("").filter((c) => "WDL".includes(c)).map((c) => `<b class="${c}" title="${{ W: "Vittoria", D: "Pareggio", L: "Sconfitta" }[c]}">${{ W: "V", D: "N", L: "P" }[c]}</b>`).join("")}</span>`;

function playersTable(players, key) {
  if (!players.length) return `<div class="empty">Dati sui giocatori non disponibili per questo campionato.</div>`;
  return `<div class="table-wrap"><table><thead><tr><th class="num">#</th><th>Giocatore</th><th>Squadra</th><th class="num">Pres.</th><th class="num">Gol</th><th class="num">Assist</th><th class="num">Gol/partita</th></tr></thead>
    <tbody>${players.map((p, i) => `<tr><td class="num">${i + 1}</td><td><b>${esc(p.name)}</b>${p.position ? ` <span class="muted small">${esc(p.position)}</span>` : ""}</td>
      <td><div class="team">${crest(p.team)}<span class="name">${esc(p.team.name)}</span></div></td><td class="num">${p.appearances ?? "–"}</td>
      <td class="num">${key === "goals" ? `<b>${p.goals}</b>` : p.goals}</td><td class="num">${key === "assists" ? `<b>${p.assists}</b>` : p.assists ?? "–"}</td>
      <td class="num">${p.appearances ? (p.goals / p.appearances).toFixed(2).replace(".", ",") : "–"}</td></tr>`).join("")}</tbody></table></div>`;
}

function modelPanel(md) {
  if (!md) return `<div class="empty">Modello in preparazione.</div>`;
  const m = md.metrics;
  return `<div class="grid two">
    <div class="card"><h2>Modello auto-generativo · generazione ${md.generation}</h2>
      <p class="sub">Ad ogni aggiornamento il motore si ri-addestra da solo: rigioca la stagione partita per partita usando solo i dati disponibili prima di ogni incontro, prova decine di configurazioni e adotta quella più precisa.</p>
      <p class="muted small">${esc(md.note || "")} Ultima calibrazione: ${new Date(md.calibratedAt).toLocaleString("it-IT")}.</p>
      <div class="kv">
        <span>Decadimento temporale (ξ)</span><b class="tnum">${md.params.xi}</b>
        <span>Peso Poisson / Elo</span><b class="tnum">${Math.round(md.params.blend * 100)}% / ${Math.round((1 - md.params.blend) * 100)}%</b>
        <span>Correzione Dixon-Coles (ρ)</span><b class="tnum">${md.params.rho}</b>
        <span>Peso forma recente</span><b class="tnum">${md.params.formWeight}</b>
        <span>Partite di addestramento</span><b class="tnum">${md.trainedOn}</b>
      </div></div>
    <div class="card"><h2>Precisione misurata (backtest)</h2>
      ${m ? `<div class="mini-stats" style="margin-top:0"><div><b>${pct(m.accuracy1x2)}</b><span>Esito 1X2</span></div><div><b>${pct(m.accuracyOver25)}</b><span>Under/Over 2.5</span></div><div><b>${pct(m.accuracyBtts)}</b><span>Goal/NoGoal</span></div></div>
      <div class="kv" style="margin-top:14px"><span>Partite testate</span><b class="tnum">${m.tested}</b><span>Log-loss modello</span><b class="tnum">${m.logLoss}</b><span>Log-loss baseline (frequenze)</span><b class="tnum">${m.baselineLogLoss}</b><span>Miglioramento sul baseline</span><b class="tnum">${m.improvementVsBaseline > 0 ? "+" : ""}${pct(m.improvementVsBaseline)}</b><span>Brier score</span><b class="tnum">${m.brier}</b></div>`
        : `<p class="muted">Servono almeno 30 partite giocate per misurare la precisione.</p>`}
    </div></div>`;
}

async function pageLeague(id) {
  const l = await api(`/api/leagues/${encodeURIComponent(id)}`);
  const tabs = [["pred", "Pronostici"], ["res", "Risultati"], ["table", "Classifica"], ["scorers", "Marcatori"], ["assists", "Assist"], ["model", "Modello AI"]];
  let tab = "pred";
  const body = () => {
    switch (tab) {
      case "pred": return l.upcoming.length ? `<div class="match-list">${l.upcoming.map((m) => matchRow(m, { showLeague: false })).join("")}</div>${legend()}` : `<div class="empty">Nessuna partita in programma.</div>`;
      case "res": return l.results.length ? `<div class="match-list">${l.results.map((m) => matchRow(m, { showLeague: false })).join("")}</div>` : `<div class="empty">Nessun risultato.</div>`;
      case "table": return l.standings?.length ? standingsTable(l.standings) : `<div class="empty">Classifica non disponibile.</div>`;
      case "scorers": return playersTable(l.scorers, "goals");
      case "assists": return playersTable(l.assists, "assists");
      case "model": return modelPanel(l.modelDetail);
    }
  };
  const render = () => {
    document.getElementById("tabbody").innerHTML = body();
    document.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("on", b.dataset.t === tab));
  };
  $app.innerHTML = `
    <div class="page-head"><div style="display:flex;gap:14px;align-items:center">
      ${l.logo ? `<img src="${esc(l.logo)}" alt="" width="56" height="56" style="object-fit:contain">` : `<span style="font-size:42px">${esc(l.flagEmoji || "⚽")}</span>`}
      <div><h1>${esc(l.name)}</h1><p class="sub">${esc(l.country)} · Stagione ${esc(l.season)} · ${l.played} partite giocate su ${l.total} · aggiornato ${ago(l.updatedAt)}</p></div></div></div>
    <div class="tabs">${tabs.map(([k, n]) => `<button data-t="${k}">${n}</button>`).join("")}</div>
    <div id="tabbody"></div>`;
  document.querySelectorAll(".tabs button").forEach((b) => (b.onclick = () => { tab = b.dataset.t; render(); }));
  render();
}

function heatmap(grid, home, away) {
  const max = Math.max(...grid.flat());
  let html = `<div class="heat"><span class="ax" title="Gol ${esc(home)} (righe) / ${esc(away)} (colonne)">C\\T</span>${[0, 1, 2, 3, 4, 5].map((j) => `<span class="ax">${j}</span>`).join("")}`;
  grid.forEach((row, i) => {
    html += `<span class="ax">${i}</span>`;
    row.forEach((v, j) => {
      const t = max ? v / max : 0;
      html += `<span class="cell" style="background:rgba(57,135,229,${(0.06 + 0.94 * t).toFixed(3)});color:${t > 0.45 ? "#fff" : "var(--text-secondary)"}" data-tip="${esc(home)} ${i} - ${j} ${esc(away)}: ${pct(v)}">${v >= 1 ? Math.round(v) : ""}</span>`;
    });
  });
  return html + `</div><p class="muted small" style="margin:8px 0 0">Righe: gol ${esc(home)} · Colonne: gol ${esc(away)} · valori in %</p>`;
}

function aiSection(m) {
  const a = m.aiAnalysis;
  if (!statusData?.aiEnabled && !a) {
    if (statusData?.aiNote) return `<div class="card ai-box"><h2>★ Analista AI</h2><p class="muted">${esc(statusData.aiNote)}</p></div>`;
    return `<div class="card ai-box"><h2>★ Analista AI</h2><p class="muted">L'analista AI non è attivo. Imposta <code>ANTHROPIC_API_KEY</code> nel file <code>.env</code> per ottenere una ricerca approfondita su squadre e calciatori (infortuni, formazioni, motivazioni) e un pronostico ragionato.</p></div>`;
  }
  if (!a) {
    return `<div class="card ai-box" id="aibox"><h2>★ Analista AI</h2>
      <p class="sub">L'AI esegue una ricerca web aggiornata su squadre e calciatori, la incrocia con il modello statistico e produce un pronostico motivato.</p>
      <button class="btn" id="ai-run" style="margin-top:12px">Genera analisi AI</button><div id="ai-steps" class="steps" style="margin-top:12px"></div></div>`;
  }
  return `<div class="card ai-box"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
      <h2 style="margin:0">★ Analisi AI</h2><span class="muted small">${esc(a.model)} · ${new Date(a.createdAt).toLocaleString("it-IT")}</span></div>
    <div class="grid two" style="margin-top:14px">
      <div><h3>Probabilità corrette dall'AI</h3>${probBar(a.probabilities, { large: true })}
        <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <span>Pronostico AI:</span><span class="pick"><span class="tag">${esc(a.pick.market)}</span></span><b>${esc(a.pick.label)}</b><span class="muted">${pct(a.pick.probability)}</span>
          <span class="badge">${a.risk === "basso" ? "▼" : a.risk === "alto" ? "▲" : "■"} Rischio ${esc(a.risk)}</span></div>
        ${a.alternativePicks?.length ? `<p class="muted small" style="margin-top:10px">Alternative: ${a.alternativePicks.map((p) => `<b>${esc(p.market)}</b> ${pct(p.probability)}`).join(" · ")}</p>` : ""}
        <p style="margin-top:12px">${esc(a.summary)}</p></div>
      <div><h3>Fattori chiave</h3>${a.keyFactors.map((f) => `<div class="factor"><b>${esc(f.title)} <span class="badge">${f.favours === "casa" ? "→ " + esc(m.home.name) : f.favours === "trasferta" ? "→ " + esc(m.away.name) : "neutro"}</span></b><span class="muted">${esc(f.detail)}</span></div>`).join("")}</div>
    </div>
    <div class="grid two" style="margin-top:14px">
      <div><h3>Giocatori da seguire</h3>${a.playersToWatch.map((p) => `<div class="factor"><b>${esc(p.name)} <span class="muted small">${esc(p.team)}</span></b><span class="muted">${esc(p.reason)}</span></div>`).join("") || `<p class="muted">–</p>`}</div>
      <div><h3>Assenze segnalate</h3>${a.absences.map((p) => `<div class="factor"><b>${esc(p.name)} <span class="muted small">${esc(p.team)}</span></b><span class="muted">${esc(p.status)}</span></div>`).join("") || `<p class="muted">Nessuna assenza rilevante segnalata.</p>`}</div>
    </div>
    <details style="margin-top:12px"><summary class="muted">Ricerca web completa</summary><pre style="white-space:pre-wrap;font:inherit;font-size:13px;color:var(--text-secondary)">${esc(a.research)}</pre></details>
    <button class="btn ghost" id="ai-rerun" style="margin-top:12px">Aggiorna analisi</button><div id="ai-steps" class="steps" style="margin-top:10px"></div></div>`;
}

async function runAi(id, force) {
  const btn = document.getElementById(force ? "ai-rerun" : "ai-run");
  const steps = document.getElementById("ai-steps");
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner"></span> Analisi in corso…`;
  const msgs = ["Ricerca notizie su squadre e calciatori…", "Verifica infortuni, squalifiche e formazioni…", "Incrocio con il modello statistico…", "Elaborazione del pronostico…"];
  let i = 0;
  steps.innerHTML = `<span>• ${msgs[0]}</span>`;
  const t = setInterval(() => { if (++i < msgs.length) steps.innerHTML += `<span>• ${msgs[i]}</span>`; }, 9000);
  try {
    await api(`/api/matches/${encodeURIComponent(id)}/ai${force ? "?force=1" : ""}`, { method: "POST" });
    clearInterval(t);
    route();
  } catch (err) {
    clearInterval(t);
    btn.disabled = false;
    btn.textContent = "Riprova";
    steps.innerHTML = `<span style="color:#ff9c9c">✗ ${esc(err.message)}</span>`;
  }
}

function recentList(list, teamId) {
  if (!list.length) return `<p class="muted">Nessuna partita.</p>`;
  return `<div class="table-wrap"><table><tbody>${list.map((x) => {
    const home = x.home.id === teamId;
    const f = home ? x.goals.home : x.goals.away, a = home ? x.goals.away : x.goals.home;
    const r = f > a ? "W" : f === a ? "D" : "L";
    return `<tr><td class="muted">${fmtShort(x.date)}</td><td>${esc(x.home.name)} - ${esc(x.away.name)}</td><td class="num"><b>${x.goals.home}-${x.goals.away}</b></td><td>${formChips(r)}</td></tr>`;
  }).join("")}</tbody></table></div>`;
}

async function pageMatch(id) {
  const m = await api(`/api/matches/${encodeURIComponent(id)}`);
  const fp = m.fullPrediction;
  const p = fp || m.prediction;
  const sh = m.standings.home, sa = m.standings.away;
  const status = m.status === "FT" ? `<div class="big tnum">${m.goals.home} - ${m.goals.away}</div>Finale` : m.status === "LIVE" ? `<div class="big tnum">${m.goals.home ?? 0} - ${m.goals.away ?? 0}</div><span class="badge live">● In corso ${m.elapsed ? m.elapsed + "'" : ""}</span>` : `<div class="big">${fmtTime(m.date)}</div>${esc(fmtDay(m.date))}`;
  const groups = fp ? [...new Set(fp.markets.map((x) => x.group))] : [];
  const topKeys = fp ? [fp.mainPick.key, fp.bestBet.key] : [];

  $app.innerHTML = `
    <p class="muted small"><a href="#/league/${encodeURIComponent(m.league.id)}">← ${esc(m.league.country)} · ${esc(m.league.name)}</a> · ${esc(m.round || "")}${m.venue ? " · " + esc(m.venue) : ""}</p>
    <div class="card hero">
      <div>${crest(m.home, "lg")}<div class="tname">${esc(m.home.name)}</div><div class="muted small">${sh ? `${sh.rank}° in classifica · ${sh.points} pt` : ""}</div><div style="margin-top:6px">${formChips(sh?.form)}</div></div>
      <div class="center">${status}${m.outcome ? `<div style="margin-top:8px">${outcomeBadge(m.outcome.hitMain)}</div>` : ""}</div>
      <div>${crest(m.away, "lg")}<div class="tname">${esc(m.away.name)}</div><div class="muted small">${sa ? `${sa.rank}° in classifica · ${sa.points} pt` : ""}</div><div style="margin-top:6px">${formChips(sa?.form)}</div></div>
    </div>
    ${p ? `
    <div class="grid two section">
      <div class="card"><h2>Percentuali di vincita</h2>${probBar(p.probabilities, { large: true })}${legend()}
        <div class="mini-stats">
          <div><b class="tnum">${pct(p.probabilities.home)}</b><span>1 · quota equa ${odds(100 / p.probabilities.home)}</span></div>
          <div><b class="tnum">${pct(p.probabilities.draw)}</b><span>X · quota equa ${odds(100 / p.probabilities.draw)}</span></div>
          <div><b class="tnum">${pct(p.probabilities.away)}</b><span>2 · quota equa ${odds(100 / p.probabilities.away)}</span></div>
        </div>
        ${fp ? `<h3 style="margin-top:18px">Confronto modelli</h3><div class="model-rows">
          <div class="model-row"><span>Poisson D-C</span>${probBar(fp.models.poisson)}</div>
          <div class="model-row"><span>Rating Elo</span>${probBar(fp.models.elo)}</div>
          ${m.aiAnalysis ? `<div class="model-row"><span style="color:var(--gold)">★ AI</span>${probBar(m.aiAnalysis.probabilities)}</div>` : ""}
        </div>` : ""}
        ${confMeter(p.confidence)}
      </div>
      <div class="card"><h2>Pronostico RussoBet</h2>
        <div class="kv">
          <span>Pronostico principale</span><b>${esc(p.mainPick.label)} · ${pct(p.mainPick.probability)}</b>
          <span>Consiglio di valore</span><b>${esc(p.bestBet.label)} · ${pct(p.bestBet.probability)}</b>
          ${fp ? `<span>Gol attesi (xG modello)</span><b class="tnum">${String(fp.expectedGoals.home).replace(".", ",")} - ${String(fp.expectedGoals.away).replace(".", ",")}</b>
          <span>Risultato più probabile</span><b>${fp.exactScores[0].score} · ${pct(fp.exactScores[0].probability)}</b>
          <span>Rating Elo</span><b class="tnum">${fp.factors.elo.home} - ${fp.factors.elo.away}</b>
          <span>Forza attacco (media = 1)</span><b class="tnum">${fp.factors.strength.home.attack} - ${fp.factors.strength.away.attack}</b>
          <span>Debolezza difesa (media = 1)</span><b class="tnum">${fp.factors.strength.home.defenseWeakness} - ${fp.factors.strength.away.defenseWeakness}</b>
          <span>Forma ultime 5 (punti/partita)</span><b class="tnum">${fp.factors.form.home.ppg?.toFixed(2) ?? "–"} - ${fp.factors.form.away.ppg?.toFixed(2) ?? "–"}</b>` : ""}
        </div>
        ${fp && (fp.factors.absences.home.length || fp.factors.absences.away.length) ? `<h3 style="margin-top:16px">Assenze considerate dal modello</h3>
          ${[...fp.factors.absences.home.map((x) => [m.home.name, x]), ...fp.factors.absences.away.map((x) => [m.away.name, x])].map(([t, x]) => `<div class="factor"><b>${esc(x.name)} <span class="muted small">${esc(t)}</span></b><span class="muted">${esc(x.reason || x.type)} · ${x.goals} gol, ${x.assists} assist (${Math.round(x.share * 100)}% della produzione offensiva)</span></div>`).join("")}` : ""}
      </div>
    </div>` : `<div class="empty section">Pronostico non disponibile per questa partita.</div>`}
    <div class="section">${aiSection(m)}</div>
    ${fp ? `
    <div class="section card"><h2>Tutti i mercati</h2>
      ${groups.map((g) => `<h3 style="margin-top:14px">${esc(g)}</h3><div class="markets">${fp.markets.filter((x) => x.group === g).map((x) => `
        <div class="market ${topKeys.includes(x.key) ? "top" : ""}"><div class="k">${esc(x.label)}</div><div class="p tnum">${pct(x.probability)}</div><div class="o">Quota equa ${odds(x.fairOdds)}</div><div class="bar"><i style="width:${x.probability}%"></i></div></div>`).join("")}</div>`).join("")}
      <p class="muted small" style="margin-top:12px">La quota equa è 1/probabilità: una quota del bookmaker superiore indica valore secondo il modello.</p>
    </div>
    <div class="grid two section">
      <div class="card"><h2>Risultati esatti</h2>${heatmap(fp.scoreGrid, m.home.name, m.away.name)}
        <div class="table-wrap" style="margin-top:12px"><table><tbody>${fp.exactScores.slice(0, 6).map((s) => `<tr><td><b>${s.score}</b></td><td class="num">${pct(s.probability)}</td><td class="num muted">quota equa ${odds(100 / s.probability)}</td></tr>`).join("")}</tbody></table></div></div>
      <div class="card"><h2>Calciatori chiave</h2>
        ${[[m.home, m.players.home], [m.away, m.players.away]].map(([t, ps]) => `<h3 style="margin-top:10px"><span class="team">${crest(t)}${esc(t.name)}</span></h3>
          ${ps.length ? `<div class="table-wrap"><table><tbody>${ps.map((p) => `<tr><td>${esc(p.name)}</td><td class="num">${p.goals} gol</td><td class="num">${p.assists ?? 0} assist</td><td class="num muted">${p.appearances ?? "–"} pres.</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">Nessun marcatore tra i primi del campionato.</p>`}`).join("")}
        ${m.injuries.length ? `<h3 style="margin-top:14px">Indisponibili</h3>${m.injuries.map((i) => `<div class="factor"><b>${esc(i.player.name)} <span class="muted small">${esc(i.team.name)}</span></b><span class="muted">${esc(i.reason || "")} · ${esc(i.type || "")}</span></div>`).join("")}` : ""}
      </div>
    </div>` : ""}
    <div class="grid two section">
      <div class="card"><h2>Ultime partite · ${esc(m.home.name)}</h2>${recentList(m.recent.home, m.home.id)}</div>
      <div class="card"><h2>Ultime partite · ${esc(m.away.name)}</h2>${recentList(m.recent.away, m.away.id)}</div>
    </div>
    ${m.h2h.length ? `<div class="card section"><h2>Precedenti in stagione</h2>${recentList(m.h2h, m.home.id)}</div>` : ""}`;

  document.getElementById("ai-run")?.addEventListener("click", () => runAi(m.id, false));
  document.getElementById("ai-rerun")?.addEventListener("click", () => runAi(m.id, true));
}

async function pagePerformance() {
  const p = await api("/api/performance");
  const tile = (label, r, hint) => `<div class="card kpi"><div class="label">${label}</div><div class="value tnum">${r ? pct(r.rate) : "–"}</div><div class="hint">${r ? `${r.hits} vinti su ${r.total}` : hint || "in raccolta"}</div></div>`;
  $app.innerHTML = `
    <div class="page-head"><div><h1>Performance</h1><p class="sub">Ogni pronostico viene congelato prima del calcio d'inizio e verificato automaticamente a fine partita.</p></div></div>
    <div class="grid kpis">
      ${tile("Pronostico principale", p.main)}${tile("Consiglio di valore", p.best)}${tile("Esito 1X2", p.oneXTwo)}
      ${tile("Under/Over 2.5", p.over25)}${tile("Goal/NoGoal", p.btts)}${tile("★ Pronostici AI", p.ai, "nessuna analisi AI verificata")}
    </div>
    <div class="grid two">
      <div class="card"><h2>Per fascia di affidabilità</h2><div class="table-wrap"><table><thead><tr><th>Affidabilità</th><th class="num">Verificati</th><th class="num">Vinti</th></tr></thead>
        <tbody>${p.byConfidence.map((b) => `<tr><td>${b.range}</td><td class="num">${b.total ?? 0}</td><td class="num">${b.rate != null ? pct(b.rate) : "–"}</td></tr>`).join("")}</tbody></table></div>
        <p class="muted small">${p.settled} pronostici verificati${p.backfilled ? ` (di cui ${p.backfilled} con verifica retroattiva: calcolati usando solo le partite precedenti)` : ""} · ${p.pending} in attesa del risultato.</p></div>
      <div class="card"><h2>Modelli per campionato (backtest)</h2><div class="table-wrap"><table><thead><tr><th>Campionato</th><th class="num">Gen.</th><th class="num">Test</th><th class="num">1X2</th><th class="num">U/O 2.5</th><th class="num">vs baseline</th></tr></thead>
        <tbody>${p.models.sort((a, b) => b.accuracy1x2 - a.accuracy1x2).map((x) => `<tr><td><a href="#/league/${encodeURIComponent(x.id)}">${esc(x.name)}</a> <span class="muted small">${esc(x.country)}</span></td><td class="num">${x.generation}</td><td class="num">${x.tested}</td><td class="num">${pct(x.accuracy1x2)}</td><td class="num">${pct(x.accuracyOver25)}</td><td class="num">${x.improvementVsBaseline > 0 ? "+" : ""}${pct(x.improvementVsBaseline)}</td></tr>`).join("") || `<tr><td colspan="6" class="muted">Nessun modello calibrato.</td></tr>`}</tbody></table></div></div>
    </div>
    <div class="card section"><h2>Ultimi pronostici verificati</h2>
      ${p.recent.length ? `<div class="table-wrap"><table><thead><tr><th>Data</th><th>Partita</th><th class="num">Risultato</th><th>Pronostico</th><th class="num">Prob.</th><th>Esito</th></tr></thead><tbody>
        ${p.recent.map((r) => `<tr><td class="muted">${fmtShort(r.date)}</td><td><a href="#/match/${encodeURIComponent(r.matchId)}">${esc(r.home)} - ${esc(r.away)}</a></td><td class="num"><b>${esc(r.score)}</b></td><td>${esc(r.mainPick.label)}</td><td class="num">${pct(r.mainPick.probability)}</td><td>${outcomeBadge(r.hitMain)}${r.backfilled ? ` <span class="badge" title="Pronostico ricalcolato con i soli dati precedenti alla partita">retroattivo</span>` : ""}</td></tr>`).join("")}
      </tbody></table></div>` : `<div class="empty">I primi pronostici verranno verificati al termine delle prossime partite.</div>`}
    </div>`;
}

// ---------------------------------------------------------------- Router
// Router: usa l'hash dell'indirizzo, oppure (demo incorporata) un percorso tenuto in memoria.
const memoryRouter = Boolean(globalThis.russobetMemoryRouter);
let memoryPath = "";
const currentPath = () => (memoryRouter ? memoryPath : location.hash.replace(/^#\/?/, ""));
function navigate(path) {
  if (memoryRouter) { memoryPath = path; window.scrollTo(0, 0); route(); }
  else location.hash = "#/" + path;
}
document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#/"], a[href="#"]');
  if (!a || !memoryRouter) return;
  e.preventDefault();
  navigate(a.getAttribute("href").replace(/^#\/?/, ""));
});

async function route() {
  const hash = currentPath();
  const [name, ...rest] = hash.split("/");
  const arg = decodeURIComponent(rest.join("/"));
  document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("active", a.dataset.route === (name === "league" ? "leagues" : name === "match" ? "" : name || "home")));
  try {
    if (!name) await pageHome();
    else if (name === "leagues") await pageLeagues();
    else if (name === "league") await pageLeague(arg);
    else if (name === "match") await pageMatch(arg);
    else if (name === "performance") await pagePerformance();
    else $app.innerHTML = `<div class="empty">Pagina non trovata.</div>`;
  } catch (err) {
    $app.innerHTML = `<div class="empty">Impossibile caricare i dati: ${esc(err.message)}</div>`;
  }
}

// Tooltip per barre di probabilità e mappa dei risultati
document.addEventListener("mouseover", (e) => {
  const el = e.target.closest("[data-tip]");
  if (!el) { $tip.style.opacity = 0; return; }
  $tip.textContent = el.dataset.tip;
  $tip.style.opacity = 1;
});
document.addEventListener("mousemove", (e) => {
  $tip.style.left = Math.min(window.innerWidth - $tip.offsetWidth - 8, e.clientX + 12) + "px";
  $tip.style.top = e.clientY + 14 + "px";
});

if (!memoryRouter) window.addEventListener("hashchange", () => { window.scrollTo(0, 0); route(); });
await refreshStatus();
route();
setInterval(refreshStatus, 30000);
