// Crea dist/snapshot.json e dist/crests/ con i DATI REALI scaricati dall'app (data/db.json):
// campionati, squadre, risultati, classifiche e marcatori veri, con gli stemmi in locale.
// Uso: avvia prima l'app con una chiave reale, poi: npm run build:snapshot
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { countryIt } from "../src/providers/countries.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const db = JSON.parse(fs.readFileSync(path.join(root, "data", "db.json"), "utf8"));
const out = path.join(root, "dist");
fs.mkdirSync(path.join(out, "crests"), { recursive: true });

const crests = new Map(); // url remoto -> percorso locale
const local = (url) => {
  if (!url) return null;
  if (!crests.has(url)) crests.set(url, `crests/${path.basename(new URL(url).pathname)}`);
  return crests.get(url);
};
const team = (t) => ({ id: t.id, name: t.name, logo: local(t.logo) });
const player = (p) => ({ id: p.id, name: p.name, team: team(p.team), position: p.position, appearances: p.appearances, goals: p.goals, assists: p.assists });

const leagues = Object.values(db.leagues)
  .filter((l) => l.matches.some((m) => m.status === "NS" && Date.parse(m.date) > Date.now()))
  .map((l) => ({
    info: { ...l.info, country: countryIt(l.info.country), logo: local(l.info.logo), flag: null },
    standings: (l.standings || []).map((g) => g.map((r) => ({ rank: r.rank, group: r.group, team: team(r.team), played: r.played, win: r.win, draw: r.draw, lose: r.lose, gf: r.gf, ga: r.ga, gd: r.gd, points: r.points, form: r.form }))),
    matches: l.matches.map((m) => ({ id: m.id, leagueId: m.leagueId, date: m.date, status: m.status, round: m.round, venue: m.venue, home: team(m.home), away: team(m.away), goals: m.goals })),
    scorers: (l.scorers || []).map(player),
    assists: (l.assists || []).slice(0, 15).map(player),
    injuries: [],
  }));

let ok = 0, failed = 0;
for (const [url, rel] of crests) {
  const dest = path.join(out, rel);
  if (fs.existsSync(dest)) { ok++; continue; }
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
    ok++;
  } catch (err) {
    failed++;
    console.warn("stemma non scaricato:", url, err.message);
  }
}
// Gli stemmi non scaricati vengono tolti: l'app mostra le iniziali della squadra.
const missing = new Set([...crests.values()].filter((rel) => !fs.existsSync(path.join(out, rel))));
const json = JSON.stringify({ source: "football-data.org", createdAt: new Date().toISOString(), leagues }, (k, v) => (k === "logo" && missing.has(v) ? null : v));
fs.writeFileSync(path.join(out, "snapshot.json"), json);
console.log(`snapshot.json: ${leagues.length} campionati, ${Math.round(json.length / 1024)} KB · stemmi: ${ok} scaricati, ${failed} non disponibili`);
