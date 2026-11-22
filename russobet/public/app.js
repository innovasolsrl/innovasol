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
const send = (url, body, method = "POST") =>
  api(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* archiviazione non disponibile */ } },
};
const money = (v) => (v == null ? "–" : `${Number(v).toFixed(2).replace(".", ",")} €`);
const signed = (v) => (v == null ? "–" : `${v > 0 ? "+" : ""}${Number(v).toFixed(1).replace(".", ",")}%`);
// Le schede partita mostrate vengono ricordate per riempire la schedina senza nuove richieste.
const cardCache = new Map();
const remember = (m) => { cardCache.set(m.id, m); return m; };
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

function oddButton(m, key, label, o, fallback) {
  const val = o?.value;
  const price = o?.odds ?? null;
  const tip = o ? `Miglior quota ${odds(price)} (${o.bookmaker}) · vantaggio ${signed(o.edge)}` : `Quota equa RussoBet ${odds(fallback)}`;
  return `<button class="ob ${val ? "val" : ""} ${inSlip(m.id, key) ? "on" : ""}" data-add="${esc(m.id)}|${key}" data-tip="${esc(tip)}" ${m.status !== "NS" || Date.parse(m.date) < Date.now() ? "disabled" : ""}>
    <span>${label}</span><b class="tnum">${price ? odds(price) : `<i>${odds(fallback)}</i>`}</b></button>`;
}

function matchRow(m, { showLeague = true } = {}) {
  remember(m);
  const p = m.prediction;
  const live = m.status === "LIVE";
  const done = m.status === "FT";
  const score = (side) => (done || live) && m.goals[side] != null ? `<span class="score tnum">${m.goals[side]}</span>` : "";
  const o = m.odds;
  const fair = (v) => (v ? 100 / v : null);
  return `<div class="match" data-href="match/${encodeURIComponent(m.id)}" tabindex="0" role="link" aria-label="${esc(m.home.name)} - ${esc(m.away.name)}">
    <div class="when">${done ? `<b>${fmtShort(m.date)}</b>Finale` : live ? `<b>${m.elapsed ? m.elapsed + "'" : "LIVE"}</b><span class="badge live">● In corso</span>` : `<b>${fmtTime(m.date)}</b>${fmtShort(m.date)}`}</div>
    <div class="teams">
      ${showLeague && m.league ? `<span class="league-tag">${leagueIcon(m.league)}${esc(m.league.country)} · ${esc(m.league.name)}</span>` : ""}
      <div class="team">${crest(m.home)}<span class="name">${esc(m.home.name)}</span>${score("home")}</div>
      <div class="team">${crest(m.away)}<span class="name">${esc(m.away.name)}</span>${score("away")}</div>
    </div>
    <div class="probs">${p ? probBar(p.probabilities) + (done ? confMeter(p.confidence) : `<div class="obs">${oddButton(m, "1", "1", o?.["1"], fair(p.probabilities.home))}${oddButton(m, "X", "X", o?.X, fair(p.probabilities.draw))}${oddButton(m, "2", "2", o?.["2"], fair(p.probabilities.away))}</div>`) : `<span class="muted small">Pronostico non disponibile</span>`}</div>
    <div class="pick">${p ? `<span class="tag">${esc(p.mainPick.key)}</span><span class="pct">${pct(p.mainPick.probability)} · affidabilità ${p.confidence}</span>` : ""}
      ${o?.topValue && !done ? `<span class="badge val" data-tip="${esc(`${o.topValue.label} a ${odds(o.topValue.odds)} (${o.topValue.bookmaker})`)}">◆ Value ${esc(o.topValue.key)} ${signed(o.topValue.edge)}</span>` : ""}
      ${m.ai ? `<span class="badge ai">★ Santo: ${esc(m.ai.pick.market)}</span>` : ""}
      ${m.outcome ? outcomeBadge(m.outcome.hitMain) : ""}</div>
  </div>`;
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

// ---------------------------------------------------------------- Account
let me = null;
async function refreshMe() {
  try { me = await api("/api/me"); } catch { me = null; }
  const box = document.getElementById("userbox");
  if (box) box.innerHTML = me
    ? `<a class="user-chip" href="#/profile" title="Il tuo profilo"><span class="avatar">${esc(me.name.slice(0, 1).toUpperCase())}</span><span class="uname">${esc(me.name)}</span></a>`
    : `<a class="btn sm" href="#/login">Accedi</a>`;
}

// ---------------------------------------------------------------- Schedina
// La schedina è un promemoria: RussoBet non accetta scommesse.
let slip = store.get("rb-slip", []);
const inSlip = (matchId, key) => slip.some((s) => s.matchId === matchId && s.key === key);
function slipAdd(matchId, key) {
  const m = cardCache.get(matchId);
  if (!m) return;
  if (inSlip(matchId, key)) slip = slip.filter((s) => !(s.matchId === matchId && s.key === key));
  else {
    slip = slip.filter((s) => s.matchId !== matchId);
    const o = m.odds?.[key];
    const probs = { "1": m.prediction?.probabilities.home, X: m.prediction?.probabilities.draw, "2": m.prediction?.probabilities.away };
    const prob = m.detailRows?.[key]?.probability ?? o?.prob ?? probs[key];
    slip.push({ matchId, key, label: m.detailRows?.[key]?.label || key, home: m.home.name, away: m.away.name, date: m.date,
      odds: m.detailRows?.[key]?.best ?? o?.odds ?? null, probability: prob ?? null });
  }
  store.set("rb-slip", slip);
  renderSlip();
  document.querySelectorAll(`[data-add="${CSS.escape(matchId)}|${CSS.escape(key)}"]`).forEach((b) => b.classList.toggle("on", inSlip(matchId, key)));
  document.querySelectorAll(`[data-add^="${CSS.escape(matchId)}|"]`).forEach((b) => b.classList.toggle("on", inSlip(matchId, b.dataset.add.split("|")[1])));
}
function slipStats(list, stake) {
  let o = 1, p = 1, complete = true;
  for (const s of list) { if (s.odds) o *= s.odds; else complete = false; p *= (s.probability ?? 0) / 100; }
  return { odds: complete && list.length ? o : null, prob: list.length ? p : null, ev: complete && list.length ? p * o - 1 : null, ret: complete && list.length && stake ? stake * o : null };
}
function renderSlip() {
  const fab = document.getElementById("slip-fab");
  const panel = document.getElementById("slip");
  if (!fab || !panel) return;
  fab.querySelector("b").textContent = slip.length;
  fab.hidden = !slip.length && panel.hidden;
  const stake = Number(store.get("rb-stake", 5)) || 0;
  const st = slipStats(slip, stake);
  panel.querySelector(".slip-body").innerHTML = slip.length ? `
    ${slip.map((s) => `<div class="slip-row"><div><b>${esc(s.label)}</b> <span class="muted small">${esc(s.home)} - ${esc(s.away)}</span>
      <div class="small muted">${fmtShort(s.date)} ${fmtTime(s.date)} · prob. ${pct(s.probability)}</div></div>
      <div class="tnum slip-odds">${odds(s.odds)}</div><button class="x" data-remove="${esc(s.matchId)}|${esc(s.key)}" aria-label="Rimuovi">×</button></div>`).join("")}
    <div class="slip-sum">
      <div class="kv"><span>Selezioni</span><b>${slip.length}${slip.length > 1 ? " (multipla)" : ""}</b>
      <span>Quota totale</span><b class="tnum">${odds(st.odds)}</b>
      <span>Probabilità RussoBet</span><b class="tnum">${pct(st.prob != null ? st.prob * 100 : null)}</b>
      <span>Valore atteso</span><b class="tnum ${st.ev > 0 ? "pos" : st.ev < 0 ? "neg" : ""}">${signed(st.ev != null ? st.ev * 100 : null)}</b></div>
      <label class="stake">Importo indicativo <input class="input" id="slip-stake" type="number" min="0" step="1" value="${stake}"> €</label>
      <div class="kv"><span>Vincita potenziale</span><b class="tnum">${money(st.ret)}</b></div>
      ${slip.length > 3 ? `<p class="warn small">Con ${slip.length} selezioni la probabilità complessiva scende al ${pct(st.prob * 100)}.</p>` : ""}
      <div class="row-btns"><button class="btn" id="slip-save">Salva nel profilo</button><button class="btn ghost" id="slip-clear">Svuota</button></div>
      <p class="muted small" id="slip-msg">RussoBet non accetta scommesse: la schedina è un promemoria con quote e probabilità.</p>
    </div>` : `<p class="muted">Tocca una quota per aggiungere un pronostico alla schedina.</p>`;
  const inp = panel.querySelector("#slip-stake");
  if (inp) inp.onchange = () => { store.set("rb-stake", Number(inp.value) || 0); renderSlip(); };
  const save = panel.querySelector("#slip-save");
  if (save) save.onclick = async () => {
    if (!me) { panel.hidden = true; navigate("login"); return; }
    save.disabled = true;
    try {
      const saved = await send("/api/me/slips", { selections: slip.map((s) => ({ matchId: s.matchId, key: s.key })), stake: Number(store.get("rb-stake", 5)) || 0 });
      slip = []; store.set("rb-slip", slip); renderSlip(); route();
      panel.querySelector(".slip-body").insertAdjacentHTML("afterbegin", `<div class="saved-box"><p class="ok">✓ Pronostico salvato nel tuo profilo.</p><div class="row-btns"><button class="btn" id="slip-ticket">⤓ Scarica il pronostico</button><button class="btn ghost" id="slip-share">Condividi in Community</button></div></div>`);
      document.getElementById("slip-share").onclick = () => { cmState.preselect = saved.id; panel.hidden = true; renderSlip(); navigate("community"); };
      document.getElementById("slip-ticket").onclick = () => openTicket(saved);
    } catch (err) {
      save.disabled = false;
      panel.querySelector("#slip-msg").textContent = err.message;
    }
  };
  const clear = panel.querySelector("#slip-clear");
  if (clear) clear.onclick = () => { slip = []; store.set("rb-slip", slip); renderSlip(); document.querySelectorAll(".ob.on, .add.on").forEach((b) => b.classList.remove("on")); };
}
function mountSlip() {
  document.body.insertAdjacentHTML("beforeend", `
    <button class="slip-fab" id="slip-fab" hidden>Schedina <b>0</b></button>
    <aside class="slip" id="slip" hidden aria-label="Schedina"><div class="slip-head"><h2>Schedina</h2><button class="x" id="slip-close" aria-label="Chiudi">×</button></div><div class="slip-body"></div></aside>`);
  document.getElementById("slip-fab").onclick = () => { const p = document.getElementById("slip"); p.hidden = !p.hidden; renderSlip(); };
  document.getElementById("slip-close").onclick = () => { document.getElementById("slip").hidden = true; renderSlip(); };
  renderSlip();
}

document.addEventListener("click", (e) => {
  const add = e.target.closest("[data-add]");
  if (add) { e.preventDefault(); e.stopPropagation(); const [id, key] = add.dataset.add.split("|"); slipAdd(id, key); return; }
  const rm = e.target.closest("[data-remove]");
  if (rm) { const [id, key] = rm.dataset.remove.split("|"); slipAdd(id, key); return; }
  const card = e.target.closest("[data-href]");
  if (card && !e.target.closest("a, button, input, select, textarea")) navigate(card.dataset.href);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.matches?.("[data-href]")) navigate(e.target.dataset.href);
});

