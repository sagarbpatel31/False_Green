const fs = require("node:fs");
const { challengeEngines } = require("../src/challenge");
const { observe } = require("../src/experiment");
const engine = Object.hasOwn(challengeEngines, process.argv[2]) && challengeEngines[process.argv[2]];
if (!engine) throw Error("Choose build A, B, C or D.");
const { feed, cases } = JSON.parse(fs.readFileSync(0, "utf8"));
console.log(JSON.stringify(cases.map(c => observe(engine, feed, c))));
