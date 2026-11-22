// Motore statistico RussoBet:
//  - modello di Poisson bivariato con correzione Dixon-Coles e decadimento temporale
//  - rating Elo con margine di gol
//  - fattore forma (ultime 5 partite)
//  - fattore giocatori (assenze di marcatori e assistman chiave)
// Tutte le probabilità restituite sono nell'intervallo [0, 1].

export const DEFAULT_PARAMS = Object.freeze({
  xi: 0.003,        // decadimento temporale (per giorno) dei pesi delle partite
  blend: 0.7,       // peso del modello Poisson rispetto all'Elo nell'esito 1X2
  rho: -0.06,       // correzione Dixon-Coles per i punteggi bassi
  formWeight: 0.1,  // peso della forma recente
  prior: 3,         // partite "virtuali" di regolarizzazione verso la media
});

const DAY = 864e5;
const MAX_GOALS = 10;

export const isFinished = (m) => m.status === "FT" && m.goals.home != null && m.goals.away != null;

const FACT = [1];
for (let i = 1; i <= MAX_GOALS + 1; i++) FACT[i] = FACT[i - 1] * i;
const pmf = (k, l) => (Math.exp(-l) * l ** k) / FACT[k];

/** Stima forza d'attacco e debolezza difensiva di ogni squadra (metodo iterativo di Maher pesato). */
export function fitStrengths(finished, refTime, { xi = DEFAULT_PARAMS.xi, prior = DEFAULT_PARAMS.prior } = {}) {
  const ms = finished.filter((m) => Date.parse(m.date) < refTime);
  const ids = new Set();
  for (const m of ms) { ids.add(m.home.id); ids.add(m.away.id); }
  const att = new Map([...ids].map((id) => [id, 1]));
  const def = new Map([...ids].map((id) => [id, 1]));
  const games = new Map([...ids].map((id) => [id, 0]));
  if (!ms.length) return { att, def, games, H: 1.45, A: 1.15, n: 0 };

  const w = ms.map((m) => Math.exp(-xi * Math.max(0, (refTime - Date.parse(m.date)) / DAY)));
  let sw = 0, shg = 0, sag = 0;
  ms.forEach((m, i) => {
    sw += w[i]; shg += w[i] * m.goals.home; sag += w[i] * m.goals.away;
    games.set(m.home.id, games.get(m.home.id) + 1);
    games.set(m.away.id, games.get(m.away.id) + 1);
  });
  let H = Math.max(0.3, shg / sw);
  let A = Math.max(0.3, sag / sw);
  const base = (H + A) / 2;

  for (let it = 0; it < 40; it++) {
    const aNum = new Map(), aDen = new Map(), dNum = new Map(), dDen = new Map();
    for (const id of ids) { aNum.set(id, prior * base); aDen.set(id, prior * base); dNum.set(id, prior * base); dDen.set(id, prior * base); }
    ms.forEach((m, i) => {
      const h = m.home.id, a = m.away.id, wi = w[i];
      aNum.set(h, aNum.get(h) + wi * m.goals.home);
      aDen.set(h, aDen.get(h) + wi * H * def.get(a));
      aNum.set(a, aNum.get(a) + wi * m.goals.away);
      aDen.set(a, aDen.get(a) + wi * A * def.get(h));
      dNum.set(a, dNum.get(a) + wi * m.goals.home);
      dDen.set(a, dDen.get(a) + wi * H * att.get(h));
      dNum.set(h, dNum.get(h) + wi * m.goals.away);
      dDen.set(h, dDen.get(h) + wi * A * att.get(a));
    });
    let ma = 0, md = 0;
    for (const id of ids) {
      att.set(id, aNum.get(id) / aDen.get(id));
      def.set(id, dNum.get(id) / dDen.get(id));
      ma += att.get(id); md += def.get(id);
    }
    ma /= ids.size; md /= ids.size;
    for (const id of ids) { att.set(id, att.get(id) / ma); def.set(id, def.get(id) / md); }
    let nh = 0, dh = 0, na = 0, da = 0;
    ms.forEach((m, i) => {
      nh += w[i] * m.goals.home; dh += w[i] * att.get(m.home.id) * def.get(m.away.id);
      na += w[i] * m.goals.away; da += w[i] * att.get(m.away.id) * def.get(m.home.id);
    });
    H = Math.max(0.3, nh / dh);
    A = Math.max(0.3, na / da);
  }
  return { att, def, games, H, A, n: ms.length };
}