// ---------------------------------------------------------------- Pagine
const state = { range: "3", league: "", q: "", minConf: 0 };

async function pageHome() {
  const [preds, leagues, perf, values] = await Promise.all([api("/api/predictions?days=7"), api("/api/leagues"), api("/api/performance"), api("/api/value-bets?days=3")]);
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
    ${leagueCarousel(leagues)}
    ${leagueTicker(leagues)}
    <div class="page-head"><div><h1>Pronostici calcio</h1><p class="sub">Percentuali di vincita calcolate su classifica, partite giocate, forma, squadre e calciatori, confrontate con le quote dei bookmaker. Aggiornamento automatico.</p></div></div>
    <div class="grid kpis">
      <div class="card kpi"><div class="label">Campionati monitorati</div><div class="value tnum">${leagues.length}</div><div class="hint">${new Set(leagues.map((l) => l.country)).size} nazioni e competizioni</div></div>
      <div class="card kpi"><div class="label">Partite pronosticate</div><div class="value tnum">${upcoming.length}</div><div class="hint">nei prossimi 7 giorni</div></div>
      <div class="card kpi"><div class="label">Precisione modello 1X2</div><div class="value tnum">${wAcc ? pct(wAcc) : "–"}</div><div class="hint">backtest su ${models.reduce((s, m) => s + m.tested, 0)} partite già giocate</div></div>
      <div class="card kpi"><div class="label">Pronostici vinti (storico)</div><div class="value tnum">${perf.main ? pct(perf.main.rate) : "–"}</div><div class="hint">${perf.main ? `${perf.main.hits} su ${perf.main.total} verificati` : "in raccolta: si aggiorna a fine partita"}</div></div>
    </div>
    ${values.length ? `<div class="section-head"><h2>Value bet in evidenza</h2><a class="muted" href="#/value">Tutti i ${values.length} value bet →</a></div>
      <div class="grid three" style="margin-bottom:24px">${values.slice(0, 3).map((v) => valueCard(v)).join("")}</div>` : ""}
    ${top.length ? `<h2>Le migliori occasioni</h2><div class="grid three">${top.map((m) => `
      <a class="card" href="#/match/${encodeURIComponent(remember(m).id)}">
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
  startCarousel();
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
    if (statusData?.aiNote) return `<div class="card ai-box"><h2>★ Analisi di Santo</h2><p class="muted">${esc(statusData.aiNote)}</p></div>`;
    return `<div class="card ai-box"><h2>★ Analisi di Santo</h2><p class="muted">Santo, l'analista AI di RussoBet, non è attivo su questo server. Imposta <code>ANTHROPIC_API_KEY</code> nel file <code>.env</code> per ottenere una ricerca approfondita su squadre e calciatori (infortuni, formazioni, motivazioni) e un pronostico ragionato.</p></div>`;
  }
  if (!a) {
    return `<div class="card ai-box" id="aibox"><h2>★ Analisi di Santo</h2>
      <p class="sub">L'AI esegue una ricerca web aggiornata su squadre e calciatori, la incrocia con il modello statistico e produce un pronostico motivato.</p>
      <button class="btn" id="ai-run" style="margin-top:12px">Chiedi l'analisi a Santo</button><div id="ai-steps" class="steps" style="margin-top:12px"></div></div>`;
  }
  return `<div class="card ai-box"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
      <h2 style="margin:0">★ Analisi di Santo</h2><span class="muted small">${esc(a.model)} · ${new Date(a.createdAt).toLocaleString("it-IT")}</span></div>
    <div class="grid two" style="margin-top:14px">
      <div><h3>Probabilità corrette da Santo</h3>${probBar(a.probabilities, { large: true })}
        <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <span>Pronostico di Santo:</span><span class="pick"><span class="tag">${esc(a.pick.market)}</span></span><b>${esc(a.pick.label)}</b><span class="muted">${pct(a.pick.probability)}</span>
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

function oddsSection(m, fp) {
  const o = fp.odds;
  // Righe dei mercati: servono alla schedina per mostrare quota e probabilità corrette.
  m.detailRows = Object.fromEntries((o?.rows || []).map((r) => [r.key, r]));
  for (const mk of fp.markets) if (!m.detailRows[mk.key]) m.detailRows[mk.key] = { label: mk.label, probability: mk.probability, best: null };
  remember(m);
  if (!o) {
    return `<div class="card section"><h2>Quote</h2><p class="muted">Quote dei bookmaker non disponibili per questa partita${statusData?.odds?.enabled ? "" : " (imposta ODDS_API_KEY per attivarle)"}. Puoi comunque aggiungere i pronostici alla schedina con la quota equa RussoBet.</p>
      <div class="markets">${fp.markets.slice(0, 6).map((x) => `<button class="add ${inSlip(m.id, x.key) ? "on" : ""}" data-add="${esc(m.id)}|${esc(x.key)}">${esc(x.label)} <b>${pct(x.probability)}</b></button>`).join("")}</div></div>`;
  }
  const userStake = (r) => (me && r.value ? money((me.settings.bankroll * r.stakePct) / 100) : r.value ? `${String(r.stakePct).replace(".", ",")}% bankroll` : "–");
  return `<div class="card section"><div class="card-head"><h2>Quote e valore</h2>
      <span class="muted small">${o.bookmakers.length} bookmaker · margine ${o.margins.map((g) => `${g.markets.join("/")} ${String(g.margin).replace(".", ",")}%`).join(" · ")}</span></div>
    ${o.topValue ? `<div class="value-hero"><span class="badge val">◆ Value bet</span> <b>${esc(o.topValue.label)}</b> a <b class="tnum">${odds(o.topValue.best)}</b> (${esc(o.topValue.bestBookmaker)}) · probabilità RussoBet ${pct(o.topValue.probability)} contro ${pct(o.topValue.impliedProbability)} implicita nella quota · vantaggio <b>${signed(o.topValue.edge)}</b> · puntata suggerita ${userStake(o.topValue)}</div>` : `<p class="muted">Nessun value bet: le quote attuali sono in linea con le probabilità stimate.</p>`}
    <div class="table-wrap"><table class="odds-table">
      <thead><tr><th>Mercato</th><th class="num">Miglior quota</th><th>Bookmaker</th><th class="num">Media</th><th class="num">Movimento</th><th class="num">Prob. RussoBet</th><th class="num">Prob. mercato</th><th class="num">Vantaggio</th><th class="num">Puntata</th><th></th></tr></thead>
      <tbody>${o.rows.map((r) => `<tr class="${r.value ? "is-value" : ""}">
        <td><b>${esc(r.label)}</b>${r.value ? ` <span class="badge val">◆</span>` : ""}${r.anomaly ? ` <span class="badge" title="Vantaggio troppo alto per essere credibile: verifica la quota">verifica</span>` : ""}</td>
        <td class="num"><b>${odds(r.best)}</b></td><td class="muted small">${esc(r.bestBookmaker)}</td><td class="num">${odds(r.avg)}</td>
        <td class="num ${r.movement > 0 ? "up" : r.movement < 0 ? "down" : ""}" title="Quota media rispetto all'apertura (${odds(r.opening)})">${r.movement == null ? "–" : `${r.movement > 0 ? "▲" : r.movement < 0 ? "▼" : "="} ${signed(r.movement)}`}</td>
        <td class="num">${pct(r.probability)}</td><td class="num muted">${pct(r.marketProbability)}</td>
        <td class="num ${r.edge > 0 ? "pos" : "neg"}">${signed(r.edge)}</td><td class="num">${userStake(r)}</td>
        <td><button class="add sm ${inSlip(m.id, r.key) ? "on" : ""}" data-add="${esc(m.id)}|${esc(r.key)}" aria-label="Aggiungi ${esc(r.label)} alla schedina">+</button></td></tr>`).join("")}</tbody></table></div>
    <p class="muted small">Probabilità RussoBet = ${Math.round((1 - o.marketWeight) * 100)}% modello statistico + ${Math.round(o.marketWeight * 100)}% mercato senza margine (peso calibrato automaticamente sui pronostici verificati). Vantaggio = probabilità × quota − 1. Puntata = Kelly frazionato, massimo 5% del bankroll.</p>
    <details><summary class="muted">Quote di tutti i bookmaker</summary><div class="table-wrap"><table><thead><tr><th>Bookmaker</th>${o.rows.map((r) => `<th class="num">${esc(r.key)}</th>`).join("")}</tr></thead>
      <tbody>${o.bookmakers.map((b) => `<tr><td>${esc(b.title)}</td>${o.rows.map((r) => `<td class="num ${b.markets[r.key] === r.best ? "best" : ""}">${odds(b.markets[r.key])}</td>`).join("")}</tr>`).join("")}</tbody></table></div></details>
  </div>`;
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
          ${m.aiAnalysis ? `<div class="model-row"><span style="color:var(--gold)">★ Santo</span>${probBar(m.aiAnalysis.probabilities)}</div>` : ""}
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
    ${fp ? oddsSection(m, fp) : ""}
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

function moneyTile(label, r) {
  return `<div class="card kpi"><div class="label">${label}</div><div class="value tnum ${r ? (r.roi >= 0 ? "pos" : "neg") : ""}">${r ? signed(r.roi) : "–"}</div>
    <div class="hint">${r ? `${r.bets} puntate · ${r.wins} vinte · quota media ${odds(r.avgOdds)} · ${r.profit >= 0 ? "+" : ""}${String(r.profit).replace(".", ",")} unità` : "servono partite concluse con quote registrate"}</div></div>`;
}

async function pagePerformance() {
  const p = await api("/api/performance");
  const tile = (label, r, hint) => `<div class="card kpi"><div class="label">${label}</div><div class="value tnum">${r ? pct(r.rate) : "–"}</div><div class="hint">${r ? `${r.hits} vinti su ${r.total}` : hint || "in raccolta"}</div></div>`;
  $app.innerHTML = `
    <div class="page-head"><div><h1>Performance</h1><p class="sub">Ogni pronostico viene congelato prima del calcio d'inizio e verificato automaticamente a fine partita.</p></div></div>
    <div class="grid kpis">
      ${tile("Pronostico principale", p.main)}${tile("Consiglio di valore", p.best)}${tile("Esito 1X2", p.oneXTwo)}
      ${tile("Under/Over 2.5", p.over25)}${tile("Goal/NoGoal", p.btts)}${tile("★ Pronostici di Santo", p.ai, "nessuna analisi di Santo verificata")}
    </div>
    <h2>Rendimento con le quote</h2>
    <div class="grid kpis">
      ${moneyTile("ROI value bet", p.valueBets)}${moneyTile("ROI pronostico principale", p.mainPickMoney)}
    </div>
    <p class="muted small" style="margin-top:-12px;margin-bottom:24px">Simulazione con puntata fissa di 1 unità alla miglior quota disponibile prima della partita. I risultati passati non garantiscono quelli futuri.</p>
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

// ---------------------------------------------------------------- Pronostico scaricabile (PNG / PDF)
function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function fitText(ctx, text, maxW) {
  let t = String(text);
  if (ctx.measureText(t).width <= maxW) return t;
  while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
}

async function drawTicket(s) {
  const W = 1080, PAD = 64, ROW = 168;
  const H = 300 + s.selections.length * ROW + 380 + 150;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  const font = (w, px) => `${w} ${px}px Inter, "Segoe UI", Arial, sans-serif`;
  try { await document.fonts?.ready; } catch { /* font di sistema */ }

  // Sfondo e intestazione
  ctx.fillStyle = "#0a0f1c"; ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, W, 260);
  g.addColorStop(0, "#c4142c"); g.addColorStop(1, "#5b0a16");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, 250);
  ctx.fillStyle = "rgba(245,179,1,.9)"; ctx.fillRect(0, 250, W, 6);
  const logo = await loadImage(document.querySelector(".brand img")?.src || "/logo.svg");
  if (logo) ctx.drawImage(logo, PAD, 52, 92, 92);
  ctx.fillStyle = "#fff"; ctx.font = font(800, 54); ctx.fillText("Russo", PAD + 116, 112);
  const rw = ctx.measureText("Russo").width;
  ctx.fillStyle = "#f5b301"; ctx.fillText("Bet", PAD + 116 + rw, 112);
  ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = font(600, 26); ctx.fillText("Pronostici calcio professionali", PAD + 118, 150);
  ctx.textAlign = "right";
  ctx.fillStyle = "#fff"; ctx.font = font(800, 34);
  ctx.fillText(s.selections.length > 1 ? `MULTIPLA ×${s.selections.length}` : "SINGOLA", W - PAD, 100);
  ctx.font = font(500, 24); ctx.fillStyle = "rgba(255,255,255,.85)";
  ctx.fillText(`Codice RB-${String(s.id).slice(0, 8).toUpperCase()}`, W - PAD, 140);
  ctx.fillText(new Date(s.createdAt || Date.now()).toLocaleString("it-IT", { dateStyle: "medium", timeStyle: "short" }), W - PAD, 176);
  ctx.textAlign = "left";
  ctx.fillStyle = "#fff"; ctx.font = font(800, 40); ctx.fillText("Il mio pronostico", PAD, 222);

  // Selezioni
  let y = 300;
  for (const x of s.selections) {
    roundRect(ctx, PAD, y - 14, W - PAD * 2, ROW - 18, 22);
    ctx.fillStyle = "#121a2b"; ctx.fill();
    ctx.strokeStyle = "#26324f"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#8591ad"; ctx.font = font(600, 22);
    ctx.fillText(fitText(ctx, `${x.league || ""} · ${new Date(x.date).toLocaleString("it-IT", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`, 640), PAD + 28, y + 24);
    ctx.fillStyle = "#eef1f7"; ctx.font = font(700, 32);
    ctx.fillText(fitText(ctx, `${x.home} - ${x.away}`, 680), PAD + 28, y + 66);
    ctx.fillStyle = "#f5b301"; ctx.font = font(800, 30);
    const label = fitText(ctx, x.label, 470);
    ctx.fillText(label, PAD + 28, y + 110);
    const lw = ctx.measureText(label).width;
    ctx.fillStyle = "#b3bdd3"; ctx.font = font(500, 22);
    ctx.fillText(fitText(ctx, `prob. ${pct(x.probability)}${x.bookmaker ? ` · ${x.bookmaker}` : ""}`, 640 - lw), PAD + 28 + lw + 18, y + 108);
    ctx.textAlign = "right";
    ctx.fillStyle = "#eef1f7"; ctx.font = font(800, 52);
    ctx.fillText(x.odds ? odds(x.odds) : "–", W - PAD - 28, y + 76);
    if (x.status && x.status !== "in attesa") {
      const col = x.status === "vinta" ? "#22c55e" : x.status === "persa" ? "#f04444" : "#8591ad";
      ctx.fillStyle = col; ctx.font = font(800, 22);
      ctx.fillText(`${x.status.toUpperCase()}${x.score ? ` · ${x.score}` : ""}`, W - PAD - 28, y + 112);
    } else {
      ctx.fillStyle = "#8591ad"; ctx.font = font(600, 20); ctx.fillText("quota", W - PAD - 28, y + 110);
    }
    ctx.textAlign = "left";
    y += ROW;
  }

  // Riepilogo
  const boxY = y + 6;
  roundRect(ctx, PAD, boxY, W - PAD * 2, 330, 24);
  const gb = ctx.createLinearGradient(0, boxY, 0, boxY + 330);
  gb.addColorStop(0, "#18223a"); gb.addColorStop(1, "#121a2b");
  ctx.fillStyle = gb; ctx.fill();
  ctx.strokeStyle = "rgba(245,179,1,.55)"; ctx.lineWidth = 2; ctx.stroke();
  const rows = [
    ["Quota totale", odds(s.combinedOdds)],
    ["Probabilità RussoBet", pct(s.probability)],
    ["Valore atteso", signed(s.expectedValue)],
    ["Importo indicativo", money(s.stake)],
  ];
  rows.forEach(([k, v], i) => {
    const ry = boxY + 62 + i * 52;
    ctx.fillStyle = "#b3bdd3"; ctx.font = font(500, 28); ctx.fillText(k, PAD + 32, ry);
    ctx.textAlign = "right"; ctx.fillStyle = "#eef1f7"; ctx.font = font(800, 30); ctx.fillText(v, W - PAD - 32, ry); ctx.textAlign = "left";
  });
  ctx.fillStyle = "#26324f"; ctx.fillRect(PAD + 32, boxY + 250, W - PAD * 2 - 64, 2);
  ctx.fillStyle = "#eef1f7"; ctx.font = font(700, 30); ctx.fillText("Vincita potenziale", PAD + 32, boxY + 300);
  ctx.textAlign = "right"; ctx.fillStyle = "#f5b301"; ctx.font = font(800, 44); ctx.fillText(money(s.potentialReturn), W - PAD - 32, boxY + 304); ctx.textAlign = "left";
  if (s.status && s.status !== "in attesa") {
    ctx.save(); ctx.translate(W - 250, 330); ctx.rotate(-0.18);
    ctx.strokeStyle = s.status === "vinta" ? "#22c55e" : "#f04444"; ctx.lineWidth = 6;
    roundRect(ctx, -140, -50, 280, 100, 18); ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle; ctx.font = font(800, 54); ctx.textAlign = "center"; ctx.fillText(s.status.toUpperCase(), 0, 20);
    ctx.restore();
  }

  // Piè di pagina
  ctx.fillStyle = "#8591ad"; ctx.font = font(500, 21); ctx.textAlign = "center";
  ctx.fillText("Pronostico creato con RussoBet · RussoBet non accetta scommesse.", W / 2, H - 104);
  ctx.fillText("Le percentuali sono stime, non garanzie di vincita.", W / 2, H - 72);
  ctx.fillText("Gioco vietato ai minori di 18 anni · Gioca responsabilmente.", W / 2, H - 40);
  ctx.textAlign = "left";
  return c;
}

