// "AI autogenerativa" del motore: ad ogni aggiornamento il modello si ri-addestra
// da solo con un backtest walk-forward sulle partite già giocate del campionato
// (ogni partita viene prevista usando SOLO i dati precedenti), prova diverse
// configurazioni e adotta quella che minimizza la log-loss. Il risultato è una
// nuova "generazione" del modello, con metriche di accuratezza misurate.
import {
  DEFAULT_PARAMS, isFinished, fitStrengths, computeElo, eloProbabilities,
  teamForm, formMultiplier, scoreMatrix, outcomeFromMatrix,
} from "./model.js";

const GRID = {
  xi: [0, 0.0025, 0.006, 0.012],
  prior: [2, 5, 10],
  rho: [-0.12, -0.06, 0],
  formWeight: [0, 0.1, 0.2],
  blend: [0.25, 0.4, 0.55, 0.7, 0.85, 1],
};

const EPS = 1e-9;

export function calibrateLeague(leagueData, previous) {
  const finished = leagueData.matches.filter(isFinished).sort((a, b) => a.date.localeCompare(b.date));
  const generation = (previous?.generation || 0) + 1;
  if (finished.length < 30) {
    return {
      params: { ...DEFAULT_PARAMS },
      generation,
      calibratedAt: new Date().toISOString(),
      trainedOn: finished.length,
      metrics: null,
      note: "Dati insufficienti per l'auto-calibrazione: parametri di base in uso.",
    };
  }

  const start = Math.max(20, Math.floor(finished.length * 0.35));
  const test = finished.slice(start).slice(-220);
  const elo = computeElo(finished);
  const teamIds = new Set(finished.flatMap((m) => [m.home.id, m.away.id]));
  const drawRateAt = (t) => {
    const prev = finished.filter((m) => Date.parse(m.date) < t);
    return prev.length >= 20 ? prev.filter((m) => m.goals.home === m.goals.away).length / prev.length : 0.26;
  };

  // Una stima delle forze per ogni giorno di gara e per ogni valore di xi.
  const days = [...new Set(test.map((m) => m.date.slice(0, 10)))];
  const fits = new Map();
  for (const d of days) {
    const ref = Date.parse(d + "T00:00:00Z");
    for (const xi of GRID.xi) for (const prior of GRID.prior) fits.set(`${d}|${xi}|${prior}`, fitStrengths(finished, ref, { xi, prior }));
  }

  const rows = test.map((m) => {
    const t = Date.parse(m.date.slice(0, 10) + "T00:00:00Z");
    const eb = elo.before.get(m.id);
    return {
      m,
      outcome: m.goals.home > m.goals.away ? "home" : m.goals.home === m.goals.away ? "draw" : "away",
      over25: m.goals.home + m.goals.away > 2.5,
      btts: m.goals.home > 0 && m.goals.away > 0,
      eloP: eloProbabilities(eb.home, eb.away, elo.homeAdv, drawRateAt(t)),
      formH: teamForm(finished, m.home.id, t),
      formA: teamForm(finished, m.away.id, t),
      day: m.date.slice(0, 10),
    };
  });

  // Baseline: frequenze storiche del campionato (modello "ingenuo").
  const freq = { home: 0, draw: 0, away: 0 };
  for (const r of rows) freq[r.outcome]++;
  for (const k in freq) freq[k] = Math.max(EPS, freq[k] / rows.length);
  const baselineLogLoss = -rows.reduce((s, r) => s + Math.log(freq[r.outcome]), 0) / rows.length;

  let best = null;
  for (const xi of GRID.xi) for (const prior of GRID.prior) for (const rho of GRID.rho) for (const fw of GRID.formWeight) {
    const pre = rows.map((r) => {
      const fit = fits.get(`${r.day}|${xi}|${prior}`);
      const lh = Math.max(0.05, fit.H * (fit.att.get(r.m.home.id) ?? 1) * (fit.def.get(r.m.away.id) ?? 1) * formMultiplier(r.formH, fw));
      const la = Math.max(0.05, fit.A * (fit.att.get(r.m.away.id) ?? 1) * (fit.def.get(r.m.home.id) ?? 1) * formMultiplier(r.formA, fw));
      const mx = scoreMatrix(lh, la, rho);
      let o25 = 0, bt = 0;
      for (let i = 0; i < mx.length; i++) for (let j = 0; j < mx.length; j++) {
        if (i + j > 2) o25 += mx[i][j];
        if (i > 0 && j > 0) bt += mx[i][j];
      }
      return { pois: outcomeFromMatrix(mx), o25, bt };
    });
    for (const blend of GRID.blend) {
      let ll = 0, brier = 0, hits = 0, ouHits = 0, bttsHits = 0;
      rows.forEach((r, i) => {
        const P = pre[i].pois;
        const p = {
          home: blend * P.home + (1 - blend) * r.eloP.home,
          draw: blend * P.draw + (1 - blend) * r.eloP.draw,
          away: blend * P.away + (1 - blend) * r.eloP.away,
        };
        ll -= Math.log(Math.max(EPS, p[r.outcome]));
        for (const k of ["home", "draw", "away"]) brier += (p[k] - (k === r.outcome ? 1 : 0)) ** 2;
        const pick = Object.keys(p).reduce((a, c) => (p[c] > p[a] ? c : a));
        if (pick === r.outcome) hits++;
        if ((pre[i].o25 > 0.5) === r.over25) ouHits++;
        if ((pre[i].bt > 0.5) === r.btts) bttsHits++;
      });
      const n = rows.length;
      const cand = { xi, prior, rho, formWeight: fw, blend, logLoss: ll / n, brier: brier / n, acc: hits / n, ou: ouHits / n, btts: bttsHits / n };
      if (!best || cand.logLoss < best.logLoss) best = cand;
    }
  }

  const pct = (x) => Math.round(x * 1000) / 10;
  return {
    params: { xi: best.xi, rho: best.rho, formWeight: best.formWeight, blend: best.blend, prior: best.prior },
    generation,
    calibratedAt: new Date().toISOString(),
    trainedOn: finished.length,
    teams: teamIds.size,
    metrics: {
      tested: rows.length,
      accuracy1x2: pct(best.acc),
      accuracyOver25: pct(best.ou),
      accuracyBtts: pct(best.btts),
      logLoss: Math.round(best.logLoss * 1000) / 1000,
      brier: Math.round(best.brier * 1000) / 1000,
      baselineLogLoss: Math.round(baselineLogLoss * 1000) / 1000,
      improvementVsBaseline: pct((baselineLogLoss - best.logLoss) / baselineLogLoss),
    },
    previousMetrics: previous?.metrics || null,
    note: `Generazione ${generation}: testate ${GRID.xi.length * GRID.prior.length * GRID.rho.length * GRID.formWeight.length * GRID.blend.length} configurazioni su ${rows.length} partite.`,
  };
}
