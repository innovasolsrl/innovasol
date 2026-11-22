// Scelta della fonte quote (server Node).
import { config } from "../config.js";
import { createTheOddsApi } from "./theOddsApi.js";
import { matchEvents } from "./matcher.js";

export function createOddsSource(dataProvider) {
  if (dataProvider.loadOdds) return demoOddsSource(dataProvider);
  if (!config.oddsApiKey) return null;
  const api = createTheOddsApi();
  return {
    name: api.name,
    label: api.label,
    quota: api.quota,
    async loadEntries(league) {
      const events = await api.loadOdds(league.info);
      if (!events) return null;
      const upcoming = league.matches.filter((m) => m.status === "NS" || m.status === "LIVE");
      const matched = matchEvents(upcoming, events);
      return [...matched].map(([matchId, e]) => ({ ...e, matchId }));
    },
  };
}


export const demoOddsSource = (dataProvider) => ({ name: "demo", label: "Quote simulate (demo)", quota: {}, loadEntries: (league) => dataProvider.loadOdds(league.info) });