// PDF di una pagina con l'immagine del biglietto (JPEG), generato senza librerie.
function pdfFromCanvas(canvas) {
  const b64 = canvas.toDataURL("image/jpeg", 0.92).split(",")[1];
  const img = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
  const pw = 595.28, ph = Math.round((pw * canvas.height / canvas.width) * 100) / 100;
  const enc = new TextEncoder();
  const chunks = [];
  const offsets = [];
  let len = 0;
  const push = (part) => { const b = typeof part === "string" ? enc.encode(part) : part; chunks.push(b); len += b.length; };
  const obj = (n, body) => { offsets[n] = len; push(`${n} 0 obj\n`); for (const p of [].concat(body)) push(p); push("\nendobj\n"); };
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  obj(4, [`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`, img, "\nendstream"]);
  const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
  obj(5, [`<< /Length ${content.length} >>\nstream\n`, content, "\nendstream"]);
  const xref = len;
  push(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => `${String(offsets[n]).padStart(10, "0")} 00000 n \n`).join("")}`);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(chunks, { type: "application/pdf" });
}

// Nella demo online i file passano dalla funzione "downloads" della piattaforma (con conferma);
// nella versione installata si usa il normale download del browser.
let downloadsCap;
async function downloadBlob(blob, name) {
  if (window.claude?.use) {
    downloadsCap ??= Promise.resolve(window.claude.use("downloads")).catch(() => null);
    const d = await downloadsCap;
    if (d) {
      try { await d.save({ filename: name, data: blob }); return "saved"; }
      catch (err) { return err?.code === "declined" ? "declined" : "unavailable"; }
    }
    return "unavailable";
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "saved";
}

async function openTicket(slipData) {
  const canvas = await drawTicket(slipData);
  const name = `russobet-pronostico-${String(slipData.id).slice(0, 8)}`;
  const pngBlob = await new Promise((r) => canvas.toBlob(r, "image/png"));
  const file = pngBlob && typeof File === "function" ? new File([pngBlob], `${name}.png`, { type: "image/png" }) : null;
  const canShare = Boolean(file && navigator.canShare?.({ files: [file] }));
  document.getElementById("ticket-modal")?.remove();
  document.body.insertAdjacentHTML("beforeend", `<div class="modal" id="ticket-modal" role="dialog" aria-modal="true" aria-label="Il tuo pronostico">
    <div class="modal-box"><div class="slip-head"><h2>Il tuo pronostico</h2><button class="x" id="tk-close" aria-label="Chiudi">×</button></div>
      <img class="ticket-img" src="${canvas.toDataURL("image/png")}" alt="Biglietto del pronostico RussoBet">
      <div class="row-btns tk-btns"><button class="btn" id="tk-png">Scarica immagine</button><button class="btn ghost" id="tk-pdf">Scarica PDF</button>${canShare ? `<button class="btn ghost" id="tk-share">Condividi</button>` : ""}</div>
      <p class="muted small" id="tk-msg">L'immagine è pronta per WhatsApp, Telegram e social. Il PDF è in formato A4 per stampa e archivio.</p>
    </div></div>`);
  const modal = document.getElementById("ticket-modal");
  const close = () => modal.remove();
  modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
  document.getElementById("tk-close").onclick = close;
  document.addEventListener("keydown", function esc(e) { if (e.key === "Escape") { close(); document.removeEventListener("keydown", esc); } });
  const msg = document.getElementById("tk-msg");
  const after = (r) => {
    if (r === "declined") msg.textContent = "Download annullato.";
    else if (r === "unavailable") msg.textContent = "Il download non è disponibile in questa vista: tieni premuta l'immagine (o clic destro) e scegli «Salva immagine».";
  };
  document.getElementById("tk-png").onclick = async () => pngBlob && after(await downloadBlob(pngBlob, `${name}.png`));
  document.getElementById("tk-pdf").onclick = async () => after(await downloadBlob(pdfFromCanvas(canvas), `${name}.pdf`));
  const share = document.getElementById("tk-share");
  if (share) share.onclick = () => navigator.share({ files: [file], title: "Il mio pronostico RussoBet" }).catch(() => {});
  document.getElementById("tk-close").focus();
}

// ---------------------------------------------------------------- Campionati in movimento
const COUNTRY_COLORS = {
  italia: ["#0b8f3a", "#ce2b37"], italy: ["#0b8f3a", "#ce2b37"], inghilterra: ["#cf142b", "#1d2a5b"], england: ["#cf142b", "#1d2a5b"],
  spagna: ["#c60b1e", "#ffc400"], spain: ["#c60b1e", "#ffc400"], germania: ["#dd0000", "#ffce00"], germany: ["#dd0000", "#ffce00"],
  francia: ["#0055a4", "#ef4135"], france: ["#0055a4", "#ef4135"], brasile: ["#009c3b", "#ffdf00"], brazil: ["#009c3b", "#ffdf00"],
  netherlands: ["#ae1c28", "#21468b"], portugal: ["#006600", "#ff0000"], europe: ["#003399", "#ffcc00"], world: ["#0b5fa5", "#2bb673"],
};
const leagueColors = (l) => COUNTRY_COLORS[String(l.country).toLowerCase()] || [hashColor(l.name), hashColor(l.country + "x")];
const leagueLogo = (l, cls = "") => (l.logo ? `<img class="${cls}" src="${esc(l.logo)}" alt="" loading="lazy">` : `<span class="${cls} ph">${esc(l.flagEmoji || "⚽")}</span>`);

let carouselTimer = null;
function leagueCarousel(leagues) {
  const ls = leagues.filter((l) => l.featured).slice(0, 10);
  if (!ls.length) return "";
  return `<section class="lc" aria-roledescription="carosello" aria-label="Campionati in evidenza">
    <div class="lc-track" id="lc-track">${ls.map((l, i) => {
      const [c1, c2] = leagueColors(l);
      const f = l.featured;
      remember({ ...f, league: l, status: "NS", goals: {}, prediction: { probabilities: f.probabilities, mainPick: f.mainPick } });
      return `<article class="lc-slide" style="--c1:${c1};--c2:${c2}" aria-roledescription="slide" aria-label="${i + 1} di ${ls.length}: ${esc(l.name)}">
        ${l.logo ? `<img class="lc-bg" src="${esc(l.logo)}" alt="">` : ""}
        <div class="lc-info">
          <div class="lc-logo">${leagueLogo(l)}</div>
          <div><div class="lc-country">${esc(l.country)}</div><h2>${esc(l.name)}</h2>
          <div class="lc-meta">${l.leader ? `Capolista <b>${esc(l.leader.team.name)}</b> · ${l.leader.points} pt` : ""}${l.model?.metrics ? ` · modello ${pct(l.model.metrics.accuracy1x2)} di precisione` : ""}</div>
          <a class="btn sm" href="#/league/${encodeURIComponent(l.id)}">Pronostici del campionato</a></div>
        </div>
        <div class="lc-match" data-href="match/${encodeURIComponent(f.id)}" tabindex="0" role="link">
          <div class="lc-kicker">Partita di cartello · ${esc(fmtDay(f.date))} ${fmtTime(f.date)}</div>
          <div class="lc-teams"><span>${crest(f.home)}<b>${esc(f.home.name)}</b></span><span class="vs">vs</span><span>${crest(f.away)}<b>${esc(f.away.name)}</b></span></div>
          ${probBar(f.probabilities)}
          <div class="lc-pick">Pronostico <b>${esc(f.mainPick.label)}</b> · ${pct(f.mainPick.probability)}${f.topValue ? ` <span class="badge val">◆ Value ${esc(f.topValue.key)} a ${odds(f.topValue.odds)}</span>` : ""}</div>
        </div>
      </article>`;
    }).join("")}</div>
    <button class="lc-nav prev" aria-label="Campionato precedente">‹</button><button class="lc-nav next" aria-label="Campionato successivo">›</button>
    <div class="lc-dots">${ls.map((l, i) => `<button aria-label="${esc(l.name)}" data-dot="${i}"></button>`).join("")}</div>
  </section>`;
}

function leagueTicker(leagues) {
  if (leagues.length < 2) return "";
  const item = (l) => `<a class="tk-item" href="#/league/${encodeURIComponent(l.id)}">${leagueLogo(l)}<span>${esc(l.name)}</span></a>`;
  const items = leagues.map(item).join("");
  return `<div class="ticker-row"><div class="ticker" aria-label="Tutti i campionati"><div class="tk-track" style="--dur:${Math.max(25, leagues.length * 4)}s">${items}<span aria-hidden="true" class="tk-dup">${items}</span></div></div><a class="tk-all" href="#/leagues">Tutti i campionati →</a></div>`;
}

function startCarousel() {
  clearInterval(carouselTimer);
  const track = document.getElementById("lc-track");
  if (!track) return;
  const root = track.closest(".lc");
  const n = track.children.length;
  let i = 0;
  const go = (k) => {
    i = (k + n) % n;
    track.style.transform = `translateX(${-i * 100}%)`;
    root.querySelectorAll("[data-dot]").forEach((d, j) => d.setAttribute("aria-current", j === i ? "true" : "false"));
  };
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  let paused = false;
  const play = () => { clearInterval(carouselTimer); if (!reduce && n > 1) carouselTimer = setInterval(() => { if (!paused && !document.hidden) go(i + 1); }, 5500); };
  root.querySelector(".prev").onclick = () => { go(i - 1); play(); };
  root.querySelector(".next").onclick = () => { go(i + 1); play(); };
  root.querySelectorAll("[data-dot]").forEach((d) => (d.onclick = () => { go(Number(d.dataset.dot)); play(); }));
  root.addEventListener("mouseenter", () => (paused = true));
  root.addEventListener("mouseleave", () => (paused = false));
  root.addEventListener("focusin", () => (paused = true));
  root.addEventListener("focusout", () => (paused = false));
  // Scorrimento col dito su mobile.
  let x0 = null;
  root.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; paused = true; }, { passive: true });
  root.addEventListener("touchend", (e) => {
    if (x0 != null) { const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) go(dx < 0 ? i + 1 : i - 1); }
    x0 = null; paused = false; play();
  });
  go(0);
  play();
}

// ---------------------------------------------------------------- Value bet
function valueCard(v) {
  const m = remember(v.match), b = v.bet;
  return `<div class="card value-card" data-href="match/${encodeURIComponent(m.id)}" tabindex="0" role="link">
    <span class="league-tag">${leagueIcon(m.league)}${esc(m.league.name)} · ${fmtShort(m.date)} ${fmtTime(m.date)}</span>
    <div class="vc-teams">${esc(m.home.name)} <span class="muted">-</span> ${esc(m.away.name)}</div>
    <div class="vc-main"><span class="badge val">◆ ${esc(b.label)}</span><span class="vc-odds tnum">${odds(b.best)}</span></div>
    <div class="kv small"><span>Prob. RussoBet / implicita</span><b class="tnum">${pct(b.probability)} / ${pct(b.impliedProbability)}</b>
      <span>Vantaggio</span><b class="tnum pos">${signed(b.edge)}</b>
      <span>Puntata suggerita</span><b class="tnum">${me ? money((me.settings.bankroll * b.stakePct) / 100) : `${String(b.stakePct).replace(".", ",")}% bankroll`}</b>
      <span>Bookmaker</span><b>${esc(b.bestBookmaker)}</b></div>
    <button class="btn ghost sm add-wide ${inSlip(m.id, b.key) ? "on" : ""}" data-add="${esc(m.id)}|${esc(b.key)}">+ Schedina</button>
  </div>`;
}

const valueState = { minEdge: 0 };
async function pageValue() {
  const list = await api("/api/value-bets?days=7");
  for (const v of list) {
    v.match.detailRows = { ...(v.match.detailRows || {}), [v.bet.key]: v.bet };
  }
  const render = () => {
    const shown = list.filter((v) => v.bet.edge >= valueState.minEdge);
    document.getElementById("vlist").innerHTML = shown.length
      ? `<div class="grid three">${shown.map(valueCard).join("")}</div>`
      : `<div class="empty">Nessun value bet con questo vantaggio minimo.</div>`;
    document.querySelectorAll("[data-edge]").forEach((b) => b.classList.toggle("on", Number(b.dataset.edge) === valueState.minEdge));
  };
  $app.innerHTML = `
    <div class="page-head"><div><h1>Value bet</h1><p class="sub">Selezioni in cui la probabilità stimata da RussoBet è più alta di quella implicita nella miglior quota disponibile. Ordinate per vantaggio.</p></div></div>
    ${statusData?.odds?.enabled === false ? `<div class="empty">Le quote non sono attive su questo server: imposta <code>ODDS_API_KEY</code> per ricevere le quote dei bookmaker.</div>` : `
    <div class="filters"><span class="muted small">Vantaggio minimo</span><div class="chips">${[[0, "Tutti"], [8, "≥ 8%"], [15, "≥ 15%"]].map(([k, l]) => `<button data-edge="${k}">${l}</button>`).join("")}</div>
      <span class="muted small">${list.length} value bet nei prossimi 7 giorni</span></div>
    <div id="vlist"></div>
    <p class="muted small section">Il vantaggio è una stima: anche un value bet perde spesso. Conta il rendimento su molte selezioni, non la singola partita. Le puntate suggerite usano il Kelly frazionato del tuo profilo di rischio.</p>`}`;
  document.querySelectorAll("[data-edge]").forEach((b) => (b.onclick = () => { valueState.minEdge = Number(b.dataset.edge); render(); }));
  if (document.getElementById("vlist")) render();
}

// ---------------------------------------------------------------- Accesso e profilo
async function pageAuth(mode) {
  if (me) return navigate("profile");
  const reg = mode === "register";
  $app.innerHTML = `<div class="auth-wrap"><div class="card auth">
    <div class="tabs" style="margin-top:0"><button data-mode="login" class="${reg ? "" : "on"}">Accedi</button><button data-mode="register" class="${reg ? "on" : ""}">Crea account</button></div>
    <h1>${reg ? "Crea il tuo account" : "Bentornato"}</h1>
    <p class="sub">${reg ? "Salva le schedine, imposta bankroll e profilo di rischio, e parla con Santo, l'esperto AI di RussoBet." : "Accedi per le tue schedine e per parlare con Santo."}</p>
    <form id="auth-form" class="fform" novalidate>
      ${reg ? `<label>Nome<input class="input" id="f-name" autocomplete="name" required></label>` : ""}
      <label>Email<input class="input" id="f-email" type="email" autocomplete="email" required></label>
      <label>Password<input class="input" id="f-pass" type="password" autocomplete="${reg ? "new-password" : "current-password"}" minlength="8" required>${reg ? `<span class="muted small">Almeno 8 caratteri.</span>` : ""}</label>
      ${reg ? `<label class="check"><input type="checkbox" id="f-adult"> Dichiaro di avere almeno 18 anni e di aver letto l'avviso sul gioco responsabile.</label>` : ""}
      <button class="btn" type="submit">${reg ? "Crea account" : "Accedi"}</button>
      <p class="form-msg" id="auth-msg" role="alert"></p>
    </form>
    ${statusData?.embedded ? `<p class="muted small">Nella demo online l'account resta salvato solo in questo browser.</p>` : ""}
  </div></div>`;
  document.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => navigate(b.dataset.mode === "register" ? "register" : "login")));
  document.getElementById("auth-form").onsubmit = async (e) => {
    e.preventDefault();
    const msg = document.getElementById("auth-msg");
    const btn = e.target.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      const body = { email: document.getElementById("f-email").value, password: document.getElementById("f-pass").value };
      if (reg) Object.assign(body, { name: document.getElementById("f-name").value, adult: document.getElementById("f-adult").checked });
      await send(reg ? "/api/auth/register" : "/api/auth/login", body);
      await refreshMe();
      navigate(reg ? "santo" : "profile");
    } catch (err) {
      msg.textContent = err.message;
      btn.disabled = false;
    }
  };
}

function slipCard(s) {
  const cls = { vinta: "hit", persa: "miss", "in attesa": "", annullata: "" }[s.status];
  return `<div class="card flat slip-card"><div class="card-head"><b>${s.selections.length > 1 ? `Multipla ×${s.selections.length}` : "Singola"}</b>
      <span class="badge ${cls}">${s.status === "vinta" ? "✓ " : s.status === "persa" ? "✗ " : "◷ "}${esc(s.status)}</span></div>
    ${s.selections.map((x) => `<div class="slip-line"><span>${esc(x.home)} - ${esc(x.away)} <span class="muted small">${fmtShort(x.date)}</span></span>
      <span><b>${esc(x.label)}</b> ${x.score ? `<span class="muted small">(${esc(x.score)})</span>` : ""}</span><span class="tnum">${odds(x.odds)}</span>
      <span class="badge ${x.status === "vinta" ? "hit" : x.status === "persa" ? "miss" : ""}">${esc(x.status)}</span></div>`).join("")}
    <div class="kv small" style="margin-top:8px"><span>Quota totale · probabilità</span><b class="tnum">${odds(s.combinedOdds)} · ${pct(s.probability)}</b>
      <span>Importo · vincita potenziale</span><b class="tnum">${money(s.stake)} · ${money(s.potentialReturn)}</b>
      <span>Valore atteso</span><b class="tnum ${s.expectedValue > 0 ? "pos" : "neg"}">${signed(s.expectedValue)}</b></div>
    <div class="row-btns"><span class="muted small">${s.note ? esc(s.note) + " · " : ""}creata ${s.createdAt ? new Date(s.createdAt).toLocaleString("it-IT") : ""}</span><span class="row-btns">${s.status === "in attesa" ? `<button class="btn ghost sm" data-share="${esc(s.id)}">Condividi</button>` : ""}<button class="btn ghost sm" data-ticket="${esc(s.id)}">⤓ Scarica</button><button class="link-btn" data-del-slip="${esc(s.id)}">Elimina</button></span></div>
  </div>`;
}

async function pageProfile() {
  if (!me) return navigate("login");
  const slips = await api("/api/me/slips");
  const st = me.settings;
  const done = slips.filter((s) => s.status !== "in attesa" && s.stake && s.combinedOdds);
  const staked = done.reduce((a, s) => a + s.stake, 0);
  const won = done.filter((s) => s.status === "vinta").reduce((a, s) => a + s.stake * s.combinedOdds, 0);
  $app.innerHTML = `
    <div class="page-head"><div><h1>Ciao, ${esc(me.name)}</h1><p class="sub">${esc(me.email)} · cliente dal ${new Date(me.createdAt).toLocaleDateString("it-IT")}</p></div>
      <div class="row-btns"><a class="btn" href="#/santo">★ Parla con Santo</a><button class="btn ghost" id="logout">Esci</button></div></div>
    <div class="grid kpis">
      <div class="card kpi"><div class="label">Bankroll</div><div class="value tnum">${money(st.bankroll)}</div><div class="hint">usato per le puntate suggerite</div></div>
      <div class="card kpi"><div class="label">Schedine</div><div class="value tnum">${slips.length}</div><div class="hint">${slips.filter((s) => s.status === "in attesa").length} in attesa</div></div>
      <div class="card kpi"><div class="label">Bilancio schedine chiuse</div><div class="value tnum ${won - staked >= 0 ? "pos" : "neg"}">${done.length ? money(won - staked) : "–"}</div><div class="hint">${done.length} chiuse · importi indicativi</div></div>
    </div>
    <div class="grid two">
      <div class="card"><h2>Impostazioni</h2>
        <form id="settings" class="fform">
          <label>Bankroll (€)<input class="input" id="s-bank" type="number" min="0" step="1" value="${st.bankroll}"></label>
          <label>Profilo di rischio<select class="input" id="s-risk">
            ${[["prudente", "Prudente · Kelly 15%"], ["bilanciato", "Bilanciato · Kelly 25%"], ["aggressivo", "Aggressivo · Kelly 40%"]].map(([k, l]) => `<option value="${k}" ${st.riskProfile === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
          <label>Limite settimanale (€, facoltativo)<input class="input" id="s-limit" type="number" min="0" step="1" value="${st.weeklyLimit ?? ""}" placeholder="Nessun limite"></label>
          <button class="btn" type="submit">Salva impostazioni</button><p class="form-msg" id="s-msg"></p>
        </form>
        <p class="muted small">Santo usa bankroll, profilo e limite per suggerire importi prudenti e per ricordarti il limite che hai scelto.</p>
      </div>
      <div class="card"><h2>Le tue schedine</h2>${slips.length ? slips.map(slipCard).join("") : `<p class="muted">Nessuna schedina salvata. Tocca una quota per iniziare.</p>`}</div>
    </div>`;
  document.getElementById("logout").onclick = async () => { await send("/api/auth/logout", {}); await refreshMe(); navigate(""); };
  document.getElementById("settings").onsubmit = async (e) => {
    e.preventDefault();
    try {
      me = await send("/api/me/settings", { bankroll: document.getElementById("s-bank").value, riskProfile: document.getElementById("s-risk").value, weeklyLimit: document.getElementById("s-limit").value || null }, "PUT");
      document.getElementById("s-msg").textContent = "✓ Impostazioni salvate.";
    } catch (err) { document.getElementById("s-msg").textContent = err.message; }
  };
  document.querySelectorAll("[data-ticket]").forEach((b) => (b.onclick = () => openTicket(slips.find((x) => x.id === b.dataset.ticket))));
  document.querySelectorAll("[data-share]").forEach((b) => (b.onclick = () => { cmState.preselect = b.dataset.share; navigate("community"); }));
  document.querySelectorAll("[data-del-slip]").forEach((b) => (b.onclick = async () => {
    await api(`/api/me/slips/${encodeURIComponent(b.dataset.delSlip)}`, { method: "DELETE" });
    route();
  }));
}

// ---------------------------------------------------------------- Santo
function mdLite(t) {
  const lines = esc(t).split(/\n/);
  let html = "", inList = false;
  for (const raw of lines) {
    const l = raw.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|\s)_(.+?)_(?=\s|$)/g, "$1<i>$2</i>");
    const li = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/);
    if (li) { if (!inList) { html += "<ul>"; inList = true; } html += `<li>${li[1]}</li>`; continue; }
    if (inList) { html += "</ul>"; inList = false; }
    const h = l.match(/^#{1,4}\s+(.*)/);
    html += h ? `<h4>${h[1]}</h4>` : l.trim() ? `<p>${l}</p>` : "";
  }
  return html + (inList ? "</ul>" : "");
}

