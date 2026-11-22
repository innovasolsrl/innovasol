// Provider API-Football (api-sports.io): copre oltre 1000 campionati e tutte le serie.
// Documentazione: https://www.api-football.com/documentation-v3
import { countryIt } from "./countries.js";
import { config, DEFAULT_API_FOOTBALL_LEAGUES } from "../config.js";
import { createRateLimitedFetcher } from "../http.js";

const FINISHED = new Set(["FT", "AET", "PEN", "AWD", "WO"]);
const LIVE = new Set(["1H", "HT", "2H", "ET", "BT", "P", "LIVE", "INT", "SUSP"]);
const CANCELLED = new Set(["PST", "CANC", "ABD"]);

function normStatus(short) {
  if (FINISHED.has(short)) return "FT";
  if (LIVE.has(short)) return "LIVE";
  if (CANCELLED.has(short)) return "CANC";
  return "NS";
}

export function createApiFootballProvider() {
  const fetchJson = createRateLimitedFetcher({
    perMinute: config.maxRequestsPerMinute || 10,
    name: "API-Football",
  });
  const call = async (pathAndQuery) => {
    const data = await fetchJson(`https://${config.apiFootballHost}${pathAndQuery}`, {
      "x-apisports-key": config.apiFootballKey,
    });
    const errors = data.errors && (Array.isArray(data.errors) ? data.errors : Object.values(data.errors));
    if (errors && errors.length) throw new Error(`API-Football: ${errors.join("; ")}`);
    return data.response || [];
  };

  const mapFixture = (f, leagueId) => ({
    id: `af-${f.fixture.id}`,
    sourceId: f.fixture.id,
    leagueId,
    date: f.fixture.date,
    status: normStatus(f.fixture.status.short),
    statusDetail: f.fixture.status.long,
    elapsed: f.fixture.status.elapsed,
    round: f.league.round,
    venue: f.fixture.venue?.name || null,
    referee: f.fixture.referee || null,
    home: { id: `af-${f.teams.home.id}`, name: f.teams.home.name, logo: f.teams.home.logo },
    away: { id: `af-${f.teams.away.id}`, name: f.teams.away.name, logo: f.teams.away.logo },
    goals: { home: f.goals.home, away: f.goals.away },
  });

  return {
    name: "api-football",
    label: "API-Football",

    async listLeagues() {
      if (config.trackAllLeagues) {
        const all = await call(`/leagues?current=true`);
        return all.map((l) => mapLeague(l)).filter(Boolean);
      }
      const ids = config.leagues || DEFAULT_API_FOOTBALL_LEAGUES;
      const out = [];
      for (const id of ids) {
        try {
          const res = await call(`/leagues?id=${encodeURIComponent(id)}&current=true`);
          if (res[0]) out.push(mapLeague(res[0]));
        } catch (err) {
          console.warn(`[api-football] campionato ${id} non disponibile: ${err.message}`);
        }
      }
      return out.filter(Boolean);
    },

    async loadLeague(league) {
      const q = `league=${league.sourceId}&season=${league.season}`;
      const [standingsRes, fixturesRes, scorersRes, assistsRes, injuriesRes] = await Promise.all([
        call(`/standings?${q}`).catch(() => []),
        call(`/fixtures?${q}`),
        call(`/players/topscorers?${q}`).catch(() => []),
        call(`/players/topassists?${q}`).catch(() => []),
        league.coverage?.injuries ? call(`/injuries?${q}`).catch(() => []) : Promise.resolve([]),
      ]);

      const groups = standingsRes[0]?.league?.standings || [];
      const standings = groups.map((rows) =>
        rows.map((r) => ({
          rank: r.rank,
          group: r.group,
          team: { id: `af-${r.team.id}`, name: r.team.name, logo: r.team.logo },
          played: r.all.played,
          win: r.all.win,
          draw: r.all.draw,
          lose: r.all.lose,
          gf: r.all.goals.for,
          ga: r.all.goals.against,
          gd: r.goalsDiff,
          points: r.points,
          form: r.form || "",
          description: r.description || null,
          home: { played: r.home.played, win: r.home.win, draw: r.home.draw, lose: r.home.lose, gf: r.home.goals.for, ga: r.home.goals.against },
          away: { played: r.away.played, win: r.away.win, draw: r.away.draw, lose: r.away.lose, gf: r.away.goals.for, ga: r.away.goals.against },
        })),
      );

      const mapPlayer = (p) => {
        const s = p.statistics?.[0] || {};
        return {
          id: `afp-${p.player.id}`,
          name: p.player.name,
          photo: p.player.photo,
          age: p.player.age,
          nationality: p.player.nationality,
          team: { id: `af-${s.team?.id}`, name: s.team?.name, logo: s.team?.logo },
          position: s.games?.position || null,
          appearances: s.games?.appearences ?? 0,
          minutes: s.games?.minutes ?? 0,
          rating: s.games?.rating ? Number(s.games.rating) : null,
          goals: s.goals?.total ?? 0,
          assists: s.goals?.assists ?? 0,
          shots: s.shots?.total ?? 0,
          shotsOn: s.shots?.on ?? 0,
          penalties: s.penalty?.scored ?? 0,
        };
      };

      const injuries = injuriesRes
        .filter((i) => i.fixture?.date && new Date(i.fixture.date) > new Date(Date.now() - 3 * 864e5))
        .map((i) => ({
          player: { id: `afp-${i.player.id}`, name: i.player.name, photo: i.player.photo },
          team: { id: `af-${i.team.id}`, name: i.team.name },
          type: i.player.type,
          reason: i.player.reason,
          matchId: `af-${i.fixture.id}`,
        }));

      return {
        standings,
        matches: fixturesRes.map((f) => mapFixture(f, league.id)),
        scorers: scorersRes.map(mapPlayer),
        assists: assistsRes.map(mapPlayer),
        injuries,
      };
    },

    // Aggiornamento rapido: tutte le partite di oggi con una sola richiesta.
    async loadDay(dateStr, leagues) {
      const byId = new Map(leagues.map((l) => [l.sourceId, l]));
      const res = await call(`/fixtures?date=${dateStr}`);
      return res
        .filter((f) => byId.has(f.league.id) && byId.get(f.league.id).season === f.league.season)
        .map((f) => mapFixture(f, byId.get(f.league.id).id));
    },
  };
}

function mapLeague(l) {
  const season = l.seasons?.find((s) => s.current) || l.seasons?.[l.seasons.length - 1];
  if (!season) return null;
  return {
    id: `af-${l.league.id}`,
    sourceId: l.league.id,
    name: l.league.name,
    type: l.league.type, // League | Cup
    logo: l.league.logo,
    country: countryIt(l.country?.name || "World"),
    countryCode: l.country?.code || null,
    flag: l.country?.flag || null,
    season: season.year,
    seasonStart: season.start,
    seasonEnd: season.end,
    coverage: {
      standings: Boolean(season.coverage?.standings),
      injuries: Boolean(season.coverage?.injuries),
      players: Boolean(season.coverage?.top_scorers),
    },
  };
}
