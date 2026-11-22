// Configurazione centrale di RussoBet (variabili d'ambiente con default sensati).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, "..");

// Caricamento minimale di un file .env (senza dipendenze esterne).
const envFile = path.join(ROOT, ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

const env = process.env;
const num = (v, d) => (v === undefined || v === "" || Number.isNaN(Number(v)) ? d : Number(v));
const list = (v) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : null);

// Campionati seguiti di default su API-Football: tutte le principali serie
// europee (incluse le serie minori) e i maggiori campionati del mondo.
export const DEFAULT_API_FOOTBALL_LEAGUES = [
  // Italia
  135, 136, 138,           // Serie A, Serie B, Serie C (tutti i gironi)
  // Inghilterra
  39, 40, 41, 42,          // Premier League, Championship, League One, League Two
  // Spagna
  140, 141,                // La Liga, Segunda Division
  // Germania
  78, 79, 80,              // Bundesliga, 2. Bundesliga, 3. Liga
  // Francia
  61, 62,                  // Ligue 1, Ligue 2
  // Resto d'Europa
  88, 89, 94, 95, 144, 203, 204, 179, 180, 207, 218, 197, 119, 103, 113, 106, 345, 210, 283, 333, 235,
  // Coppe europee
  2, 3, 848,               // Champions League, Europa League, Conference League
  // Resto del mondo
  71, 72, 128, 253, 262, 98, 307, 188, 169, 292, 239, 265, 268,
];

export const config = {
  port: num(env.PORT, 3000),
  provider: (env.DATA_PROVIDER || "auto").toLowerCase(), // auto | api-football | football-data | demo
  apiFootballKey: env.API_FOOTBALL_KEY || "",
  apiFootballHost: env.API_FOOTBALL_HOST || "v3.football.api-sports.io",
  footballDataKey: env.FOOTBALL_DATA_KEY || "",
  leagues: list(env.LEAGUES), // override elenco campionati (id o codici)
  trackAllLeagues: env.TRACK_ALL_LEAGUES === "true", // tutti i campionati attivi (piani a pagamento)
  maxRequestsPerMinute: num(env.MAX_REQUESTS_PER_MINUTE, 0), // 0 = default del provider
  refreshMinutes: num(env.REFRESH_MINUTES, 180), // aggiornamento completo campionati
  liveRefreshMinutes: num(env.LIVE_REFRESH_MINUTES, 15), // aggiornamento partite del giorno
  anthropicModel: env.ANTHROPIC_MODEL || "claude-opus-5-5",
  aiEnabled: Boolean(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN) && env.AI_ENABLED !== "false",
  aiAutoTopMatches: num(env.AI_AUTO_TOP_MATCHES, 0), // analisi AI automatiche per ciclo
  oddsApiKey: env.ODDS_API_KEY || "",
  oddsRegions: env.ODDS_REGIONS || "eu",
  oddsMarkets: env.ODDS_MARKETS || "h2h,totals",
  oddsBookmakers: list(env.ODDS_BOOKMAKERS),
  oddsRefreshMinutes: num(env.ODDS_REFRESH_MINUTES, 360),
  valueEdgeMin: num(env.VALUE_EDGE_MIN, 0.04), // vantaggio minimo per segnalare un value bet (4%)
  kellyFraction: num(env.KELLY_FRACTION, 0.25), // frazione di Kelly per la puntata suggerita
  santoSessionBudgetCents: num(env.SANTO_SESSION_BUDGET_CENTS, 200), // tetto di spesa per conversazione con Santo ($2)
  adminToken: env.ADMIN_TOKEN || "",
  dataFile: env.DATA_FILE || path.join(ROOT, "data", "db.json"),
};
