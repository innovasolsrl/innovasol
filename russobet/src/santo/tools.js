// Strumenti di Santo: danno all'agente accesso ai dati di RussoBet (pronostici, quote,
// value bet, classifiche, marcatori, rendimento) e alla schedina dell'utente.
import * as core from "../api-core.js";
import { buildSelection, evaluateSlip, suggestedStake, RISK_PROFILES } from "../accounts-core.js";

const obj = (properties, required = []) => ({ type: "object", properties, required });

export const SANTO_TOOLS = [
  {
    name: "elenco_campionati",
    description: "Elenca i campionati seguiti da RussoBet con id, nazione, partite giocate e precisione del modello. Usalo per trovare l'id di un campionato.",
    input_schema: obj({}),
  },
  {
    name: "cerca_partite",
    description: "Cerca le prossime partite con il pronostico RussoBet (probabilità 1X2, pronostico principale, affidabilità, quote migliori). Filtra per nome squadra e/o id campionato.",
    input_schema: obj({
      squadra: { type: "string", description: "Nome (anche parziale) di una squadra" },
      campionato_id: { type: "string", description: "Id del campionato da elenco_campionati" },
      giorni: { type: "integer", description: "Orizzonte in giorni, da 1 a 14 (predefinito 7)" },
    }),
  },
  {
    name: "dettaglio_partita",
    description: "Analisi completa di una partita: probabilità di tutti i mercati, gol attesi, risultati esatti, forma, Elo, assenze, classifica e analisi delle quote (miglior quota, probabilità di mercato, vantaggio, puntata suggerita).",
    input_schema: obj({ partita_id: { type: "string" } }, ["partita_id"]),
  },
  {
    name: "value_bet",
    description: "Elenco dei value bet: selezioni in cui la probabilità stimata da RussoBet supera quella implicita nella miglior quota disponibile. Ordinati per vantaggio.",
    input_schema: obj({
      giorni: { type: "integer", description: "Orizzonte in giorni (predefinito 7)" },
      vantaggio_minimo: { type: "number", description: "Vantaggio minimo in punti percentuali (es. 5)" },
    }),
  },
  {
    name: "classifica",
    description: "Classifica di un campionato con punti, gol e forma.",
    input_schema: obj({ campionato_id: { type: "string" } }, ["campionato_id"]),
  },
  {
    name: "marcatori",
    description: "Migliori marcatori e assistman di un campionato.",
    input_schema: obj({ campionato_id: { type: "string" } }, ["campionato_id"]),
  },
  {
    name: "rendimento_modello",
    description: "Rendimento storico verificato dei pronostici RussoBet: percentuali vinte, ROI dei value bet, precisione per campionato.",
    input_schema: obj({}),
  },
  {
    name: "schedine_utente",
    description: "Le schedine salvate dall'utente con stato (in attesa, vinta, persa), quota totale, probabilità e valore atteso. Include bankroll e profilo di rischio.",
    input_schema: obj({}),
  },
  {
    name: "crea_schedina",
    description: "Salva una schedina nel profilo dell'utente. Usalo SOLO quando l'utente chiede esplicitamente di salvarla. RussoBet non accetta scommesse: la schedina è solo un promemoria con quote e probabilità.",
    input_schema: obj({
      selezioni: {
        type: "array",
        items: obj({ partita_id: { type: "string" }, mercato: { type: "string", description: "Chiave mercato: 1, X, 2, 1X, X2, 12, O1.5, U1.5, O2.5, U2.5, O3.5, U3.5, GG, NG, MG01, MG23, MG4+" } }, ["partita_id", "mercato"]),
      },
      puntata: { type: "number", description: "Importo indicativo in euro" },
      nota: { type: "string" },
    }, ["selezioni"]),
  },
];

const pickRow = (r) => ({ mercato: r.key, quota: r.best, bookmaker: r.bestBookmaker, prob_finale: r.probability, prob_modello: r.modelProbability, prob_mercato: r.marketProbability, vantaggio: r.edge, puntata_pct_bankroll: r.stakePct, movimento_pct: r.movement });

function cardSummary(m) {
  return {
    partita_id: m.id, data: m.date, campionato: m.league.name, casa: m.home.name, trasferta: m.away.name, stato: m.status,
    probabilita: m.prediction?.probabilities, pronostico: m.prediction?.mainPick, consiglio: m.prediction?.bestBet, affidabilita: m.prediction?.confidence,
    quote: m.odds ? { "1": m.odds["1"]?.odds, X: m.odds.X?.odds, "2": m.odds["2"]?.odds, "O2.5": m.odds["O2.5"]?.odds, "U2.5": m.odds["U2.5"]?.odds } : null,
    value_bet: m.odds?.topValue || null,
  };
}

