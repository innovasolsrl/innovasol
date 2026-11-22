// Community di RussoBet (logica comune a server e demo): i giocatori condividono le schedine,
// commentano, mettono "mi piace" e parlano nella chat generale.
import { evaluateSlip } from "./accounts-core.js";
import { listValueBets } from "./api-core.js";

export const emptyCommunity = () => ({ posts: [], chat: [] });
const POST_MAX = 500, COMMENT_MAX = 300, CHAT_MAX = 280, REPORTS_TO_HIDE = 3;
const lastAction = new Map(); // anti-spam: ultimo invio per utente e tipo

function clean(text, max) {
  return String(text || "").replace(/\s+/g, " ").trim()
    .replace(/(https?:\/\/|www\.)\S+/gi, "[link rimosso]")
    .slice(0, max);
}
function throttle(user, kind, ms) {
  const key = `${user.id}:${kind}`;
  const last = lastAction.get(key) || 0;
  if (Date.now() - last < ms) throw new Error(`Attendi ${Math.ceil((ms - (Date.now() - last)) / 1000)} secondi prima di pubblicare di nuovo.`);
  lastAction.set(key, Date.now());
}
const author = (u) => ({ id: u.id, name: u.name });
const uid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

function viewPost(p, db, viewer) {
  const slip = p.slip ? evaluateSlip(db, p.slip) : null;
  return {
    id: p.id, author: p.author, createdAt: p.createdAt, text: p.text, slip,
    likes: p.likes.length, liked: Boolean(viewer && p.likes.includes(viewer.id)),
    comments: p.comments, mine: Boolean(viewer && p.author.id === viewer.id),
    reported: Boolean(viewer && p.reports.includes(viewer.id)),
  };
}

export function feed(c, db, viewer, { filter = "all" } = {}) {
  return c.posts
    .filter((p) => !p.hidden && (filter !== "mine" || (viewer && p.author.id === viewer.id)))
    .slice(-60).reverse()
    .map((p) => viewPost(p, db, viewer));
}

export function createPost(c, db, user, { slipId, text }) {
  const body = clean(text, POST_MAX);
  const slip = slipId ? user.slips.find((s) => s.id === slipId) : null;
  if (slipId && !slip) throw new Error("Schedina non trovata nel tuo profilo.");
  if (!slip && body.length < 10) throw new Error("Scrivi almeno 10 caratteri o allega una schedina.");
  if (slip && c.posts.some((p) => !p.hidden && p.slip?.id === slip.id)) throw new Error("Hai già condiviso questa schedina.");
  throttle(user, "post", 20e3);
  const post = { id: uid(), author: author(user), createdAt: new Date().toISOString(), text: body, slip: slip ? { ...slip } : null, likes: [], comments: [], reports: [] };
  c.posts.push(post);
  if (c.posts.length > 2000) c.posts.splice(0, c.posts.length - 2000);
  return viewPost(post, db, user);
}

const findPost = (c, id) => c.posts.find((p) => p.id === id && !p.hidden) || (() => { throw new Error("Post non trovato."); })();

export function toggleLike(c, db, user, id) {
  const p = findPost(c, id);
  p.likes = p.likes.includes(user.id) ? p.likes.filter((x) => x !== user.id) : [...p.likes, user.id];
  return viewPost(p, db, user);
}

export function addComment(c, db, user, id, text) {
  const p = findPost(c, id);
  const body = clean(text, COMMENT_MAX);
  if (body.length < 2) throw new Error("Il commento è vuoto.");
  throttle(user, "comment", 5e3);
  p.comments.push({ id: uid(), author: author(user), text: body, createdAt: new Date().toISOString() });
  p.comments = p.comments.slice(-100);
  return viewPost(p, db, user);
}

export function reportPost(c, user, id) {
  const p = findPost(c, id);
  if (p.author.id === user.id) throw new Error("Non puoi segnalare un tuo post.");
  if (!p.reports.includes(user.id)) p.reports.push(user.id);
  if (p.reports.length >= REPORTS_TO_HIDE) p.hidden = true;
  return { ok: true, hidden: Boolean(p.hidden) };
}

export function deletePost(c, user, id) {
  const p = findPost(c, id);
  if (p.author.id !== user.id) throw new Error("Puoi eliminare solo i tuoi post.");
  p.hidden = true;
  return { ok: true };
}

export function chatMessages(c, after) {
  const list = after ? c.chat.filter((m) => m.createdAt > after) : c.chat.slice(-80);
  return list.slice(-80);
}

export function sendChat(c, user, text) {
  const body = clean(text, CHAT_MAX);
  if (!body) throw new Error("Il messaggio è vuoto.");
  throttle(user, "chat", 3e3);
  const msg = { id: uid(), author: author(user), text: body, createdAt: new Date().toISOString() };
  c.chat.push(msg);
  if (c.chat.length > 500) c.chat.splice(0, c.chat.length - 500);
  return msg;
}

/** Classifica dei tipster: schedine condivise e già concluse (puntata fissa 1 unità). */
export function leaderboard(c, db) {
  const by = new Map();
  for (const p of c.posts) {
    if (p.hidden || !p.slip) continue;
    const s = evaluateSlip(db, p.slip);
    if (s.status === "in attesa") continue;
    const r = by.get(p.author.id) || { name: p.author.name, slips: 0, wins: 0, profit: 0 };
    r.slips++;
    if (s.status === "vinta") { r.wins++; r.profit += (s.combinedOdds || 1) - 1; } else r.profit -= 1;
    by.set(p.author.id, r);
  }
  return [...by.values()]
    .map((r) => ({ ...r, rate: Math.round((r.wins / r.slips) * 1000) / 10, roi: Math.round((r.profit / r.slips) * 1000) / 10, profit: Math.round(r.profit * 100) / 100 }))
    .sort((a, b) => b.profit - a.profit || b.rate - a.rate)
    .slice(0, 10);
}

/** Pronostico del giorno di Santo: il miglior value bet delle prossime 48 ore. */
export function santoPick(db) {
  const v = listValueBets(db, { days: 2 }).find((x) => x.bet.edge <= 25);
  if (!v) return null;
  return { match: { id: v.match.id, date: v.match.date, home: v.match.home, away: v.match.away, league: v.match.league }, bet: v.bet };
}
