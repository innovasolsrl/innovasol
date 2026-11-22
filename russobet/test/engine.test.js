import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreMatrix, outcomeFromMatrix, buildContext, predictMatch, DEFAULT_PARAMS } from "../src/engine/model.js";
import { calibrateLeague } from "../src/engine/calibrator.js";
import { createDemoProvider } from "../src/providers/demo.js";
import { evaluateMarket } from "../src/updater.js";

test("la matrice dei risultati somma a 1 e favorisce la squadra più forte", () => {
  const mx = scoreMatrix(2.2, 0.7, -0.06);
  const sum = mx.flat().reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9);
  const o = outcomeFromMatrix(mx);
  assert.ok(o.home > o.away && o.home > o.draw);
});

test("pronostici coerenti su un campionato demo", async () => {
  const p = createDemoProvider();
  const [info] = await p.listLeagues();
  const data = await p.loadLeague(info);
  const league = { info, ...data };
  const model = calibrateLeague(league, null);
  assert.equal(model.generation, 1);
  assert.ok(model.metrics.tested > 0);
  const ctx = buildContext(league, model.params || DEFAULT_PARAMS);
  const next = data.matches.find((m) => m.status === "NS");
  const pr = predictMatch(next, ctx);
  const s = pr.probabilities.home + pr.probabilities.draw + pr.probabilities.away;
  assert.ok(Math.abs(s - 100) < 0.5, `somma ${s}`);
  assert.ok(pr.confidence >= 0 && pr.confidence <= 100);
  for (const m of pr.markets) assert.ok(m.probability >= 0 && m.probability <= 100);
});

test("verifica dei mercati", () => {
  assert.equal(evaluateMarket("1X", 1, 1), true);
  assert.equal(evaluateMarket("O2.5", 2, 0), false);
  assert.equal(evaluateMarket("GG", 1, 2), true);
  assert.equal(evaluateMarket("MG23", 2, 1), true);
});

import { summariseOdds, analyseOdds, calibrateMarketWeight } from "../src/odds/analysis.js";
import { teamSimilarity, matchEvents } from "../src/odds/matcher.js";
import { validateRegistration, evaluateSlip, suggestedStake, sanitiseSettings } from "../src/accounts-core.js";

test("quote: margine, probabilità senza margine e value bet", () => {
  const entry = { bookmakers: [
    { title: "A", markets: { "1": 2.0, X: 3.4, "2": 4.0 } },
    { title: "B", markets: { "1": 2.1, X: 3.3, "2": 3.8 } },
  ] };
  const { markets, groups } = summariseOdds(entry);
  assert.equal(markets["1"].best, 2.1);
  assert.equal(markets["1"].bestBookmaker, "B");
  assert.ok(groups[0].margin > 0 && groups[0].margin < 10);
  const sum = markets["1"].marketProbability + markets.X.marketProbability + markets["2"].marketProbability;
  assert.ok(Math.abs(sum - 100) < 0.5);
  const prediction = { markets: [{ key: "1", probability: 60 }, { key: "X", probability: 22 }, { key: "2", probability: 18 }] };
  const a = analyseOdds(entry, prediction, { marketWeight: 0 });
  const r1 = a.rows.find((r) => r.key === "1");
  assert.ok(Math.abs(r1.edge - (0.6 * 2.1 - 1) * 100) < 0.2);
  assert.equal(a.topValue.key, "1");
  assert.ok(r1.stakePct > 0 && r1.stakePct <= 5);
  // con peso del mercato al 100% non resta vantaggio oltre il margine
  assert.equal(analyseOdds(entry, prediction, { marketWeight: 1 }).valueBets.length, 0);
});

test("calibrazione peso mercato: preferisce la fonte più accurata", () => {
  const entries = Array.from({ length: 60 }, (_, i) => ({
    settled: true, result: i % 2 ? "1" : "2",
    probabilities: { home: 33, draw: 34, away: 33 },
    market1x2: i % 2 ? { home: 70, draw: 20, away: 10 } : { home: 10, draw: 20, away: 70 },
  }));
  assert.equal(calibrateMarketWeight(entries).weight, 1);
  assert.equal(calibrateMarketWeight(entries.slice(0, 5)).calibrated, false);
});