const SANTO_SUGGESTIONS = [
  "Quali sono i value bet migliori di oggi?",
  "Analizzami la partita più interessante del weekend",
  "Costruiscimi una doppia prudente con quote sotto 1,80",
  "Come stanno andando i pronostici di RussoBet?",
];
let santoConv = null;

async function pageSanto() {
  if (!me) {
    $app.innerHTML = `<div class="santo-intro card">${santoAvatar("lg")}<div><h1>Santo</h1><p class="sub">L'esperto AI di RussoBet ti aiuta a leggere le partite: probabilità, quote, value bet, notizie su squadre e calciatori, e schedine ragionate.</p>
      <div class="row-btns"><a class="btn" href="#/register">Crea un account gratuito</a><a class="btn ghost" href="#/login">Accedi</a></div></div></div>`;
    return;
  }
  const data = await api("/api/santo");
  santoConv = data.current && !data.current.closed ? data.current : null;
  $app.innerHTML = `
    <div class="santo">
      <aside class="santo-side card flat">
        <div class="santo-id">${santoAvatar()}<div><b>Santo</b><div class="muted small">Esperto pronostici RussoBet</div></div></div>
        <button class="btn sm" id="santo-new">+ Nuova conversazione</button>
        <div class="conv-list">${data.conversations.map((c) => `<button class="conv ${santoConv?.id === c.id ? "on" : ""}" data-conv="${esc(c.id)}"><span>${esc(c.title)}</span><span class="muted small">${ago(c.updatedAt)}</span></button>`).join("") || `<p class="muted small">Nessuna conversazione.</p>`}</div>
      </aside>
      <section class="santo-chat card flat">
        ${data.ready ? "" : `<div class="banner-inline">${esc(statusData?.santoNote || "Santo non è ancora attivo su questo server: serve la chiave Anthropic (ANTHROPIC_API_KEY) e il comando npm run santo:setup.")}</div>`}
        <div class="msgs" id="msgs"></div>
        <form id="santo-form" class="santo-form"><textarea class="input" id="santo-input" rows="2" placeholder="Chiedi a Santo un pronostico, un value bet o una schedina…" maxlength="2000"></textarea><button class="btn" type="submit">Invia</button></form>
        <p class="muted small">Santo può sbagliare: verifica sempre quote e notizie. Nessun pronostico è sicuro. Gioca responsabilmente.</p>
      </section>
    </div>`;
  renderMsgs();
  document.getElementById("santo-new").onclick = () => { santoConv = null; document.querySelectorAll(".conv").forEach((b) => b.classList.remove("on")); renderMsgs(); };
  document.querySelectorAll("[data-conv]").forEach((b) => (b.onclick = async () => {
    santoConv = await api(`/api/santo/${encodeURIComponent(b.dataset.conv)}`);
    document.querySelectorAll(".conv").forEach((x) => x.classList.toggle("on", x === b));
    renderMsgs();
  }));
  const form = document.getElementById("santo-form");
  const input = document.getElementById("santo-input");
  input.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } };
  form.onsubmit = (e) => { e.preventDefault(); askSanto(input.value); };
}
const santoAvatar = (size = "") => `<span class="santo-avatar ${size}" aria-hidden="true">S</span>`;

