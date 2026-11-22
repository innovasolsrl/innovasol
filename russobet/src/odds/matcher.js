// Abbinamento tra gli eventi dei bookmaker e le partite della fonte dati
// (i nomi delle squadre differiscono: "Inter" / "Inter Milan", "Bayern München" / "Bayern Munich").
const STOP = new Set(["fc", "cf", "ac", "as", "ss", "ssc", "us", "afc", "sc", "sv", "vfl", "vfb", "tsg", "fk", "cd", "ud", "rc", "rcd",
  "ca", "club", "calcio", "de", "la", "le", "cp", "sl", "bc", "sk", "if", "bk", "aik", "fsv", "spvgg", "1", "the", "and", "football", "futbol", "clube", "sporting"]);
const ALIAS = {
  internazionale: "inter", "inter milan": "inter", "man utd": "manchester united", "man united": "manchester united", "man city": "manchester city",
  wolves: "wolverhampton", spurs: "tottenham", "nottm forest": "nottingham forest", "bayern munchen": "bayern munich", "munchen": "munich",
  "paris saint germain": "psg", "paris sg": "psg", "atletico madrid": "atletico", "atl madrid": "atletico", "athletic bilbao": "athletic",
  "borussia monchengladbach": "gladbach", "monchengladbach": "gladbach", "koln": "cologne", "hellas verona": "verona", "brighton hove albion": "brighton",
};

export function normaliseTeam(name) {
  let s = String(name || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  for (const [k, v] of Object.entries(ALIAS)) s = s.replace(new RegExp(`(^| )${k}( |$)`), `$1${v}$2`);
  return s.split(" ").filter((t) => t && !STOP.has(t));
}

export function teamSimilarity(a, b) {
  const A = normaliseTeam(a), B = normaliseTeam(b);
  if (!A.length || !B.length) return 0;
  if (A.join(" ") === B.join(" ")) return 1;
  const setB = new Set(B);
  const inter = A.filter((t) => setB.has(t) || B.some((u) => u.length >= 4 && t.length >= 4 && (u.startsWith(t.slice(0, 5)) || t.startsWith(u.slice(0, 5))))).length;
  const containment = inter / Math.min(A.length, B.length);
  const jaccard = inter / (A.length + B.length - inter);
  return Math.max(jaccard, containment * 0.9);
}

/** Restituisce una mappa matchId -> evento quote. */
export function matchEvents(matches, events) {
  const out = new Map();
  const used = new Set();
  for (const m of matches) {
    const t = Date.parse(m.date);
    let best = null;
    for (const e of events) {
      if (used.has(e.eventId) || Math.abs(Date.parse(e.commence) - t) > 3 * 3600e3) continue;
      const sh = teamSimilarity(m.home.name, e.home), sa = teamSimilarity(m.away.name, e.away);
      const score = sh + sa;
      if (Math.min(sh, sa) < 0.3 && score < 1.2) continue;
      if (!best || score > best.score) best = { e, score };
    }
    if (best && best.score >= 0.9) {
      out.set(m.id, best.e);
      used.add(best.e.eventId);
    }
  }
  return out;
}
