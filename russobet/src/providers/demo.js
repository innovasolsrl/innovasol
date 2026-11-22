// Provider DEMO: genera campionati simulati (squadre e giocatori di fantasia) per
// provare l'app senza chiavi API. I dati sono chiaramente marcati come simulati.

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

function poisson(lambda, r) {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= r();
  } while (p > L);
  return k - 1;
}

const COLORS = { ITA: ["#0b8f3a", "#f2f2f2", "#ce2b37"], ENG: ["#f2f2f2", "#cf142b", "#1d2a5b"], ESP: ["#c60b1e", "#ffc400", "#c60b1e"],
  GER: ["#1b1b1b", "#dd0000", "#ffce00"], FRA: ["#0055a4", "#f2f2f2", "#ef4135"], BRA: ["#009c3b", "#ffdf00", "#002776"] };
function leagueBadge(def) {
  const [a, b, c] = COLORS[def.code.slice(0, 3)];
  const tier = def.code.slice(3);
  const label = def.name.replace(/^Demo /, "").split(" ").map((w) => w[0]).join("").slice(0, 3).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><clipPath id="s"><path d="M32 3 L58 12 V31 C58 46 47 56 32 61 C17 56 6 46 6 31 V12 Z"/></clipPath></defs>
<g clip-path="url(#s)"><rect width="22" height="64" fill="${a}"/><rect x="21" width="22" height="64" fill="${b}"/><rect x="42" width="22" height="64" fill="${c}"/>
<rect y="22" width="64" height="22" fill="#0b1222" opacity=".82"/></g>
<path d="M32 3 L58 12 V31 C58 46 47 56 32 61 C17 56 6 46 6 31 V12 Z" fill="none" stroke="#f5b301" stroke-width="2"/>
<text x="32" y="38.5" text-anchor="middle" font-family="Arial,sans-serif" font-weight="800" font-size="${label.length > 2 ? 12 : 15}" fill="#fff">${label}</text>
<text x="32" y="53" text-anchor="middle" font-family="Arial,sans-serif" font-weight="800" font-size="8" fill="#0b1222">${tier === "1" ? "★" : tier}</text></svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

const LEAGUES = [
  { code: "ITA1", name: "Demo Serie Alfa", country: "Italia", flag: "🇮🇹", teams: 20 },
  { code: "ITA2", name: "Demo Serie Beta", country: "Italia", flag: "🇮🇹", teams: 20 },
  { code: "ENG1", name: "Demo Premier", country: "Inghilterra", flag: "🏴", teams: 20 },
  { code: "ESP1", name: "Demo Liga", country: "Spagna", flag: "🇪🇸", teams: 20 },
  { code: "GER1", name: "Demo Bundesliga", country: "Germania", flag: "🇩🇪", teams: 18 },
  { code: "FRA1", name: "Demo Ligue", country: "Francia", flag: "🇫🇷", teams: 18 },
  { code: "BRA1", name: "Demo Brasileirão", country: "Brasile", flag: "🇧🇷", teams: 20 },
];

const PREFIX = ["Atletico", "Real", "Sporting", "Union", "Dinamo", "Olimpia", "Virtus", "Racing", "Inter", "Athletic", "Città di", "Fortitudo"];
const CITY = ["Aurora", "Valmonte", "Portoverde", "Roccalta", "Lumina", "Castelnero", "Belfiore", "Marenova", "Pietralunga", "Solaris",
  "Monteluce", "Riva d'Oro", "Altamura Nord", "Ventosa", "Torregrande", "Fontebella", "Lagoazzurro", "Campolungo", "Selvarossa", "Borgo Stella",
  "Arcadia", "Nebbiolo", "Cervara", "Ostrava Nova", "Kingsbridge", "Westholm", "San Lorenzo Alto", "Vila Serena", "Rheinau", "Montclair"];
const FIRST = ["Luca", "Marco", "Diego", "Jonas", "Theo", "Rafael", "Kai", "Enzo", "Mateo", "Noah", "Iker", "Leon", "Bruno", "Elia", "Hugo", "Davi"];
const LAST = ["Ferraro", "Vidal", "Kowalski", "Moreau", "Santos", "Lindqvist", "Okafor", "Bianchi", "Duarte", "Novak", "Hartmann", "Rossi", "Garnier", "Costa", "Mendes", "Akande"];

function seasonYear(now = new Date()) {
  return now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
}

function buildLeague(def, idx) {
  const r = rng(1000 + idx * 7919);
  const year = seasonYear();
  const usedNames = new Set();
  const teams = [];
  for (let i = 0; i < def.teams; i++) {
    let name;
    do {
      name = `${PREFIX[Math.floor(r() * PREFIX.length)]} ${CITY[Math.floor(r() * CITY.length)]}`;
    } while (usedNames.has(name));
    usedNames.add(name);
    const quality = r();
    teams.push({
      id: `demo-${def.code}-t${i}`,
      name,
      logo: null,
      att: 0.7 + quality * 0.75 + (r() - 0.5) * 0.15,
      def: 1.3 - quality * 0.6 + (r() - 0.5) * 0.15,
      players: Array.from({ length: 4 }, (_, k) => ({
        id: `demo-${def.code}-p${i}-${k}`,
        name: `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]}`,
        share: [0.32, 0.2, 0.12, 0.08][k],
        position: ["Attacker", "Attacker", "Midfielder", "Midfielder"][k],
      })),
    });
  }

  // Calendario all'italiana (andata e ritorno) con metodo del cerchio.
  const n = teams.length;
  const order = teams.map((_, i) => i);
  const rounds = [];
  for (let rd = 0; rd < n - 1; rd++) {
    const pairs = [];
    for (let i = 0; i < n / 2; i++) {
      const h = order[i];
      const a = order[n - 1 - i];
      pairs.push(rd % 2 === 0 ? [h, a] : [a, h]);
    }
    rounds.push(pairs);
    order.splice(1, 0, order.pop());
  }
  const all = [...rounds, ...rounds.map((p) => p.map(([h, a]) => [a, h]))];

  const start = new Date(Date.UTC(year, 7, 16 + ((6 - new Date(Date.UTC(year, 7, 16)).getUTCDay() + 7) % 7), 15));
  const now = Date.now();
  const matches = [];
  const goalsBy = new Map();
  all.forEach((pairs, rd) => {
    pairs.forEach(([h, a], k) => {
      const slot = [[0, 14], [0, 17], [0, 19.75], [1, 12.5], [1, 14], [1, 17], [1, 19.75]][k % 7];
      const date = new Date(start.getTime() + (rd * 7 + slot[0]) * 864e5 + (slot[1] - 15) * 3600e3);
      const home = teams[h];
      const away = teams[a];
      const m = {
        id: `demo-${def.code}-m${rd}-${k}`,
        leagueId: `demo-${def.code}`,
        date: date.toISOString(),
        status: "NS",
        statusDetail: "Not Started",
        round: `Giornata ${rd + 1}`,
        venue: `Stadio ${home.name.split(" ").slice(-1)[0]}`,
        home: { id: home.id, name: home.name, logo: null },
        away: { id: away.id, name: away.name, logo: null },
        goals: { home: null, away: null },
      };
      if (date.getTime() + 2 * 3600e3 < now) {
        const gh = poisson(1.45 * home.att * away.def, r);
        const ga = poisson(1.12 * away.att * home.def, r);
        m.status = "FT";
        m.statusDetail = "Match Finished";
        m.goals = { home: gh, away: ga };
        for (const [team, g] of [[home, gh], [away, ga]]) {
          for (let j = 0; j < g; j++) {
            const x = r();
            let acc = 0;
            const p = team.players.find((pl) => (acc += pl.share) > x);
            if (p) goalsBy.set(p.id, (goalsBy.get(p.id) || 0) + 1);
          }
        }
      }
      matches.push(m);
    });
  });

  const played = matches.filter((m) => m.status === "FT");
  const table = new Map(teams.map((t) => [t.id, { team: { id: t.id, name: t.name, logo: null }, played: 0, win: 0, draw: 0, lose: 0, gf: 0, ga: 0, points: 0, formArr: [] }]));
  for (const m of played.sort((a, b) => a.date.localeCompare(b.date))) {
    const H = table.get(m.home.id);
    const A = table.get(m.away.id);
    H.played++; A.played++;
    H.gf += m.goals.home; H.ga += m.goals.away;
    A.gf += m.goals.away; A.ga += m.goals.home;
    if (m.goals.home > m.goals.away) { H.win++; A.lose++; H.points += 3; H.formArr.push("W"); A.formArr.push("L"); }
    else if (m.goals.home < m.goals.away) { A.win++; H.lose++; A.points += 3; H.formArr.push("L"); A.formArr.push("W"); }
    else { H.draw++; A.draw++; H.points++; A.points++; H.formArr.push("D"); A.formArr.push("D"); }
  }
  const standings = [[...table.values()]
    .sort((a, b) => b.points - a.points || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf)
    .map((row, i) => ({ rank: i + 1, ...row, gd: row.gf - row.ga, form: row.formArr.slice(-5).reverse().join(""), formArr: undefined }))];

  const players = teams.flatMap((t) => t.players.map((p) => ({ ...p, team: { id: t.id, name: t.name, logo: null } })));
  const scorers = players
    .map((p) => ({
      id: p.id, name: p.name, photo: null, team: p.team, position: p.position,
      appearances: Math.max(1, Math.round(played.length / (n / 2)) - Math.floor(r() * 3)),
      goals: goalsBy.get(p.id) || 0,
      assists: Math.floor(r() * 5),
    }))
    .sort((a, b) => b.goals - a.goals)
    .slice(0, 25);

  const nextMatches = matches.filter((m) => m.status === "NS").slice(0, n / 2);
  const injuries = [];
  for (const p of scorers.slice(0, 12)) {
    if (r() < 0.2) {
      const m = nextMatches.find((x) => x.home.id === p.team.id || x.away.id === p.team.id);
      injuries.push({ player: { id: p.id, name: p.name }, team: p.team, type: r() < 0.7 ? "Missing Fixture" : "Questionable", reason: r() < 0.6 ? "Infortunio muscolare" : "Squalifica", matchId: m?.id });
    }
  }

  // Quote simulate di tre bookmaker fittizi: derivano dalle forze reali delle squadre
  // (che il modello non conosce) con rumore e margine, come farebbe un bookmaker.
  const byId = new Map(teams.map((t) => [t.id, t]));
  // Ogni bookmaker ha una percezione leggermente distorta di alcune squadre (popolarità, ritardi).
  const rb = rng(9000 + idx * 17);
  const bias = new Map(teams.map((t) => [t.id, (rb() - 0.5) * 0.22]));
  const BOOKS = [["bk-a", "Bookmaker Alfa", 0.055], ["bk-b", "Bookmaker Beta", 0.065], ["bk-c", "Exchange Gamma", 0.03]];
  const oddsFor = (m, rr, drift) => {
    const H = byId.get(m.home.id), A = byId.get(m.away.id);
    const lh = 1.45 * H.att * A.def * (1 + bias.get(H.id) - bias.get(A.id) / 2 + (rr() - 0.5) * 0.08 + drift);
    const la = 1.12 * A.att * H.def * (1 + bias.get(A.id) - bias.get(H.id) / 2 + (rr() - 0.5) * 0.08 - drift);
    const pm = (k, l) => { let f = 1; for (let i = 2; i <= k; i++) f *= i; return Math.exp(-l) * l ** k / f; };
    let ph = 0, pd = 0, pa = 0, o15 = 0, o25 = 0, o35 = 0, gg = 0;
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
      const q = pm(i, lh) * pm(j, la);
      if (i > j) ph += q; else if (i === j) pd += q; else pa += q;
      if (i + j > 1) o15 += q; if (i + j > 2) o25 += q; if (i + j > 3) o35 += q; if (i && j) gg += q;
    }
    return BOOKS.map(([key, title, margin]) => {
      const price = (pp) => Math.max(1.01, Math.round((1 / (pp * (1 + margin) * (1 + (rr() - 0.5) * 0.04))) * 100) / 100);
      return {
        key, title, lastUpdate: new Date().toISOString(),
        markets: { "1": price(ph), X: price(pd), "2": price(pa), "O1.5": price(o15), "U1.5": price(1 - o15), "O2.5": price(o25), "U2.5": price(1 - o25),
          "O3.5": price(o35), "U3.5": price(1 - o35), GG: price(gg), NG: price(1 - gg) },
      };
    });
  };
  const ro = rng(5000 + idx * 31);
  const oddsWindowStart = now - 22 * 864e5;
  const odds = matches
    .filter((m) => Date.parse(m.date) > oddsWindowStart && Date.parse(m.date) < now + 15 * 864e5)
    .map((m) => ({
      matchId: m.id, eventId: m.id, commence: m.date, home: m.home.name, away: m.away.name,
      opening: oddsFor(m, ro, (ro() - 0.5) * 0.1),
      bookmakers: oddsFor(m, ro, 0),
    }));

  return {
    odds,
    info: {
      id: `demo-${def.code}`,
      sourceId: def.code,
      name: def.name,
      type: "League",
      logo: leagueBadge(def),
      country: def.country,
      flag: null,
      flagEmoji: def.flag,
      season: year,
      coverage: { standings: true, injuries: true, players: true },
    },
    data: { standings, matches, scorers, assists: [...scorers].sort((a, b) => b.assists - a.assists).slice(0, 15), injuries },
  };
}

export function createDemoProvider() {
  let cache = null;
  const build = () => (cache ||= LEAGUES.map(buildLeague));
  return {
    name: "demo",
    label: "Demo (dati simulati)",
    async listLeagues() {
      cache = null; // rigenera con la data corrente
      return build().map((l) => l.info);
    },
    async loadLeague(league) {
      return build().find((l) => l.info.id === league.id).data;
    },
    async loadDay() {
      return [];
    },
    // Quote simulate (già abbinate alle partite tramite matchId).
    async loadOdds(league) {
      return build().find((l) => l.info.id === league.id).odds;
    },
  };
}
