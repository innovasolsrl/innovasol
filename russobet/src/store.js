// Archivio dati persistente su file JSON (nessun database esterno richiesto).
import fs from "node:fs";
import path from "node:path";
import { config } from "./config.js";

const empty = () => ({
  meta: { provider: null, lastFullUpdate: null, lastLiveUpdate: null, nextUpdate: null, updating: false, lastError: null },
  leagues: {},      // leagueId -> { info, standings, matches, scorers, assists, injuries, model, updatedAt }
  predictions: {},  // matchId -> pronostico pre-partita congelato (per lo storico delle performance)
  ai: {},           // matchId -> analisi AI
});

let db = empty();
let saveTimer = null;

export function load() {
  try {
    if (fs.existsSync(config.dataFile)) {
      db = { ...empty(), ...JSON.parse(fs.readFileSync(config.dataFile, "utf8")) };
      db.meta.updating = false;
    }
  } catch (err) {
    console.error("[store] impossibile leggere il database, si riparte da zero:", err.message);
    db = empty();
  }
  return db;
}

export function get() {
  return db;
}

export function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(path.dirname(config.dataFile), { recursive: true });
      const tmp = config.dataFile + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(db));
      fs.renameSync(tmp, config.dataFile);
    } catch (err) {
      console.error("[store] salvataggio fallito:", err.message);
    }
  }, 500);
}

export function reset() {
  db = empty();
  save();
}