function renderMsgs(pending) {
  const box = document.getElementById("msgs");
  if (!box) return;
  const msgs = santoConv?.messages || [];
  box.innerHTML = (msgs.length ? msgs.map((m) => m.role === "user"
    ? `<div class="msg me"><div class="bubble">${esc(m.text)}</div></div>`
    : `<div class="msg santo-msg">${santoAvatar()}<div class="bubble">${mdLite(m.text)}${m.tools?.length ? `<div class="muted small tools">Dati consultati: ${[...new Set(m.tools)].map(esc).join(", ")}</div>` : ""}</div></div>`).join("")
    : `<div class="msg santo-msg">${santoAvatar()}<div class="bubble"><p>Ciao ${esc(me.name)}, sono <b>Santo</b>. Ti aiuto a leggere le partite con i numeri di RussoBet: probabilità, quote, value bet e notizie su squadre e calciatori. Da dove partiamo?</p>
        <div class="suggest">${SANTO_SUGGESTIONS.map((q) => `<button class="chip-btn" data-ask="${esc(q)}">${esc(q)}</button>`).join("")}</div></div></div>`)
    + (pending ? `<div class="msg me"><div class="bubble">${esc(pending)}</div></div><div class="msg santo-msg">${santoAvatar()}<div class="bubble typing"><span></span><span></span><span></span> Santo sta analizzando i dati…</div></div>` : "");
  box.querySelectorAll("[data-ask]").forEach((b) => (b.onclick = () => askSanto(b.dataset.ask)));
  box.scrollTop = box.scrollHeight;
}

