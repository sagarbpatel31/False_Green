const fs = require("node:fs");
const { challengeEngines } = require("../src/challenge");
const { csvEngines } = require("../src/csv-importers");
const { observe } = require("../src/experiment");

const build = process.argv[2];
const input = fs.readFileSync(0, "utf8");
if (process.argv[3] === "--csv-stdin") {
  if (!Object.hasOwn(csvEngines, build)) throw Error("Choose build A, B, C or D.");
  console.log(JSON.stringify(csvEngines[build](input)));
} else {
  const { domain = "transit", feed, cases } = JSON.parse(input);
  if (!["transit", "csv"].includes(domain)) throw Error("Unknown experiment domain.");
  const engines = domain === "csv" ? csvEngines : challengeEngines;
  if (!Object.hasOwn(engines, build)) throw Error("Choose build A, B, C or D.");
  const outputs = cases.map(c => domain === "csv" ? engines[build](c.input) : observe(engines[build], feed, c));
  console.log(JSON.stringify(outputs));
}
