const { test } = require("node:test");
const assert = require("node:assert/strict");
const { boardEngines } = require("../src/boards");
const { observe, runExperiment } = require("../src/experiment");
const { timetable } = require("../fixtures/timetable");
const { judgeScenarios, startingCases } = require("../fixtures/scenarios");

function run(key) {
  return runExperiment(boardEngines, timetable, judgeScenarios[key], startingCases);
}

for (const scenario of Object.values(judgeScenarios)) {
  test("Control matches the independent label: " + scenario.label, () => {
    assert.deepEqual(observe(boardEngines.A, timetable, scenario), scenario.expected);
  });
}

test("Overnight case exposes Build B while both starting suites pass", () => {
  const { boards, agree } = run("overnight");
  assert.deepEqual(boards.map(b => b.matches), [true, false]);
  assert.deepEqual(boards[1].actual, []);
  assert.equal(agree, false);
  for (const board of boards) assert.ok(board.baseline.every(t => t.passed));
});

test("Removing Friday is the only changed input; restoring it is reversible", () => {
  const initial = run("overnight");
  const cancelled = run("cancelled");
  assert.equal(initial.scenario.query, cancelled.scenario.query);
  assert.equal(initial.scenario.windowMinutes, cancelled.scenario.windowMinutes);
  assert.deepEqual(cancelled.boards.map(b => b.actual), [[], []]);
  assert.ok(cancelled.boards.every(b => b.matches));
  assert.ok(cancelled.agree);
  assert.deepEqual(run("overnight"), initial);
});

test("Friday's removal leaves Saturday's own morning trip intact", () => {
  for (const engine of Object.values(boardEngines)) {
    assert.deepEqual(observe(engine, timetable, { query: "2026-11-28T05:55", cancelFriday: true }),
      [{ tripId: "sat-first", at: "2026-11-28T06:00" }]);
  }
});