async function askSanto(text) {
  text = String(text || "").trim();
  const input = document.getElementById("santo-input");
  const btn = document.querySelector("#santo-form button");
  if (!text || btn.disabled) return;
  input.value = "";
  btn.disabled = true;
  renderMsgs(text);
  try {
    const isNew = !santoConv?.id;
    const out = await send("/api/santo/chat", { message: text, conversationId: santoConv?.id });
    santoConv = out.conversation;
    if (isNew) { btn.disabled = false; await pageSanto(); return; }
  } catch (err) {
    santoConv = { ...(santoConv || { messages: [] }), messages: [...(santoConv?.messages || []), { role: "user", text }, { role: "santo", text: `⚠ ${err.message}` }] };
  }
  btn.disabled = false;
  renderMsgs();
}

// ---------------------------------------------------------------- Community
const cmState = { filter: "all", tab: "feed", preselect: null, chatTimer: null, lastChat: null };

function slipMini(s) {
  if (!s) return "";
  const st = s.status === "vinta" ? "hit" : s.status === "persa" ? "miss" : "";
  return `<div class="slip-mini">
    ${s.selections.map((x) => `<div class="sm-row"><span class="sm-match">${esc(x.home)} - ${esc(x.away)}<span class="muted small"> · ${fmtShort(x.date)} ${fmtTime(x.date)}</span></span>
      <span class="sm-pick"><b>${esc(x.label)}</b>${x.score ? ` <span class="muted small">${esc(x.score)}</span>` : ""}</span>
      <span class="tnum sm-odds">${odds(x.odds)}</span>${x.status !== "in attesa" ? `<span class="badge ${x.status === "vinta" ? "hit" : x.status === "persa" ? "miss" : ""}">${esc(x.status)}</span>` : ""}</div>`).join("")}
    <div class="sm-foot"><span>${s.selections.length > 1 ? `Multipla ×${s.selections.length}` : "Singola"} · quota <b class="tnum">${odds(s.combinedOdds)}</b> · prob. <b class="tnum">${pct(s.probability)}</b></span>
      <span class="badge ${st}">${s.status === "vinta" ? "✓ " : s.status === "persa" ? "✗ " : "◷ "}${esc(s.status)}</span></div>
  </div>`;
}