test("abbinamento squadre tra fonti diverse", () => {
  assert.ok(teamSimilarity("Inter", "Inter Milan") >= 0.9);
  assert.ok(teamSimilarity("Bayern München", "Bayern Munich") >= 0.9);
  assert.equal(teamSimilarity("Inter", "AC Milan"), 0);
  const t = "2026-11-22T19:45:00Z";
  const matches = [{ id: "m1", date: t, home: { name: "Juventus" }, away: { name: "Napoli" } }, { id: "m2", date: t, home: { name: "Milan" }, away: { name: "Roma" } }];
  const events = [{ eventId: "e2", commence: t, home: "AC Milan", away: "AS Roma" }, { eventId: "e1", commence: t, home: "Juventus", away: "Napoli" }];
  const map = matchEvents(matches, events);
  assert.equal(map.get("m1").eventId, "e1");
  assert.equal(map.get("m2").eventId, "e2");
});

test("account: validazione, impostazioni, schedina e puntata", () => {
  assert.match(validateRegistration({ name: "Mario", email: "m@x.it", password: "12345678" }), /18 anni/);
  assert.equal(validateRegistration({ name: "Mario", email: "m@x.it", password: "12345678", adult: true }), null);
  assert.match(validateRegistration({ name: "Mario", email: "m@x.it", password: "corta", adult: true }), /8 caratteri/);
  const st = sanitiseSettings({ bankroll: "-5", riskProfile: "folle", weeklyLimit: "50" });
  assert.equal(st.bankroll, 100);
  assert.equal(st.riskProfile, "bilanciato");
  assert.equal(st.weeklyLimit, 50);
  const db = { leagues: { L: { info: { id: "L" }, matches: [
    { id: "a", status: "FT", goals: { home: 2, away: 0 }, home: {}, away: {} },
    { id: "b", status: "FT", goals: { home: 1, away: 1 }, home: {}, away: {} },
  ] } } };
  const slip = { id: "s", stake: 10, selections: [{ matchId: "a", key: "1", probability: 60, odds: 1.8 }, { matchId: "b", key: "GG", probability: 50, odds: 2 }] };
  const e = evaluateSlip(db, slip);
  assert.equal(e.status, "vinta");
  assert.equal(e.combinedOdds, 3.6);
  assert.equal(e.probability, 30);
  assert.equal(e.potentialReturn, 36);
  assert.equal(evaluateSlip(db, { ...slip, selections: [{ ...slip.selections[0], key: "2" }] }).status, "persa");
  assert.equal(suggestedStake({ bankroll: 100, riskProfile: "bilanciato" }, 40, 2), 0);
  assert.ok(suggestedStake({ bankroll: 100, riskProfile: "bilanciato" }, 60, 2) > 0);
  assert.ok(suggestedStake({ bankroll: 100, riskProfile: "aggressivo" }, 90, 3) <= 5);
});

import * as cm from "../src/community-core.js";

test("community: post, mi piace, commenti, segnalazioni, chat e anti-spam", () => {
  const db = { leagues: {}, predictions: {}, ai: {} };
  const c = cm.emptyCommunity();
  const anna = { id: "a", name: "Anna", slips: [{ id: "s1", stake: 1, selections: [] }] };
  const bruno = { id: "b", name: "Bruno", slips: [] };
  assert.throws(() => cm.createPost(c, db, anna, { text: "ciao" }), /10 caratteri/);
  const p = cm.createPost(c, db, anna, { text: "Il mio pronostico per stasera, vedi www.esempio.com", slipId: "s1" });
  assert.match(p.text, /\[link rimosso\]/);
  assert.throws(() => cm.createPost(c, db, anna, { text: "Secondo post troppo ravvicinato" }), /Attendi/);
  assert.throws(() => cm.createPost(c, db, bruno, { text: "Copio la schedina di Anna", slipId: "s1" }), /non trovata/);
  assert.equal(cm.toggleLike(c, db, bruno, p.id).likes, 1);
  assert.equal(cm.toggleLike(c, db, bruno, p.id).likes, 0);
  assert.equal(cm.addComment(c, db, bruno, p.id, "Bella scelta").comments.length, 1);
  assert.throws(() => cm.reportPost(c, anna, p.id), /tuo post/);
  for (const id of ["x", "y", "z"]) cm.reportPost(c, { id }, p.id);
  assert.equal(cm.feed(c, db, bruno).length, 0);
  cm.sendChat(c, bruno, "Ciao a tutti");
  assert.throws(() => cm.sendChat(c, bruno, "di nuovo"), /Attendi/);
  assert.equal(cm.chatMessages(c).length, 1);
});