/** Rating Elo calcolati cronologicamente; restituisce anche lo "storico" prima di ogni partita. */
export function computeElo(finished, { k = 22, homeAdv = 60 } = {}) {
  const ratings = new Map();
  const before = new Map(); // matchId -> { home, away }
  const sorted = [...finished].sort((a, b) => a.date.localeCompare(b.date));
  for (const m of sorted) {
    const rh = ratings.get(m.home.id) ?? 1500;
    const ra = ratings.get(m.away.id) ?? 1500;
    before.set(m.id, { home: rh, away: ra });
    const e = 1 / (1 + 10 ** (-(rh + homeAdv - ra) / 400));
    const s = m.goals.home > m.goals.away ? 1 : m.goals.home === m.goals.away ? 0.5 : 0;
    const gd = Math.abs(m.goals.home - m.goals.away);
    const mult = gd <= 1 ? 1 : gd === 2 ? 1.5 : (11 + gd) / 8;
    const delta = k * mult * (s - e);
    ratings.set(m.home.id, rh + delta);
    ratings.set(m.away.id, ra - delta);
  }
  return { ratings, before, homeAdv };
}

export function eloProbabilities(rh, ra, homeAdv, drawRate) {
  const e = 1 / (1 + 10 ** (-(rh + homeAdv - ra) / 400));
  const pD = Math.min(0.38, Math.max(0.08, drawRate * (1.15 - 0.9 * Math.abs(2 * e - 1))));
  return { home: e * (1 - pD), draw: pD, away: (1 - e) * (1 - pD) };
}

/** Forma: punti per partita e gol nelle ultime n partite precedenti a refTime. */
export function teamForm(finished, teamId, refTime, n = 5) {
  const last = finished
    .filter((m) => (m.home.id === teamId || m.away.id === teamId) && Date.parse(m.date) < refTime)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, n);
  let pts = 0, gf = 0, ga = 0;
  const seq = [];
  for (const m of last) {
    const home = m.home.id === teamId;
    const f = home ? m.goals.home : m.goals.away;
    const a = home ? m.goals.away : m.goals.home;
    gf += f; ga += a;
    if (f > a) { pts += 3; seq.push("W"); } else if (f === a) { pts += 1; seq.push("D"); } else seq.push("L");
  }
  return { games: last.length, ppg: last.length ? pts / last.length : null, gf, ga, seq: seq.join("") };
}

export function formMultiplier(form, weight) {
  if (!form || form.games < 3 || form.ppg == null) return 1;
  return Math.min(1.15, Math.max(0.85, 1 + weight * ((form.ppg - 1.37) / 1.37)));
}

/** Matrice dei risultati esatti con correzione Dixon-Coles. */
export function scoreMatrix(lh, la, rho) {
  const mx = [];
  let total = 0;
  for (let i = 0; i <= MAX_GOALS; i++) {
    mx[i] = [];
    for (let j = 0; j <= MAX_GOALS; j++) {
      let p = pmf(i, lh) * pmf(j, la);
      if (i === 0 && j === 0) p *= 1 - lh * la * rho;
      else if (i === 0 && j === 1) p *= 1 + lh * rho;
      else if (i === 1 && j === 0) p *= 1 + la * rho;
      else if (i === 1 && j === 1) p *= 1 - rho;
      p = Math.max(0, p);
      mx[i][j] = p;
      total += p;
    }
  }
  for (let i = 0; i <= MAX_GOALS; i++) for (let j = 0; j <= MAX_GOALS; j++) mx[i][j] /= total;
  return mx;
}

export function outcomeFromMatrix(mx) {
  let home = 0, draw = 0, away = 0;
  for (let i = 0; i <= MAX_GOALS; i++) for (let j = 0; j <= MAX_GOALS; j++) {
    if (i > j) home += mx[i][j]; else if (i === j) draw += mx[i][j]; else away += mx[i][j];
  }
  return { home, draw, away };
}

export function marketsFromMatrix(mx) {
  const tot = (pred) => {
    let s = 0;
    for (let i = 0; i <= MAX_GOALS; i++) for (let j = 0; j <= MAX_GOALS; j++) if (pred(i, j)) s += mx[i][j];
    return s;
  };
  const scores = [];
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) scores.push({ score: `${i}-${j}`, p: mx[i][j] });
  scores.sort((a, b) => b.p - a.p);
  return {
    over15: tot((i, j) => i + j > 1.5),
    over25: tot((i, j) => i + j > 2.5),
    over35: tot((i, j) => i + j > 3.5),
    btts: tot((i, j) => i > 0 && j > 0),
    homeOver05: tot((i) => i > 0),
    awayOver05: tot((_, j) => j > 0),
    homeCleanSheet: tot((_, j) => j === 0),
    awayCleanSheet: tot((i) => i === 0),
    goals01: tot((i, j) => i + j <= 1),
    goals23: tot((i, j) => i + j >= 2 && i + j <= 3),
    goals4plus: tot((i, j) => i + j >= 4),
    exactScores: scores.slice(0, 8),
    grid: mx.slice(0, 6).map((row) => row.slice(0, 6)),
  };
}

