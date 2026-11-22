// Aggiornamento delle quote di un campionato (modulo puro, usato anche dalla demo nel browser).
import { averageOdds } from "./analysis.js";

/** Aggiorna league.odds conservando la quota di apertura (prima rilevazione). */
export async function refreshLeagueOdds(league, source) {
  const entries = await source.loadEntries(league);
  if (!entries) return 0;
  const now = new Date().toISOString();
  const odds = league.odds || {};
  for (const e of entries) {
    if (!e.bookmakers?.length) continue;
    const prev = odds[e.matchId];
    const opening = prev?.opening || (e.opening ? averageOdds({ bookmakers: e.opening }) : averageOdds(e));
    odds[e.matchId] = { matchId: e.matchId, eventId: e.eventId, updatedAt: now, bookmakers: e.bookmakers, opening };
  }
  // Le quote delle partite concluse da oltre 30 giorni non servono più.
  const cutoff = Date.now() - 30 * 864e5;
  for (const m of league.matches) if (odds[m.id] && Date.parse(m.date) < cutoff) delete odds[m.id];
  league.odds = odds;
  return entries.length;
}
