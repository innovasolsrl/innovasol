// Provider football-data.org (v4). Il piano gratuito copre 12 competizioni principali.
// Documentazione: https://docs.football-data.org/general/v4/index.html
import { countryIt } from "./countries.js";
import { config } from "../config.js";
import { createRateLimitedFetcher } from "../http.js";

const DEFAULT_CODES = ["SA", "PL", "PD", "BL1", "FL1", "DED", "PPL", "ELC", "BSA", "CL", "EC", "WC"];

const STATUS = {
  FINISHED: "FT", AWARDED: "FT",
  IN_PLAY: "LIVE", PAUSED: "LIVE", LIVE: "LIVE",
  POSTPONED: "CANC", CANCELLED: "CANC", SUSPENDED: "CANC",
};

export function createFootballDataProvider() {
  const fetchJson = createRateLimitedFetcher({
    perMinute: config.maxRequestsPerMinute || 9,
    name: "football-data.org",
  });
  const call = (p) => fetchJson(`https://api.football-data.org/v4${p}`, { "X-Auth-Token": config.footballDataKey });
  const team = (t) => ({ id: `fd-${t.id}`, name: t.shortName || t.name, logo: t.crest });

  const mapMatch = (m, leagueId) => ({
    id: `fd-${m.id}`,
    sourceId: m.id,
    leagueId,
    date: m.utcDate,
    status: STATUS[m.status] || "NS",
    statusDetail: m.status,
    elapsed: null,
    round: m.matchday ? `Giornata ${m.matchday}` : m.stage,
    venue: m.venue || null,
    referee: m.referees?.[0]?.name || null,
    home: team(m.homeTeam),
    away: team(m.awayTeam),
    goals: { home: m.score?.fullTime?.home ?? null, away: m.score?.fullTime?.away ?? null },
  });

  return {
    name: "football-data",
    label: "football-data.org",

    async listLeagues() {
      const codes = config.leagues || DEFAULT_CODES;
      const out = [];
      for (const code of codes) {
        try {
          const c = await call(`/competitions/${encodeURIComponent(code)}`);
          const s = c.currentSeason;
          out.push({
            id: `fd-${c.code}`,
            sourceId: c.code,
            name: c.name,
            type: c.type === "CUP" ? "Cup" : "League",
            logo: c.emblem,
            country: countryIt(c.area?.name || "World"),
            countryCode: c.area?.code || null,
            flag: c.area?.flag || null,
            season: s ? Number(s.startDate.slice(0, 4)) : null,
            seasonStart: s?.startDate,
            seasonEnd: s?.endDate,
            coverage: { standings: true, injuries: false, players: true },
          });
        } catch (err) {
          console.warn(`[football-data] competizione ${code} non disponibile: ${err.message}`);
        }
      }
      return out;
    },

    async loadLeague(league) {
      const code = encodeURIComponent(league.sourceId);
      const [st, ms, sc] = await Promise.all([
        call(`/competitions/${code}/standings`).catch(() => ({ standings: [] })),
        call(`/competitions/${code}/matches`),
        call(`/competitions/${code}/scorers?limit=30`).catch(() => ({ scorers: [] })),
      ]);
      const standings = (st.standings || [])
        .filter((s) => s.type === "TOTAL")
        .map((s) =>
          s.table.map((r) => ({
            rank: r.position,
            group: s.group,
            team: team(r.team),
            played: r.playedGames,
            win: r.won,
            draw: r.draw,
            lose: r.lost,
            gf: r.goalsFor,
            ga: r.goalsAgainst,
            gd: r.goalDifference,
            points: r.points,
            form: (r.form || "").replace(/,/g, ""),
            description: null,
          })),
        );
      const scorers = (sc.scorers || []).map((s) => ({
        id: `fdp-${s.player.id}`,
        name: s.player.name,
        photo: null,
        nationality: s.player.nationality,
        team: team(s.team),
        position: s.player.section || null,
        appearances: s.playedMatches ?? 0,
        goals: s.goals ?? 0,
        assists: s.assists ?? 0,
        penalties: s.penalties ?? 0,
      }));
      return {
        standings,
        matches: (ms.matches || []).map((m) => mapMatch(m, league.id)),
        scorers,
        assists: [...scorers].sort((a, b) => b.assists - a.assists).filter((p) => p.assists > 0),
        injuries: [],
      };
    },

    async loadDay(dateStr, leagues) {
      const byCode = new Map(leagues.map((l) => [l.sourceId, l]));
      const res = await call(`/matches?dateFrom=${dateStr}&dateTo=${dateStr}`);
      return (res.matches || [])
        .filter((m) => byCode.has(m.competition?.code))
        .map((m) => mapMatch(m, byCode.get(m.competition.code).id));
    },
  };
}
