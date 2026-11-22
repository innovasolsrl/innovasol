// Logica comune degli account (server e demo): validazione, profilo, schedine.
import { findMatch } from "./api-core.js";
import { evaluateMarket } from "./engine/ledger.js";

export const RISK_PROFILES = {
  prudente: { label: "Prudente", kelly: 0.15 },
  bilanciato: { label: "Bilanciato", kelly: 0.25 },
  aggressivo: { label: "Aggressivo", kelly: 0.4 },
};

export const DEFAULT_SETTINGS = { bankroll: 100, riskProfile: "bilanciato", favoriteLeagues: [], weeklyLimit: null };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateRegistration({ name, email, password, adult }) {
  if (!name || String(name).trim().length < 2) return "Inserisci il tuo nome (almeno 2 caratteri).";
  if (!EMAIL.test(String(email || ""))) return "Inserisci un indirizzo email valido.";
  if (String(password || "").length < 8) return "La password deve avere almeno 8 caratteri.";
  if (adult !== true) return "Per creare un account devi confermare di avere almeno 18 anni.";
  return null;
}

export function sanitiseSettings(input = {}, current = DEFAULT_SETTINGS) {
  const out = { ...DEFAULT_SETTINGS, ...current };
  if (input.bankroll !== undefined) {
    const b = Number(input.bankroll);
    if (Number.isFinite(b) && b >= 0 && b <= 1e7) out.bankroll = Math.round(b * 100) / 100;
  }
  if (input.riskProfile && RISK_PROFILES[input.riskProfile]) out.riskProfile = input.riskProfile;
  if (Array.isArray(input.favoriteLeagues)) out.favoriteLeagues = input.favoriteLeagues.map(String).slice(0, 50);
  if (input.weeklyLimit !== undefined) {
    const w = Number(input.weeklyLimit);
    out.weeklyLimit = input.weeklyLimit === null || input.weeklyLimit === "" || !Number.isFinite(w) || w <= 0 ? null : Math.round(w * 100) / 100;
  }
  return out;
}

export function publicUser(u) {
  return { id: u.id, name: u.name, email: u.email, createdAt: u.createdAt, settings: { ...DEFAULT_SETTINGS, ...u.settings } };
}

/** Costruisce una selezione con probabilità e quota prese dal server (mai dal client). */
export function buildSelection(db, matchId, key) {
  const found = findMatch(db, matchId);
  if (!found) return { error: "Partita non trovata" };
  const { league: l, match: m } = found;
  if (m.status !== "NS" || Date.parse(m.date) < Date.now()) return { error: "La partita è già iniziata o conclusa" };
  const p = l.predictions?.[m.id];
  const market = p?.markets.find((x) => x.key === key);
  if (!market) return { error: "Mercato non disponibile per questa partita" };
  const row = p.odds?.rows.find((r) => r.key === key);
  const prob = row?.probability ?? market.probability;
  return {
    selection: {
      matchId: m.id, key, label: market.label, home: m.home.name, away: m.away.name, date: m.date, league: l.info.name,
      probability: prob, modelProbability: market.probability,
      odds: row?.best ?? null, bookmaker: row?.bestBookmaker ?? null, fairOdds: prob > 0 ? Math.round((100 / prob) * 100) / 100 : null,
    },
  };
}

/** Stato della schedina: esito di ogni selezione, quota totale, probabilità e valore atteso. */
export function evaluateSlip(db, slip) {
  let combinedOdds = 1, probability = 1, oddsComplete = true;
  const selections = slip.selections.map((s) => {
    const found = findMatch(db, s.matchId);
    const m = found?.match;
    let status = "in attesa";
    if (m?.status === "CANC") status = "annullata";
    else if (m?.status === "FT" && m.goals.home != null) status = evaluateMarket(s.key, m.goals.home, m.goals.away) ? "vinta" : "persa";
    if (status !== "annullata") {
      if (s.odds) combinedOdds *= s.odds; else oddsComplete = false;
      probability *= s.probability / 100;
    }
    return { ...s, status, score: m?.status === "FT" ? `${m.goals.home}-${m.goals.away}` : null };
  });
  const statuses = selections.map((s) => s.status).filter((s) => s !== "annullata");
  const status = statuses.includes("persa") ? "persa" : statuses.length && statuses.every((s) => s === "vinta") ? "vinta" : "in attesa";
  const odds = oddsComplete ? Math.round(combinedOdds * 100) / 100 : null;
  return {
    ...slip,
    selections,
    status,
    combinedOdds: odds,
    probability: Math.round(probability * 1000) / 10,
    fairOdds: probability > 0 ? Math.round((1 / probability) * 100) / 100 : null,
    expectedValue: odds ? Math.round((probability * odds - 1) * 1000) / 10 : null,
    potentialReturn: odds && slip.stake ? Math.round(slip.stake * odds * 100) / 100 : null,
  };
}

/** Puntata suggerita (Kelly frazionato secondo il profilo di rischio), limitata al 5% del bankroll. */
export function suggestedStake(settings, probabilityPct, odds) {
  if (!odds || odds <= 1) return 0;
  const p = probabilityPct / 100;
  const edge = p * odds - 1;
  if (edge <= 0) return 0;
  const k = (RISK_PROFILES[settings.riskProfile] || RISK_PROFILES.bilanciato).kelly;
  const frac = Math.min(0.05, (edge / (odds - 1)) * k);
  return Math.round(settings.bankroll * frac * 100) / 100;
}
