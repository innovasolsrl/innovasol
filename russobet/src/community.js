// API della Community sul server. Lettura aperta a tutti, scrittura solo per utenti registrati.
import fs from "node:fs";
import path from "node:path";
import { config } from "./config.js";
import { requireUser, currentUser } from "./accounts.js";
import * as cm from "./community-core.js";

const FILE = process.env.COMMUNITY_FILE || path.join(path.dirname(config.dataFile), "community.json");
let community = cm.emptyCommunity();
try {
  if (fs.existsSync(FILE)) community = { ...cm.emptyCommunity(), ...JSON.parse(fs.readFileSync(FILE, "utf8")) };
} catch (err) {
  console.error("[community] impossibile leggere i dati:", err.message);
}
let timer = null;
const save = () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    fs.writeFileSync(FILE + ".tmp", JSON.stringify(community));
    fs.renameSync(FILE + ".tmp", FILE);
  }, 400);
};

const handle = (fn) => (req, res) => {
  if (req.method !== "GET" && req.method !== "DELETE" && !req.is("application/json")) return res.status(415).json({ error: "Richiesta non valida" });
  try {
    const out = fn(req);
    if (req.method !== "GET") save();
    res.json(out);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

export function mountCommunityRoutes(app, getDb) {
  app.get("/api/community", handle((req) => ({
    posts: cm.feed(community, getDb(), currentUser(req), { filter: req.query.filter }),
    leaderboard: cm.leaderboard(community, getDb()),
    santoPick: cm.santoPick(getDb()),
  })));
  app.post("/api/community/posts", requireUser, handle((req) => cm.createPost(community, getDb(), req.user, req.body || {})));
  app.post("/api/community/posts/:id/like", requireUser, handle((req) => cm.toggleLike(community, getDb(), req.user, req.params.id)));
  app.post("/api/community/posts/:id/comments", requireUser, handle((req) => cm.addComment(community, getDb(), req.user, req.params.id, req.body?.text)));
  app.post("/api/community/posts/:id/report", requireUser, handle((req) => cm.reportPost(community, req.user, req.params.id)));
  app.delete("/api/community/posts/:id", requireUser, handle((req) => cm.deletePost(community, req.user, req.params.id)));
  app.get("/api/community/chat", handle((req) => cm.chatMessages(community, req.query.after)));
  app.post("/api/community/chat", requireUser, handle((req) => cm.sendChat(community, req.user, req.body?.text)));
}
