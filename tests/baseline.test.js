const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { boardEngines } = require("../src/boards");
const { observe } = require("../src/experiment");
const { timetable } = require("../fixtures/timetable");
const { startingCases } = require("../fixtures/scenarios");

for (const [id, engine] of Object.entries(boardEngines)) {
  describe("Build " + id + " starting suite", () => {
    for (const example of startingCases) {
      test(example.label, () => {
        assert.deepEqual(observe(engine, timetable, example), example.expected);
      });
    }
  });
}
