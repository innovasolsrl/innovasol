// Account utente sul server: registrazione, accesso, sessioni (cookie HttpOnly), profilo e schedine.
// Le password sono salvate solo come hash scrypt con salt casuale.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { config } from "./config.js";
import {
  validateRegistration, sanitiseSettings, publicUser, buildSelection, evaluateSlip, DEFAULT_SETTINGS,
} from "./accounts-core.js";

const FILE = process.env.USERS_FILE || path.join(path.dirname(config.dataFile), "users.json");
const COOKIE = "rb_session";
const SESSION_DAYS = 30;

let data = { users: {}, sessions: {} };
try {
  if (fs.existsSync(FILE)) data = { users: {}, sessions: {}, ...JSON.parse(fs.readFileSync(FILE, "utf8")) };
} catch (err) {
  console.error("[account] impossibile leggere gli utenti:", err.message);
}
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE + ".tmp", JSON.stringify(data), { mode: 0o600 });
    fs.renameSync(FILE + ".tmp", FILE);
  }, 300);
}

const hash = (password, salt = crypto.randomBytes(16).toString("hex")) =>
  `${salt}:${crypto.scryptSync(password, salt, 64).toString("hex")}`;
function verify(password, stored) {
  const [salt, h] = stored.split(":");
  const a = Buffer.from(h, "hex");
  const b = crypto.scryptSync(password, salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const findByEmail = (email) => Object.values(data.users).find((u) => u.email === String(email).trim().toLowerCase());

function parseCookies(req) {
  return Object.fromEntries((req.headers.cookie || "").split(/;\s*/).filter(Boolean).map((c) => {
    const i = c.indexOf("=");
    return [c.slice(0, i), decodeURIComponent(c.slice(i + 1))];
  }));
}

function startSession(req, res, user) {
  const token = crypto.randomBytes(32).toString("hex");
  data.sessions[crypto.createHash("sha256").update(token).digest("hex")] = { userId: user.id, expires: Date.now() + SESSION_DAYS * 864e5 };
  const secure = req.secure || req.get("x-forwarded-proto") === "https";
  res.setHeader("Set-Cookie", `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure ? "; Secure" : ""}`);
  save();
}

export function currentUser(req) {
  const token = parseCookies(req)[COOKIE];
  if (!token) return null;
  const key = crypto.createHash("sha256").update(token).digest("hex");
  const s = data.sessions[key];
  if (!s || s.expires < Date.now()) { if (s) delete data.sessions[key]; return null; }
  return data.users[s.userId] || null;
}

export function requireUser(req, res, next) {
  const u = currentUser(req);
  if (!u) return res.status(401).json({ error: "Accedi o crea un account per continuare." });
  req.user = u;
  next();
}

// Le richieste che modificano dati devono essere JSON: blocca i form inviati da altri siti (CSRF).
const jsonOnly = (req, res, next) => (req.is("application/json") ? next() : res.status(415).json({ error: "Richiesta non valida" }));

// Limite tentativi di accesso per indirizzo IP.
const attempts = new Map();
function tooMany(ip) {
  const a = attempts.get(ip);
  return a && a.count >= 8 && a.until > Date.now();
}
function noteFailure(ip) {
  const a = attempts.get(ip) || { count: 0, until: 0 };
  a.count = a.until < Date.now() ? 1 : a.count + 1;
  a.until = Date.now() + 15 * 60e3;
  attempts.set(ip, a);
}

export function addSlip(db, user, { selections, stake = 0, note = "" }) {
  const slip = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), stake: Math.max(0, Math.min(1e6, Number(stake) || 0)), note: String(note).slice(0, 200), selections };
  user.slips.push(slip);
  user.slips = user.slips.slice(-200);
  save();
  return evaluateSlip(db, slip);
}

export function saveUsers() {
  save();
}

export function updateUser(user, patch) {
  Object.assign(user, patch);
  save();
}

export function mountAccountRoutes(app, getDb) {
  app.post("/api/auth/register", jsonOnly, (req, res) => {
    const err = validateRegistration(req.body || {});
    if (err) return res.status(400).json({ error: err });
    const email = req.body.email.trim().toLowerCase();
    if (findByEmail(email)) return res.status(409).json({ error: "Esiste già un account con questa email. Accedi." });
    const user = {
      id: crypto.randomUUID(), name: req.body.name.trim().slice(0, 60), email, password: hash(req.body.password),
      createdAt: new Date().toISOString(), adultConfirmedAt: new Date().toISOString(), settings: { ...DEFAULT_SETTINGS }, slips: [], santo: {},
    };
    data.users[user.id] = user;
    startSession(req, res, user);
    res.status(201).json(publicUser(user));
  });

  app.post("/api/auth/login", jsonOnly, (req, res) => {
    if (tooMany(req.ip)) return res.status(429).json({ error: "Troppi tentativi. Riprova tra 15 minuti." });
    const user = findByEmail(req.body?.email || "");
    if (!user || !verify(String(req.body?.password || ""), user.password)) {
      noteFailure(req.ip);
      return res.status(401).json({ error: "Email o password non corretti." });
    }
    attempts.delete(req.ip);
    startSession(req, res, user);
    res.json(publicUser(user));
  });

  app.post("/api/auth/logout", (req, res) => {
    const token = parseCookies(req)[COOKIE];
    if (token) delete data.sessions[crypto.createHash("sha256").update(token).digest("hex")];
    res.setHeader("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
    save();
    res.json({ ok: true });
  });

  app.get("/api/me", (req, res) => {
    const u = currentUser(req);
    res.json(u ? publicUser(u) : null);
  });

  app.put("/api/me/settings", jsonOnly, requireUser, (req, res) => {
    updateUser(req.user, { settings: sanitiseSettings(req.body, req.user.settings) });
    res.json(publicUser(req.user));
  });

  app.get("/api/me/slips", requireUser, (req, res) => {
    res.json(req.user.slips.map((s) => evaluateSlip(getDb(), s)).reverse());
  });

  app.post("/api/me/slips", jsonOnly, requireUser, (req, res) => {
    const picks = Array.isArray(req.body?.selections) ? req.body.selections.slice(0, 20) : [];
    if (!picks.length) return res.status(400).json({ error: "La schedina è vuota." });
    const selections = [];
    for (const p of picks) {
      const r = buildSelection(getDb(), String(p.matchId), String(p.key));
      if (r.error) return res.status(400).json({ error: `${r.error} (${p.matchId})` });
      if (selections.some((s) => s.matchId === r.selection.matchId)) return res.status(400).json({ error: "Una sola selezione per partita." });
      selections.push(r.selection);
    }
    res.status(201).json(addSlip(getDb(), req.user, { selections, stake: req.body.stake, note: req.body.note }));
  });

  app.delete("/api/me/slips/:id", requireUser, (req, res) => {
    req.user.slips = req.user.slips.filter((s) => s.id !== req.params.id);
    save();
    res.json({ ok: true });
  });
}
