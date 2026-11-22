// Provider "istantanea": dati reali salvati (campionati, squadre, risultati, marcatori) usati dalla
// demo online. Le quote sono DIMOSTRATIVE: stimate da un modello semplice con margine, non di bookmaker reali.

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const BOOKS = [["demo-a", "Quota demo A", 0.05], ["demo-b", "Quota demo B", 0.065], ["demo-c", "Quota demo C", 0.035]];

function demoOdds(league, m, now) {
  const before = league.matches.filter((x) => x.status === "FT" && x.goals.home != null && Date.parse(x.date) < Date.parse(m.date));
  if (before.length < 20) return null;
  const tot = before.reduce((s, x) => s + x.goals.home + x.goals.away, 0) / before.length;
  const homeAvg = before.reduce((s, x) => s + x.goals.home, 0) / before.length;
  const stat = (id) => {
    const g = before.filter((x) => x.home.id === id || x.away.id === id).slice(-12);
    const gf = g.reduce((s, x) => s + (x.home.id === id ? x.goals.home : x.goals.away), 0);
    const ga = g.reduce((s, x) => s + (x.home.id === id ? x.goals.away : x.goals.home), 0);
    const k = 4; // regolarizzazione verso la media
    return { att: (gf + k * tot / 2) / (g.length + k) / (tot / 2), def: (ga + k * tot / 2) / (g.length + k) / (tot / 2) };
  };
  const H = stat(m.home.id), A = stat(m.away.id);
  const r = rng(hash(m.id));
  const build = (noise) => {
    const lh = homeAvg * H.att * A.def * (1 + (r() - 0.5) * noise);
    const la = (tot - homeAvg) * A.att * H.def * (1 + (r() - 0.5) * noise);
    const pm = (k, l) => { let f = 1; for (let i = 2; i <= k; i++) f *= i; return Math.exp(-l) * l ** k / f; };
    let ph = 0, pd = 0, pa = 0, o15 = 0, o25 = 0, o35 = 0, gg = 0;
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
      const q = pm(i, lh) * pm(j, la);
      if (i > j) ph += q; else if (i === j) pd += q; else pa += q;
      if (i + j > 1) o15 += q; if (i + j > 2) o25 += q; if (i + j > 3) o35 += q; if (i && j) gg += q;
    }
    return BOOKS.map(([key, title, margin]) => {
      const price = (p) => Math.max(1.01, Math.round((1 / (Math.max(0.02, p) * (1 + margin) * (1 + (r() - 0.5) * 0.04))) * 100) / 100);
      return { key, title, lastUpdate: new Date(now).toISOString(), markets: { "1": price(ph), X: price(pd), "2": price(pa), "O1.5": price(o15), "U1.5": price(1 - o15),
        "O2.5": price(o25), "U2.5": price(1 - o25), "O3.5": price(o35), "U3.5": price(1 - o35), GG: price(gg), NG: price(1 - gg) } };
    });
  };
  return { matchId: m.id, eventId: m.id, commence: m.date, home: m.home.name, away: m.away.name, opening: build(0.14), bookmakers: build(0.08) };
}

export function createSnapshotProvider(snapshot) {
  const byId = new Map(snapshot.leagues.map((l) => [l.info.id, l]));
  return {
    name: "snapshot",
    label: "football-data.org (istantanea)",
    createdAt: snapshot.createdAt,
    async listLeagues() {
      return snapshot.leagues.map((l) => l.info);
    },
    async loadLeague(info) {
      const l = byId.get(info.id);
      return { standings: l.standings, matches: l.matches.map((m) => ({ ...m, goals: { ...m.goals } })), scorers: l.scorers, assists: l.assists, injuries: [] };
    },
    async loadDay() {
      return [];
    },
    async loadOdds(info) {
      const l = byId.get(info.id);
      const now = Date.now();
      return l.matches
        .filter((m) => Date.parse(m.date) > now - 22 * 864e5 && Date.parse(m.date) < now + 15 * 864e5)
        .map((m) => demoOdds(l, m, now))
        .filter(Boolean);
    },
  };
}