/** Impatto delle assenze: riduzione del potenziale offensivo dovuta a marcatori/assistman indisponibili. */
export function absenceImpact(teamId, matchId, ctx) {
  const teamGoals = ctx.teamGoals.get(teamId) || 0;
  if (!teamGoals) return { factor: 1, missing: [] };
  const missing = [];
  let loss = 0;
  for (const inj of ctx.injuries) {
    if (inj.team.id !== teamId) continue;
    if (inj.matchId && inj.matchId !== matchId) continue;
    const scorer = ctx.playerStats.get(inj.player.id);
    if (!scorer) continue;
    const weight = /questionable|dubbio/i.test(inj.type || "") ? 0.5 : 1;
    const share = Math.min(0.5, (scorer.goals + 0.4 * (scorer.assists || 0)) / teamGoals);
    if (share < 0.05) continue;
    loss += 0.55 * share * weight;
    missing.push({ name: inj.player.name, goals: scorer.goals, assists: scorer.assists || 0, reason: inj.reason, type: inj.type, share });
  }
  return { factor: 1 - Math.min(0.25, loss), missing };
}

/** Costruisce il contesto riutilizzabile per tutte le previsioni di un campionato. */
export function buildContext(leagueData, params, refTime = Date.now()) {
  const finished = leagueData.matches.filter(isFinished);
  const fit = fitStrengths(finished, refTime, params);
  const elo = computeElo(finished);
  const draws = finished.filter((m) => m.goals.home === m.goals.away).length;
  const drawRate = finished.length >= 20 ? draws / finished.length : 0.26;
  const teamGoals = new Map();
  for (const m of finished) {
    teamGoals.set(m.home.id, (teamGoals.get(m.home.id) || 0) + m.goals.home);
    teamGoals.set(m.away.id, (teamGoals.get(m.away.id) || 0) + m.goals.away);
  }
  const playerStats = new Map();
  for (const p of [...(leagueData.scorers || []), ...(leagueData.assists || [])]) {
    if (!playerStats.has(p.id)) playerStats.set(p.id, p);
  }
  return { finished, fit, elo, drawRate, teamGoals, playerStats, injuries: leagueData.injuries || [], params };
}

const pct = (x) => Math.round(x * 1000) / 10;