function postCard(p) {
  const canCopy = p.slip?.selections.some((x) => x.status === "in attesa" && Date.parse(x.date) > Date.now());
  return `<article class="card post" id="post-${esc(p.id)}">
    <header class="post-head"><span class="avatar">${esc(p.author.name.slice(0, 1).toUpperCase())}</span>
      <div><b>${esc(p.author.name)}</b><div class="muted small">${ago(p.createdAt)}</div></div>
      ${p.mine ? `<button class="link-btn" data-post-del="${esc(p.id)}">Elimina</button>` : me ? `<button class="link-btn" data-post-report="${esc(p.id)}" ${p.reported ? "disabled" : ""}>${p.reported ? "Segnalato" : "Segnala"}</button>` : ""}</header>
    ${p.text ? `<p class="post-text">${esc(p.text)}</p>` : ""}
    ${slipMini(p.slip)}
    <div class="post-actions">
      <button class="pa ${p.liked ? "on" : ""}" data-like="${esc(p.id)}" aria-pressed="${p.liked}">♥ <span>${p.likes}</span></button>
      <button class="pa" data-comments="${esc(p.id)}">💬 <span>${p.comments.length}</span></button>
      ${p.slip && canCopy ? `<button class="pa" data-copy="${esc(p.id)}">⧉ Copia nella mia schedina</button>` : ""}
      ${p.slip ? `<button class="pa" data-post-ticket="${esc(p.id)}">⤓ Biglietto</button>` : ""}
    </div>
    <div class="comments" id="cm-${esc(p.id)}" hidden>
      ${p.comments.map((c) => `<div class="comment"><b>${esc(c.author.name)}</b> <span class="muted small">${ago(c.createdAt)}</span><div>${esc(c.text)}</div></div>`).join("")}
      ${me ? `<form class="comment-form" data-comment-form="${esc(p.id)}"><input class="input" maxlength="300" placeholder="Scrivi un commento…" aria-label="Commento"><button class="btn sm" type="submit">Invia</button></form>` : `<p class="muted small"><a href="#/login">Accedi</a> per commentare.</p>`}
    </div>
  </article>`;
}

