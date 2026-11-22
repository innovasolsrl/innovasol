// API della chat con Santo (solo utenti registrati).
import crypto from "node:crypto";
import { requireUser, addSlip, saveUsers } from "../accounts.js";
import { chatWithSanto, santoReady } from "./agent.js";

const MAX_CONVERSATIONS = 30;

function conversations(user) {
  user.santo ||= {};
  user.santo.conversations ||= [];
  return user.santo.conversations;
}
const summary = (c) => ({ id: c.id, title: c.title, updatedAt: c.updatedAt, closed: Boolean(c.closed), messages: c.messages.length });

export function mountSantoRoutes(app, getDb) {
  app.get("/api/santo", requireUser, (req, res) => {
    const convs = conversations(req.user);
    const current = convs[convs.length - 1] || null;
    res.json({ ready: santoReady(), conversations: convs.map(summary).reverse(), current });
  });

  app.get("/api/santo/:id", requireUser, (req, res) => {
    const c = conversations(req.user).find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "Conversazione non trovata" });
    res.json(c);
  });

  app.post("/api/santo/chat", requireUser, async (req, res) => {
    if (!req.is("application/json")) return res.status(415).json({ error: "Richiesta non valida" });
    const text = String(req.body?.message || "").trim().slice(0, 2000);
    if (!text) return res.status(400).json({ error: "Scrivi un messaggio per Santo." });
    const convs = conversations(req.user);
    let conv = req.body.conversationId ? convs.find((x) => x.id === req.body.conversationId) : null;
    if (!conv || conv.closed) {
      conv = { id: crypto.randomUUID(), title: text.slice(0, 60), sessionId: null, messages: [], createdAt: new Date().toISOString() };
      convs.push(conv);
      if (convs.length > MAX_CONVERSATIONS) convs.splice(0, convs.length - MAX_CONVERSATIONS);
    }
    conv.messages.push({ role: "user", text, at: new Date().toISOString() });
    conv.updatedAt = new Date().toISOString();
    try {
      const out = await chatWithSanto({
        user: req.user, conv, text, db: getDb(),
        saveSlip: (slip) => addSlip(getDb(), req.user, slip),
      });
      conv.messages.push({ role: "santo", text: out.reply, tools: out.tools, at: new Date().toISOString() });
      conv.updatedAt = new Date().toISOString();
      saveUsers();
      res.json({ conversation: conv });
    } catch (err) {
      conv.messages.pop();
      saveUsers();
      console.warn("[santo]", err.message);
      res.status(503).json({ error: err.message });
    }
  });
}
