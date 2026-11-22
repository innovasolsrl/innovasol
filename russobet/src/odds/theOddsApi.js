// Quote dei bookmaker da The Odds API (https://the-odds-api.com).
// Una richiesta per campionato restituisce tutte le partite in programma con le quote
// 1X2 (h2h) e Under/Over (totals) di decine di bookmaker.
import { config } from "../config.js";
import { createRateLimitedFetcher } from "../http.js";

// Codici della fonte dati -> chiave del campionato su The Odds API.
export const SPORT_KEYS = {
  // football-data.org
  SA: "soccer_italy_serie_a", PL: "soccer_epl", PD: "soccer_spain_la_liga", BL1: "soccer_germany_bundesliga",
  FL1: "soccer_france_ligue_one", DED: "soccer_netherlands_eredivisie", PPL: "soccer_portugal_primeira_liga",
  ELC: "soccer_efl_champ", BSA: "soccer_brazil_campeonato", CL: "soccer_uefa_champs_league",
  EC: "soccer_uefa_european_championship", WC: "soccer_fifa_world_cup",
  // API-Football
  135: "soccer_italy_serie_a", 136: "soccer_italy_serie_b", 39: "soccer_epl", 40: "soccer_efl_champ",
  41: "soccer_england_league1", 42: "soccer_england_league2", 140: "soccer_spain_la_liga", 141: "soccer_spain_segunda_division",
  78: "soccer_germany_bundesliga", 79: "soccer_germany_bundesliga2", 80: "soccer_germany_liga3", 61: "soccer_france_ligue_one",
  62: "soccer_france_ligue_two", 88: "soccer_netherlands_eredivisie", 94: "soccer_portugal_primeira_liga",
  144: "soccer_belgium_first_div", 203: "soccer_turkey_super_league", 179: "soccer_spl", 2: "soccer_uefa_champs_league",
  3: "soccer_uefa_europa_league", 848: "soccer_uefa_europa_conference_league", 71: "soccer_brazil_campeonato",
  128: "soccer_argentina_primera_division", 253: "soccer_usa_mls", 262: "soccer_mexico_ligamx", 98: "soccer_japan_j_league",
  113: "soccer_sweden_allsvenskan", 103: "soccer_norway_eliteserien", 119: "soccer_denmark_superliga", 106: "soccer_poland_ekstraklasa",
  207: "soccer_switzerland_superleague", 218: "soccer_austria_bundesliga", 197: "soccer_greece_super_league", 188: "soccer_australia_aleague",
};

export function createTheOddsApi() {
  const fetchJson = createRateLimitedFetcher({ perMinute: 20, name: "The Odds API" });
  let available = null;
  const quota = { remaining: null, used: null };

  async function call(pathAndQuery) {
    const sep = pathAndQuery.includes("?") ? "&" : "?";
    const url = `https://api.the-odds-api.com/v4${pathAndQuery}${sep}apiKey=${encodeURIComponent(config.oddsApiKey)}`;
    const res = await fetchJson(url, {}, { withHeaders: true });
    quota.remaining = res.headers.get("x-requests-remaining") ?? quota.remaining;
    quota.used = res.headers.get("x-requests-used") ?? quota.used;
    return res.data;
  }

  return {
    name: "the-odds-api",
    label: "The Odds API",
    quota,
    async supports(league) {
      const key = SPORT_KEYS[league.sourceId];
      if (!key) return null;
      // L'elenco dei campionati non consuma quota: serve a saltare quelli senza quote attive.
      if (!available) available = new Set((await call("/sports")).map((s) => s.key));
      return available.has(key) ? key : null;
    },
    async loadOdds(league) {
      const key = await this.supports(league);
      if (!key) return null;
      const data = await call(`/sports/${key}/odds?regions=${encodeURIComponent(config.oddsRegions)}&markets=${encodeURIComponent(config.oddsMarkets)}&oddsFormat=decimal&dateFormat=iso`);
      return data.map((e) => ({
        eventId: e.id,
        commence: e.commence_time,
        home: e.home_team,
        away: e.away_team,
        bookmakers: (e.bookmakers || [])
          .filter((b) => !config.oddsBookmakers || config.oddsBookmakers.includes(b.key))
          .map((b) => {
            const markets = {};
            for (const mk of b.markets || []) {
              if (mk.key === "h2h") {
                for (const o of mk.outcomes) {
                  if (o.name === e.home_team) markets["1"] = o.price;
                  else if (o.name === e.away_team) markets["2"] = o.price;
                  else if (/draw/i.test(o.name)) markets.X = o.price;
                }
              } else if (mk.key === "totals") {
                for (const o of mk.outcomes) {
                  if ([1.5, 2.5, 3.5].includes(o.point)) markets[`${o.name === "Over" ? "O" : "U"}${o.point}`] = o.price;
                }
              } else if (mk.key === "btts") {
                for (const o of mk.outcomes) markets[o.name === "Yes" ? "GG" : "NG"] = o.price;
              }
            }
            return { key: b.key, title: b.title, lastUpdate: b.last_update, markets };
          })
          .filter((b) => Object.keys(b.markets).length),
      }));
    },
  };
}