async function pageCommunity() {
  const [data, mySlips] = await Promise.all([api(`/api/community?filter=${cmState.filter}`), me ? api("/api/me/slips") : Promise.resolve([])]);
  const shareable = mySlips.filter((s) => s.status === "in attesa");
  const posts = data.posts;
  const pick = data.santoPick;
  if (pick) remember({ ...pick.match, status: "NS", goals: {}, odds: { [pick.bet.key]: { odds: pick.bet.best, prob: pick.bet.probability } }, detailRows: { [pick.bet.key]: pick.bet } });
  $app.innerHTML = `
    <div class="page-head"><div><h1>Community</h1><p class="sub">Condividi i tuoi pronostici, confrontati con gli altri giocatori e segui chi indovina di più.</p></div></div>
    <div class="cm-tabs chips" role="tablist">${[["feed", "Bacheca"], ["chat", "Chat"], ["top", "Classifica"]].map(([k, l]) => `<button role="tab" data-cmtab="${k}" class="${cmState.tab === k ? "on" : ""}">${l}</button>`).join("")}</div>
    <div class="cm" data-tab="${cmState.tab}">
      <section class="cm-feed">
        ${me ? `<form class="card composer" id="composer">
          <div class="composer-top"><span class="avatar">${esc(me.name.slice(0, 1).toUpperCase())}</span><textarea class="input" id="cm-text" rows="2" maxlength="500" placeholder="Racconta il tuo pronostico: perché ci credi?"></textarea></div>
          <div class="composer-bottom">
            <select class="input" id="cm-slip" aria-label="Schedina da allegare"><option value="">Nessuna schedina allegata</option>${shareable.map((s) => `<option value="${esc(s.id)}" ${cmState.preselect === s.id ? "selected" : ""}>${esc(s.selections.map((x) => `${x.home}-${x.away} ${x.key}`).join(" + ")).slice(0, 80)} · quota ${odds(s.combinedOdds)}</option>`).join("")}</select>
            <button class="btn" type="submit">Pubblica</button></div>
          ${shareable.length ? "" : `<p class="muted small">Per allegare un pronostico, crea una schedina toccando le quote e salvala nel profilo.</p>`}
          <p class="form-msg" id="cm-msg" role="alert"></p>
        </form>` : `<div class="card composer"><p>Vuoi condividere i tuoi pronostici? <a class="btn sm" href="#/register">Crea un account</a> <a class="btn ghost sm" href="#/login">Accedi</a></p></div>`}
        <div class="filters"><div class="chips">${[["all", "Tutti i post"], ["mine", "I miei"]].map(([k, l]) => `<button data-cmfilter="${k}" class="${cmState.filter === k ? "on" : ""}" ${k === "mine" && !me ? "disabled" : ""}>${l}</button>`).join("")}</div></div>
        <div class="posts">${posts.length ? posts.map(postCard).join("") : `<div class="empty">${cmState.filter === "mine" ? "Non hai ancora pubblicato nulla." : "Nessun post ancora: pubblica il primo pronostico della community."}</div>`}</div>
      </section>
      <aside class="cm-side">
        ${pick ? `<div class="card santo-pick"><div class="santo-id">${santoAvatar()}<div><b>Santo</b> <span class="badge val">Pronostico del giorno</span><div class="muted small">Il value bet più interessante delle prossime 48 ore</div></div></div>
          <div class="vc-teams" style="margin-top:10px">${esc(pick.match.home.name)} - ${esc(pick.match.away.name)}</div>
          <div class="muted small">${esc(pick.match.league.name)} · ${fmtDay(pick.match.date)} ${fmtTime(pick.match.date)}</div>
          <div class="vc-main" style="margin-top:8px"><span class="badge val">◆ ${esc(pick.bet.label)}</span><span class="vc-odds tnum">${odds(pick.bet.best)}</span></div>
          <div class="muted small">Probabilità RussoBet ${pct(pick.bet.probability)} · vantaggio ${signed(pick.bet.edge)} · ${esc(pick.bet.bestBookmaker)}</div>
          <div class="row-btns" style="margin-top:10px"><button class="btn ghost sm" data-add="${esc(pick.match.id)}|${esc(pick.bet.key)}">+ Schedina</button><a class="link-btn" href="#/match/${encodeURIComponent(pick.match.id)}">Analisi completa</a></div></div>` : ""}
        <div class="card cm-chat"><div class="card-head"><h2>Chat live</h2><span class="muted small"><span class="dot"></span> aggiornata in tempo reale</span></div>
          <div class="chat-msgs" id="chat-msgs" aria-live="polite"></div>
          ${me ? `<form class="chat-form" id="chat-form"><input class="input" id="chat-input" maxlength="280" placeholder="Scrivi in chat…" aria-label="Messaggio"><button class="btn sm" type="submit">Invia</button></form><p class="form-msg" id="chat-msg"></p>` : `<p class="muted small"><a href="#/login">Accedi</a> per scrivere in chat.</p>`}
          <p class="muted small">Rispetta gli altri giocatori. Link e spam vengono rimossi; i post segnalati da più utenti vengono nascosti.</p></div>
        <div class="card cm-top"><h2>Classifica tipster</h2>
          ${data.leaderboard.length ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>Giocatore</th><th class="num">Schedine</th><th class="num">Vinte</th><th class="num">Profitto</th></tr></thead><tbody>
            ${data.leaderboard.map((r, i) => `<tr><td>${i + 1}</td><td><b>${esc(r.name)}</b></td><td class="num">${r.slips}</td><td class="num">${pct(r.rate)}</td><td class="num ${r.profit >= 0 ? "pos" : "neg"}">${r.profit >= 0 ? "+" : ""}${String(r.profit).replace(".", ",")} u</td></tr>`).join("")}</tbody></table></div>`
            : `<p class="muted">La classifica si forma con le schedine condivise e concluse. Profitto in unità: puntata fissa di 1 unità alla quota della schedina.</p>`}
        </div>
      </aside>
    </div>`;

  document.querySelectorAll("[data-cmtab]").forEach((b) => (b.onclick = () => { cmState.tab = b.dataset.cmtab; document.querySelector(".cm").dataset.tab = cmState.tab; document.querySelectorAll("[data-cmtab]").forEach((x) => x.classList.toggle("on", x === b)); }));
  document.querySelectorAll("[data-cmfilter]").forEach((b) => (b.onclick = () => { cmState.filter = b.dataset.cmfilter; route(); }));
  const composer = document.getElementById("composer");
  if (composer) composer.onsubmit = async (e) => {
    e.preventDefault();
    const btn = composer.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      await send("/api/community/posts", { text: document.getElementById("cm-text").value, slipId: document.getElementById("cm-slip").value || null });
      cmState.preselect = null; cmState.filter = "all";
      route();
    } catch (err) { document.getElementById("cm-msg").textContent = err.message; btn.disabled = false; }
  };
  const replace = (p) => { const el = document.getElementById(`post-${p.id}`); if (el) { const open = !el.querySelector(".comments").hidden; el.outerHTML = postCard(p); if (open) document.getElementById(`cm-${p.id}`).hidden = false; bindPosts(); } };
  const byId = (id) => posts.find((p) => p.id === id);
  function bindPosts() {
    document.querySelectorAll("[data-like]").forEach((b) => (b.onclick = async () => { if (!me) return navigate("login"); replace(await send(`/api/community/posts/${encodeURIComponent(b.dataset.like)}/like`, {})); }));
    document.querySelectorAll("[data-comments]").forEach((b) => (b.onclick = () => { const el = document.getElementById(`cm-${b.dataset.comments}`); el.hidden = !el.hidden; el.querySelector("input")?.focus(); }));
    document.querySelectorAll("[data-comment-form]").forEach((f) => (f.onsubmit = async (e) => {
      e.preventDefault();
      const input = f.querySelector("input");
      try { const p = await send(`/api/community/posts/${encodeURIComponent(f.dataset.commentForm)}/comments`, { text: input.value }); const i = posts.findIndex((x) => x.id === p.id); posts[i] = p; replace(p); }
      catch (err) { input.value = ""; input.placeholder = err.message; }
    }));
    document.querySelectorAll("[data-post-report]").forEach((b) => (b.onclick = async () => { await send(`/api/community/posts/${encodeURIComponent(b.dataset.postReport)}/report`, {}); b.textContent = "Segnalato"; b.disabled = true; }));
    document.querySelectorAll("[data-post-del]").forEach((b) => (b.onclick = async () => { await api(`/api/community/posts/${encodeURIComponent(b.dataset.postDel)}`, { method: "DELETE" }); route(); }));
    document.querySelectorAll("[data-copy]").forEach((b) => (b.onclick = () => {
      const p = byId(b.dataset.copy);
      const sel = p.slip.selections.filter((x) => x.status === "in attesa" && Date.parse(x.date) > Date.now());
      for (const x of sel) { slip = slip.filter((s) => s.matchId !== x.matchId); slip.push({ matchId: x.matchId, key: x.key, label: x.label, home: x.home, away: x.away, date: x.date, odds: x.odds, probability: x.probability }); }
      store.set("rb-slip", slip); renderSlip();
      document.getElementById("slip").hidden = false; renderSlip();
    }));
    document.querySelectorAll("[data-post-ticket]").forEach((b) => (b.onclick = () => { const p = byId(b.dataset.postTicket); openTicket({ ...p.slip, id: p.slip.id || p.id }); }));
  }
  bindPosts();

  // Chat live: aggiornamento periodico finché la pagina è aperta.
  cmState.lastChat = null;
  const box = document.getElementById("chat-msgs");
  const renderChat = (list, append) => {
    const html = list.map((m) => `<div class="chat-line ${me && m.author.id === me.id ? "mine" : ""}"><b>${esc(m.author.name)}</b> <span class="muted small">${fmtTime(m.createdAt)}</span><div>${esc(m.text)}</div></div>`).join("");
    if (append) box.insertAdjacentHTML("beforeend", html); else box.innerHTML = html || `<p class="muted small">Nessun messaggio: saluta la community!</p>`;
    if (list.length) cmState.lastChat = list[list.length - 1].createdAt;
    box.scrollTop = box.scrollHeight;
  };
  renderChat(await api("/api/community/chat"), false);
  clearInterval(cmState.chatTimer);
  cmState.chatTimer = setInterval(async () => {
    if (document.hidden || !document.getElementById("chat-msgs")) return;
    try { const list = await api(`/api/community/chat${cmState.lastChat ? `?after=${encodeURIComponent(cmState.lastChat)}` : ""}`); if (list.length) { if (!cmState.lastChat) box.innerHTML = ""; renderChat(list, true); } } catch { /* riprova al prossimo giro */ }
  }, 6000);
  const chatForm = document.getElementById("chat-form");
  if (chatForm) chatForm.onsubmit = async (e) => {
    e.preventDefault();
    const input = document.getElementById("chat-input");
    try {
      const m = await send("/api/community/chat", { text: input.value });
      input.value = ""; document.getElementById("chat-msg").textContent = "";
      if (!cmState.lastChat) box.innerHTML = "";
      renderChat([m], true);
    } catch (err) { document.getElementById("chat-msg").textContent = err.message; }
  };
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
  clearInterval(carouselTimer);
  clearInterval(cmState.chatTimer);
  const hash = currentPath();
  const [name, ...rest] = hash.split("/");
  const arg = decodeURIComponent(rest.join("/"));
  const active = name === "league" ? "leagues" : name === "match" ? "" : name === "login" || name === "register" ? "profile" : name || "home";
  document.querySelectorAll("#nav a, #tabbar a").forEach((a) => a.classList.toggle("active", a.dataset.route === active));
  document.body.classList.toggle("page-santo", name === "santo");
  try {
    if (!name) await pageHome();
    else if (name === "leagues") await pageLeagues();
    else if (name === "league") await pageLeague(arg);
    else if (name === "match") await pageMatch(arg);
    else if (name === "performance") await pagePerformance();
    else if (name === "value") await pageValue();
    else if (name === "login" || name === "register") await pageAuth(name);
    else if (name === "profile") await pageProfile();
    else if (name === "santo") await pageSanto();
    else if (name === "community") await pageCommunity();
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
const menuBtn = document.getElementById("menu-btn");
if (menuBtn) {
  const nav = document.getElementById("nav");
  menuBtn.onclick = () => { const open = !nav.classList.contains("open"); nav.classList.toggle("open", open); menuBtn.setAttribute("aria-expanded", String(open)); };
  nav.addEventListener("click", (e) => { if (e.target.closest("a")) { nav.classList.remove("open"); menuBtn.setAttribute("aria-expanded", "false"); } });
}
await Promise.all([refreshStatus(), refreshMe()]);
mountSlip();
route();
setInterval(refreshStatus, 30000);