/** Pronostico completo per una partita non ancora giocata. */
export function predictMatch(match, ctx) {
  const { fit, elo, params } = ctx;
  const t = Date.parse(match.date);
  const attH = fit.att.get(match.home.id) ?? 1;
  const defH = fit.def.get(match.home.id) ?? 1;
  const attA = fit.att.get(match.away.id) ?? 1;
  const defA = fit.def.get(match.away.id) ?? 1;

  const formH = teamForm(ctx.finished, match.home.id, t);
  const formA = teamForm(ctx.finished, match.away.id, t);
  const absH = absenceImpact(match.home.id, match.id, ctx);
  const absA = absenceImpact(match.away.id, match.id, ctx);

  const lh = Math.max(0.05, fit.H * attH * defA * formMultiplier(formH, params.formWeight) * absH.factor);
  const la = Math.max(0.05, fit.A * attA * defH * formMultiplier(formA, params.formWeight) * absA.factor);

  const mx = scoreMatrix(lh, la, params.rho);
  const pois = outcomeFromMatrix(mx);
  const eloH = elo.ratings.get(match.home.id) ?? 1500;
  const eloA = elo.ratings.get(match.away.id) ?? 1500;
  const eloP = eloProbabilities(eloH, eloA, elo.homeAdv, ctx.drawRate);

  const b = params.blend;
  const p = {
    home: b * pois.home + (1 - b) * eloP.home,
    draw: b * pois.draw + (1 - b) * eloP.draw,
    away: b * pois.away + (1 - b) * eloP.away,
  };
  const s = p.home + p.draw + p.away;
  p.home /= s; p.draw /= s; p.away /= s;

  const mk = marketsFromMatrix(mx);
  const gamesH = fit.games.get(match.home.id) || 0;
  const gamesA = fit.games.get(match.away.id) || 0;
  const dataScore = Math.min(1, Math.min(gamesH, gamesA) / 10);
  const agreement = 1 - 0.5 * (Math.abs(pois.home - eloP.home) + Math.abs(pois.draw - eloP.draw) + Math.abs(pois.away - eloP.away));
  const maxP = Math.max(p.home, p.draw, p.away);
  const strength = Math.min(1, Math.max(0, (maxP - 0.34) / 0.4));
  const confidence = Math.round(100 * (0.45 * strength + 0.3 * agreement + 0.25 * dataScore));

  const markets = [
    { key: "1", label: "1 (vittoria casa)", group: "1X2", p: p.home },
    { key: "X", label: "X (pareggio)", group: "1X2", p: p.draw },
    { key: "2", label: "2 (vittoria trasferta)", group: "1X2", p: p.away },
    { key: "1X", label: "1X (doppia chance)", group: "Doppia chance", p: p.home + p.draw },
    { key: "X2", label: "X2 (doppia chance)", group: "Doppia chance", p: p.away + p.draw },
    { key: "12", label: "12 (no pareggio)", group: "Doppia chance", p: p.home + p.away },
    { key: "O1.5", label: "Over 1.5", group: "Under/Over", p: mk.over15 },
    { key: "U1.5", label: "Under 1.5", group: "Under/Over", p: 1 - mk.over15 },
    { key: "O2.5", label: "Over 2.5", group: "Under/Over", p: mk.over25 },
    { key: "U2.5", label: "Under 2.5", group: "Under/Over", p: 1 - mk.over25 },
    { key: "O3.5", label: "Over 3.5", group: "Under/Over", p: mk.over35 },
    { key: "U3.5", label: "Under 3.5", group: "Under/Over", p: 1 - mk.over35 },
    { key: "GG", label: "Goal (entrambe segnano)", group: "Goal/NoGoal", p: mk.btts },
    { key: "NG", label: "No Goal", group: "Goal/NoGoal", p: 1 - mk.btts },
    { key: "MG01", label: "Multigol 0-1", group: "Multigol", p: mk.goals01 },
    { key: "MG23", label: "Multigol 2-3", group: "Multigol", p: mk.goals23 },
    { key: "MG4+", label: "Multigol 4+", group: "Multigol", p: mk.goals4plus },
  ].map((m) => ({ ...m, probability: pct(m.p), fairOdds: m.p > 0 ? Math.round((1 / m.p) * 100) / 100 : null }));

  // Pronostico principale: esito 1X2 più probabile, altrimenti la doppia chance migliore.
  const main1x2 = markets.slice(0, 3).reduce((a, c) => (c.p > a.p ? c : a));
  const mainPick = main1x2.p >= 0.47 ? main1x2 : markets.slice(3, 6).reduce((a, c) => (c.p > a.p ? c : a));
  // Consiglio: mercato più probabile con quota equa almeno 1.30.
  const bestBet = markets.filter((m) => m.p <= 0.77).reduce((a, c) => (c.p > a.p ? c : a));

  return {
    matchId: match.id,
    generatedAt: new Date().toISOString(),
    probabilities: { home: pct(p.home), draw: pct(p.draw), away: pct(p.away) },
    models: {
      poisson: { home: pct(pois.home), draw: pct(pois.draw), away: pct(pois.away) },
      elo: { home: pct(eloP.home), draw: pct(eloP.draw), away: pct(eloP.away) },
    },
    expectedGoals: { home: Math.round(lh * 100) / 100, away: Math.round(la * 100) / 100 },
    markets: markets.map(({ p: _p, ...rest }) => rest),
    exactScores: mk.exactScores.map((s) => ({ score: s.score, probability: pct(s.p) })),
    scoreGrid: mk.grid.map((r) => r.map(pct)),
    mainPick: { key: mainPick.key, label: mainPick.label, probability: mainPick.probability, fairOdds: mainPick.fairOdds },
    bestBet: { key: bestBet.key, label: bestBet.label, probability: bestBet.probability, fairOdds: bestBet.fairOdds },
    confidence,
    factors: {
      strength: {
        home: { attack: round2(attH), defenseWeakness: round2(defH), games: gamesH },
        away: { attack: round2(attA), defenseWeakness: round2(defA), games: gamesA },
      },
      elo: { home: Math.round(eloH), away: Math.round(eloA) },
      form: { home: formH, away: formA },
      absences: { home: absH.missing, away: absA.missing },
      leagueAverages: { homeGoals: round2(fit.H), awayGoals: round2(fit.A), drawRate: pct(ctx.drawRate) },
    },
  };
}

const round2 = (x) => Math.round(x * 100) / 100;