/** Esegue uno strumento e restituisce il testo (JSON) da rimandare a Santo. */
export function runSantoTool(name, input, { db, user, saveSlip }) {
  const settings = user.settings;
  switch (name) {
    case "elenco_campionati":
      return core.listLeagues(db).map((l) => ({ id: l.id, nome: l.name, nazione: l.country, giocate: l.played, pronostici: l.upcoming, precisione_1x2: l.model?.metrics?.accuracy1x2 ?? null }));
    case "cerca_partite": {
      const q = String(input.squadra || "").toLowerCase();
      return core.listPredictions(db, { days: input.giorni || 7 })
        .filter((m) => m.status === "NS" && (!input.campionato_id || m.league.id === input.campionato_id) && (!q || `${m.home.name} ${m.away.name}`.toLowerCase().includes(q)))
        .slice(0, 25).map(cardSummary);
    }
    case "dettaglio_partita": {
      const d = core.matchDetail(db, input.partita_id);
      if (!d) return { errore: "Partita non trovata" };
      const p = d.fullPrediction;
      return {
        ...cardSummary(d),
        gol_attesi: p?.expectedGoals, risultati_esatti: p?.exactScores?.slice(0, 5),
        mercati: p?.markets.map((x) => ({ mercato: x.key, probabilita: x.probability, quota_equa: x.fairOdds })),
        fattori: p?.factors, classifica: d.standings,
        quote: p?.odds ? { margini: p.odds.margins, peso_mercato: p.odds.marketWeight, mercati: p.odds.rows.map(pickRow), value_bet: p.odds.valueBets.map(pickRow) } : "Quote non disponibili",
        puntata_suggerita_euro: p?.odds?.topValue ? suggestedStake(settings, p.odds.topValue.probability, p.odds.topValue.best) : null,
        ultime: { casa: d.recent.home.map((x) => `${x.home.name} ${x.goals.home}-${x.goals.away} ${x.away.name}`), trasferta: d.recent.away.map((x) => `${x.home.name} ${x.goals.home}-${x.goals.away} ${x.away.name}`) },
        indisponibili: d.injuries.map((i) => `${i.player.name} (${i.team.name}): ${i.reason || i.type}`),
      };
    }
    case "value_bet":
      return core.listValueBets(db, { days: input.giorni || 7, minEdge: input.vantaggio_minimo || 0 }).slice(0, 20).map((v) => ({
        partita_id: v.match.id, partita: `${v.match.home.name} - ${v.match.away.name}`, data: v.match.date, campionato: v.match.league.name,
        ...pickRow(v.bet), puntata_suggerita_euro: suggestedStake(settings, v.bet.probability, v.bet.best), affidabilita: v.confidence,
      }));
    case "classifica": {
      const l = core.leagueDetail(db, input.campionato_id);
      return l ? l.standings.map((g) => g.map((r) => ({ pos: r.rank, squadra: r.team.name, pt: r.points, pg: r.played, gf: r.gf, gs: r.ga, forma: r.form }))) : { errore: "Campionato non trovato" };
    }
    case "marcatori": {
      const l = core.leagueDetail(db, input.campionato_id);
      return l ? { marcatori: l.scorers.slice(0, 15).map((p) => ({ nome: p.name, squadra: p.team.name, gol: p.goals, assist: p.assists, presenze: p.appearances })), assist: l.assists.slice(0, 10).map((p) => ({ nome: p.name, squadra: p.team.name, assist: p.assists })) } : { errore: "Campionato non trovato" };
    }
    case "rendimento_modello": {
      const p = core.performance(db);
      return { pronostico_principale: p.main, value_bet: p.valueBets, esito_1x2: p.oneXTwo, under_over: p.over25, goal_nogoal: p.btts, per_campionato: p.models.map((m) => ({ nome: m.name, precisione_1x2: m.accuracy1x2, partite_test: m.tested })), nota: p.backfilled ? `${p.backfilled} verifiche sono retroattive (pronostici ricalcolati con i soli dati precedenti alla partita).` : null };
    }
    case "schedine_utente":
      return { bankroll: settings.bankroll, profilo_rischio: RISK_PROFILES[settings.riskProfile]?.label, limite_settimanale: settings.weeklyLimit, schedine: user.slips.slice(-10).map((s) => evaluateSlip(db, s)) };
    case "crea_schedina": {
      const selections = [];
      for (const s of input.selezioni || []) {
        const r = buildSelection(db, s.partita_id, s.mercato);
        if (r.error) return { errore: `${r.error}: ${s.partita_id} ${s.mercato}` };
        selections.push(r.selection);
      }
      if (!selections.length) return { errore: "Nessuna selezione" };
      return saveSlip({ selections, stake: Number(input.puntata) || 0, note: input.nota || "Creata con Santo" });
    }
    default:
      return { errore: `Strumento sconosciuto: ${name}` };
  }
}
