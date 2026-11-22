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
