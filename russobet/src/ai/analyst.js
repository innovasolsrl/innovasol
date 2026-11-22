// Analista AI di RussoBet basato su Claude.
// Fase 1 - Ricerca: Claude cerca sul web notizie aggiornate (infortuni, squalifiche,
//           formazioni probabili, stato di forma dei giocatori, motivazioni).
// Fase 2 - Analisi: Claude combina i dati del modello statistico con la ricerca e
//           restituisce un JSON strutturato (probabilità corrette, fattori chiave, pronostico).
// Le correzioni dell'AI sono limitate a ±12 punti percentuali rispetto al modello
// statistico, così il pronostico resta ancorato ai numeri.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { config } from "../config.js";

let client = null;
const getClient = () => (client ||= new Anthropic());

const BETAS = ["server-side-fallback-2026-07-01"];
const MAX_SHIFT = 12;

const AnalysisSchema = z.object({
  probabilities: z.object({ home: z.number(), draw: z.number(), away: z.number() }),
  confidence: z.number(),
  risk: z.enum(["basso", "medio", "alto"]),
  pick: z.object({ market: z.string(), label: z.string(), probability: z.number() }),
  alternativePicks: z.array(z.object({ market: z.string(), label: z.string(), probability: z.number() })),
  keyFactors: z.array(z.object({ title: z.string(), detail: z.string(), favours: z.enum(["casa", "trasferta", "neutro"]) })),
  playersToWatch: z.array(z.object({ name: z.string(), team: z.string(), reason: z.string() })),
  absences: z.array(z.object({ name: z.string(), team: z.string(), status: z.string() })),
  summary: z.string(),
});

const JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["probabilities", "confidence", "risk", "pick", "alternativePicks", "keyFactors", "playersToWatch", "absences", "summary"],
  properties: {
    probabilities: {
      type: "object", additionalProperties: false, required: ["home", "draw", "away"],
      properties: { home: { type: "number" }, draw: { type: "number" }, away: { type: "number" } },
      description: "Probabilità finali 1X2 in percentuale (somma 100).",
    },
    confidence: { type: "number", description: "Affidabilità del pronostico da 0 a 100." },
    risk: { type: "string", enum: ["basso", "medio", "alto"] },
    pick: {
      type: "object", additionalProperties: false, required: ["market", "label", "probability"],
      properties: { market: { type: "string" }, label: { type: "string" }, probability: { type: "number" } },
    },
    alternativePicks: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["market", "label", "probability"],
        properties: { market: { type: "string" }, label: { type: "string" }, probability: { type: "number" } },
      },
    },
    keyFactors: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["title", "detail", "favours"],
        properties: { title: { type: "string" }, detail: { type: "string" }, favours: { type: "string", enum: ["casa", "trasferta", "neutro"] } },
      },
    },
    playersToWatch: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["name", "team", "reason"],
        properties: { name: { type: "string" }, team: { type: "string" }, reason: { type: "string" } },
      },
    },
    absences: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["name", "team", "status"],
        properties: { name: { type: "string" }, team: { type: "string" }, status: { type: "string" } },
      },
    },
    summary: { type: "string", description: "Analisi in italiano, 4-8 frasi." },
  },
};

const SYSTEM = `Sei Santo, l'analista calcistico senior di RussoBet, un servizio professionale di pronostici.
Lavori insieme a un modello statistico (Poisson Dixon-Coles + Elo, auto-calibrato sui risultati del campionato): i suoi numeri sono la base del pronostico e tu li correggi solo quando hai informazioni concrete che il modello non vede (assenze, formazioni, motivazioni di classifica, turnover per coppe, cambi di allenatore, condizioni particolari).
Rispondi sempre in italiano. Sii preciso e sobrio: non promettere vincite, indica il rischio con onestà e non inventare notizie. Se un'informazione non è verificata, dillo.`;

function textOf(message) {
  return message.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
}

function assertUsable(message) {
  if (message.stop_reason === "refusal") {
    throw new Error("L'AI ha rifiutato la richiesta" + (message.stop_details?.explanation ? `: ${message.stop_details.explanation}` : ""));
  }
}

async function research(match, league) {
  const kickoff = new Date(match.date).toLocaleString("it-IT", { dateStyle: "full", timeStyle: "short", timeZone: "Europe/Rome" });
  const messages = [{
    role: "user",
    content: `Fai una ricerca approfondita e aggiornata sulla partita ${match.home.name} - ${match.away.name} (${league.name}, ${league.country}, stagione ${league.season}), in programma ${kickoff}.
Cerca: infortunati e squalificati, formazioni probabili, stato di forma dei giocatori chiave (gol, assist, minutaggio), situazione di classifica e motivazioni, impegni ravvicinati (coppe/turnover), notizie su allenatori, precedenti recenti.
Alla fine scrivi un riepilogo in italiano a punti, separando i fatti verificati (con la fonte) dalle voci non confermate.`,
  }];
  const tools = [{ type: "web_search_20260209", name: "web_search", max_uses: 6 }];

  let msg;
  for (let i = 0; i < 4; i++) {
    msg = await getClient().beta.messages.create({
      model: config.anthropicModel,
      max_tokens: 16000,
      betas: BETAS,
      fallbacks: "default",
      output_config: { effort: "medium" },
      system: SYSTEM,
      tools,
      messages,
    });
    assertUsable(msg);
    if (msg.stop_reason !== "pause_turn") break;
    messages.splice(1, messages.length - 1, { role: "assistant", content: msg.content });
  }
  return textOf(msg);
}

