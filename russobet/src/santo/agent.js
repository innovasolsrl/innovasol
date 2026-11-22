// Santo in esecuzione: una sessione Managed Agents per ogni conversazione dell'utente.
// Gli strumenti di RussoBet (custom tool) vengono eseguiti qui nel server.
import Anthropic from "@anthropic-ai/sdk";
import fs from "node:fs";
import path from "node:path";
import { config } from "../config.js";
import { runSantoTool } from "./tools.js";

let client = null;
const getClient = () => (client ||= new Anthropic());
const IDS_FILE = path.join(path.dirname(config.dataFile), "santo.json");

export function santoIds() {
  if (process.env.SANTO_AGENT_ID && process.env.SANTO_ENVIRONMENT_ID) {
    return { agentId: process.env.SANTO_AGENT_ID, environmentId: process.env.SANTO_ENVIRONMENT_ID };
  }
  try {
    return JSON.parse(fs.readFileSync(IDS_FILE, "utf8"));
  } catch {
    return null;
  }
}
export const saveSantoIds = (ids) => fs.writeFileSync(IDS_FILE, JSON.stringify(ids, null, 2));
export const santoReady = () => config.aiEnabled && Boolean(santoIds());

const busy = new Set();
const TURN_TIMEOUT = 180e3;

/**
 * Invia un messaggio a Santo e restituisce la risposta completa.
 * `conv` è l'oggetto conversazione salvato nel profilo utente ({ sessionId, messages }).
 */
export async function chatWithSanto({ user, conv, text, db, saveSlip }) {
  const ids = santoIds();
  if (!config.aiEnabled || !ids) throw new Error("Santo non è ancora attivo su questo server: serve la chiave Anthropic e il comando npm run santo:setup.");
  if (busy.has(user.id)) throw new Error("Santo sta ancora rispondendo al messaggio precedente.");
  busy.add(user.id);
  try {
    const c = getClient();
    if (!conv.sessionId) {
      const session = await c.beta.sessions.create({
        agent: ids.agentId,
        environment_id: ids.environmentId,
        title: `RussoBet · ${user.name}`,
        budget: { type: "limit", max_list_cost: { amount: String(config.santoSessionBudgetCents), currency: "USD" } },
        metadata: { app: "russobet", user: user.id },
      });
      conv.sessionId = session.id;
    }
    const s = user.settings;
    const context = `[Contesto RussoBet: cliente ${user.name}; bankroll ${s.bankroll} €; profilo di rischio ${s.riskProfile}; limite settimanale ${s.weeklyLimit ? s.weeklyLimit + " €" : "non impostato"}; oggi è ${new Date().toLocaleString("it-IT", { timeZone: "Europe/Rome" })}]`;

    const stream = await c.beta.sessions.events.stream(conv.sessionId);
    await c.beta.sessions.events.send(conv.sessionId, {
      events: [{ type: "user.message", content: [{ type: "text", text: `${context}\n\n${text}` }] }],
    });

    const reply = [];
    const tools = [];
    let ending = null;
    const deadline = Date.now() + TURN_TIMEOUT;
    for await (const event of stream) {
      if (Date.now() > deadline) { ending = "timeout"; break; }
      if (event.type === "agent.message") {
        for (const b of event.content) if (b.type === "text") reply.push(b.text);
      } else if (event.type === "agent.custom_tool_use") {
        tools.push(event.name);
        let result;
        try {
          result = runSantoTool(event.name, event.input || {}, { db, user, saveSlip });
        } catch (err) {
          result = { errore: err.message };
        }
        await c.beta.sessions.events.send(conv.sessionId, {
          events: [{ type: "user.custom_tool_result", custom_tool_use_id: event.id, content: [{ type: "text", text: JSON.stringify(result) }] }],
        });
      } else if ((event.type === "agent.tool_use" || event.type === "agent.mcp_tool_use") && event.evaluated_permission === "ask") {
        // Solo ricerca web su siti sportivi: nessuna approvazione manuale disponibile, si rifiuta.
        await c.beta.sessions.events.send(conv.sessionId, {
          events: [{ type: "user.tool_confirmation", tool_use_id: event.id, result: "deny" }],
        });
      } else if (event.type === "agent.tool_use") {
        tools.push(event.name);
      } else if (event.type === "session.status_idle") {
        if (event.stop_reason?.type === "requires_action") continue;
        ending = event.stop_reason?.type || "end_turn";
        break;
      } else if (event.type === "session.status_terminated") {
        ending = "terminated";
        conv.sessionId = null;
        break;
      } else if (event.type === "session.error") {
        console.warn("[santo] errore di sessione:", JSON.stringify(event).slice(0, 300));
      }
    }

    let answer = reply.join("\n\n").trim();
    if (ending === "budget_reached") {
      answer += "\n\nQuesta conversazione ha raggiunto il suo limite di utilizzo. Apri una nuova chat per continuare.";
      conv.closed = true;
    } else if (ending === "timeout") {
      answer += "\n\n(Risposta interrotta perché troppo lunga: riprova con una domanda più precisa.)";
    }
    if (!answer) answer = "Non sono riuscito a rispondere questa volta. Riprova tra poco.";
    return { reply: answer, tools };
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new Error("Chiave Anthropic non valida.");
    if (err instanceof Anthropic.NotFoundError) {
      conv.sessionId = null;
      throw new Error("La conversazione con Santo non è più disponibile: aprine una nuova.");
    }
    if (err instanceof Anthropic.RateLimitError) throw new Error("Santo è molto richiesto in questo momento: riprova tra un minuto.");
    throw err;
  } finally {
    busy.delete(user.id);
  }
}
