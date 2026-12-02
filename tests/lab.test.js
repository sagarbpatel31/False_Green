const { test } = require("node:test");
const assert = require("node:assert/strict");
const { challengeEngines: engines } = require("../src/challenge");
const { startingCases, judgeScenarios } = require("../fixtures/scenarios");
const { timetable } = require("../fixtures/timetable");
const { observe } = require("../src/experiment");
const { proposalLab: lab } = require("../src/lab");
const { offlineProposals: examples } = require("../fixtures/offline-proposals");
const { benchmark } = require("../tools/benchmark.cjs");

test("all four mystery builds pass the starting suite", () => {
  for (const fn of Object.values(engines)) for (const c of startingCases) {
    assert.deepEqual(observe(fn, timetable, c), c.expected);
  }
});
test("oracle matches the independently fixed overnight pair, ignoring fixture trip names", () => {
  const result = lab.assess(examples[0], engines.B);
  assert.equal(result.status, "Confirmed mismatch");
  for (const [index, scenario] of Object.values(judgeScenarios).entries()) {
    assert.deepEqual(result.cases[index].expected.map(t => t.at), scenario.expected.map(t => t.at));
    assert.equal(result.cases[index].query, scenario.query);
  }
});
test("a previous-day cancellation detects C even when its running-case output is correct", () => {
  const result = lab.assess(examples[0], engines.C);
  assert.deepEqual(result.observations.map(c => c.match), [true, false]);
});
test("judgments at query boundaries follow the independent examples", () => {
  const tests = [[1505, 5, false], [1510, 1, true], [1511, 30, false]];
  for (const [queryMinute, windowMinutes, expected] of tests) {
    const r = lab.assess({ ...examples[0], queryMinute, windowMinutes, running: expected }, engines.A);
    assert.equal(r.status, "No mismatch in this pair");
    assert.equal(r.cases[0].expected.length, Number(expected));
  }
});
test("malformed proposals, unknown clauses and unsupported times are rejected", () => {
  for (const patch of [{ queryMinute: null }, { departure: "48:00" }, { windowMinutes: -1 },
    { cancelled: "no" }, { clauses: ["unknown"] }, { clauses: ["query-window", "query-window"] }, { extra: true }]) {
    assert.throws(() => lab.validate({ ...examples[0], ...patch }));
  }
});

test("all 48 service hours preserve query boundaries and Friday removals on the control", () => {
  // Minutes from the query to the departure, window duration, and the independently specified outcome.
  const boundaries = [[-1, 1, false], [0, 1, true], [1, 1, false], [119, 120, true], [120, 120, false]];
  const pad = n => String(n).padStart(2, "0");
  let queries = 0;
  for (let departureMinute = 0; departureMinute < 2880; departureMinute++) {
    const hours = Math.floor(departureMinute / 60), minutes = pad(departureMinute % 60);
    const departure = pad(hours) + ":" + minutes;
    const date = hours < 24 ? "2026-11-27" : "2026-11-28";
    const event = { tripId: "X", at: date + "T" + pad(hours % 24) + ":" + minutes };
    for (const [lead, windowMinutes, present] of boundaries) {
      const queryMinute = departureMinute - lead;
      if (queryMinute < 0 || queryMinute > 2879) continue;
      const p = { ...examples[0], departure, queryMinute, windowMinutes, running: present, cancelled: false };
      const result = lab.assess(p, engines.A);
      const expected = [present ? [event] : [], []];
      assert.deepEqual(result.observations.map(c => c.actual), expected);
      assert.deepEqual(result.cases.map(c => c.expected), expected);
      queries++;
    }
  }
  assert.equal(queries, 14159);
});
test("a wrong model prediction or incomplete citation goes to review and cannot export", () => {
  for (const p of [{ ...examples[0], cancelled: true }, { ...examples[0], clauses: ["service-day"] }]) {
    const result = lab.assess(p, engines.B);
    assert.equal(result.status, "Needs review");
    assert.throws(() => lab.regression(result, "B"));
  }
});
test("benchmark labels authored coverage separately and retains health of failed proposals", () => {
  const runs = examples.map(proposal => ({ source: "authored", status: "received", proposal }));
  const r = benchmark([...runs, { source: "meta-api", status: "incomplete", estimatedUsd: 0.001 },
    { source: "meta-api", status: "started" }]);
  assert.deepEqual(r.flaggedSeededBuilds, ["B", "C", "D"]);
  assert.equal(r.controlFlags, 0);
  assert.equal(r.unusable, 2);
  assert.equal(r.receiptsWithUnknownCost, 1);
  assert.equal(r.knownEstimatedUsd, 0.001);
});