function clampAndNormalise(ai, model) {
  const keys = ["home", "draw", "away"];
  const out = {};
  for (const k of keys) {
    const v = Number.isFinite(ai[k]) ? ai[k] : model[k];
    out[k] = Math.min(model[k] + MAX_SHIFT, Math.max(model[k] - MAX_SHIFT, v), 97);
    out[k] = Math.max(1, out[k]);
  }
  const s = out.home + out.draw + out.away;
  for (const k of keys) out[k] = Math.round((out[k] / s) * 1000) / 10;
  return out;
}

export async function analyseMatch({ match, league, prediction, standings, scorers, injuries, h2h }) {
  if (!config.aiEnabled) throw new Error("AI non configurata: imposta ANTHROPIC_API_KEY nel file .env");

  let researchText = "";
  try {
    researchText = await research(match, league);
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new Error("Chiave Anthropic non valida");
    console.warn("[ai] ricerca web non riuscita, analisi solo sui dati:", err.message);
    researchText = "Ricerca web non disponibile: basati solo sui dati forniti.";
  }

  const teamRows = (standings || []).flat().filter((r) => r.team.id === match.home.id || r.team.id === match.away.id);
  const teamScorers = (scorers || []).filter((p) => p.team.id === match.home.id || p.team.id === match.away.id).slice(0, 10);
  const dataPack = {
    partita: { casa: match.home.name, trasferta: match.away.name, data: match.date, turno: match.round, stadio: match.venue },
    campionato: { nome: league.name, paese: league.country, stagione: league.season, squadre: (standings?.[0] || []).length },
    classifica: teamRows,
    modelloStatistico: {
      probabilita1X2: prediction.probabilities,
      golAttesi: prediction.expectedGoals,
      risultatiEsatti: prediction.exactScores.slice(0, 5),
      mercati: prediction.markets.map((m) => ({ mercato: m.key, probabilita: m.probability })),
      fattori: prediction.factors,
      affidabilita: prediction.confidence,
    },
    marcatoriSquadre: teamScorers.map((p) => ({ nome: p.name, squadra: p.team.name, gol: p.goals, assist: p.assists, presenze: p.appearances })),
    indisponibiliDaFonteDati: (injuries || []).filter((i) => i.team.id === match.home.id || i.team.id === match.away.id),
    precedentiStagione: h2h,
  };

  const msg = await getClient().beta.messages.create({
    model: config.anthropicModel,
    max_tokens: 16000,
    betas: BETAS,
    fallbacks: "default",
    output_config: { effort: "high", format: { type: "json_schema", schema: JSON_SCHEMA } },
    system: SYSTEM,
    messages: [{
      role: "user",
      content: `Dati della partita e del modello statistico (JSON):
${JSON.stringify(dataPack)}

Ricerca web aggiornata:
${researchText}

Produci il pronostico finale. Le probabilità 1X2 sono percentuali che sommano a 100 e possono discostarsi dal modello statistico al massimo di ${MAX_SHIFT} punti per esito, solo con motivazioni concrete. Per "pick" scegli il mercato con il miglior equilibrio tra probabilità e valore (usa le chiavi del modello: 1, X, 2, 1X, X2, 12, O1.5, U1.5, O2.5, U2.5, O3.5, U3.5, GG, NG, MG01, MG23, MG4+). Indica 2-3 alternativePicks, 3-6 keyFactors e 2-4 playersToWatch.`,
    }],
  });
  assertUsable(msg);
  if (msg.stop_reason === "max_tokens") throw new Error("Risposta AI troncata, riprova");

  const parsed = AnalysisSchema.safeParse(JSON.parse(textOf(msg)));
  if (!parsed.success) throw new Error("Risposta AI non valida: " + parsed.error.issues[0]?.message);
  const a = parsed.data;

  return {
    matchId: match.id,
    model: msg.model,
    createdAt: new Date().toISOString(),
    probabilities: clampAndNormalise(a.probabilities, prediction.probabilities),
    rawAiProbabilities: a.probabilities,
    confidence: Math.round(Math.min(100, Math.max(0, a.confidence))),
    risk: a.risk,
    pick: a.pick,
    alternativePicks: a.alternativePicks.slice(0, 3),
    keyFactors: a.keyFactors.slice(0, 6),
    playersToWatch: a.playersToWatch.slice(0, 4),
    absences: a.absences,
    summary: a.summary,
    research: researchText,
  };
}
