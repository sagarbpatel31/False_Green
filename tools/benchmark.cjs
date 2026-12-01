const fs = require("node:fs");
const { challengeEngines } = require("../src/challenge");
const { proposalLab } = require("../src/lab");
const { offlineProposals } = require("../fixtures/offline-proposals");

function benchmark(receipts) {
  const findings = [], caught = new Set();
  let controlFlags = 0, needsReview = 0, unusable = 0, estimatedUsd = 0, unknownCost = 0;
  for (const r of receipts) {
    if (r.source !== "authored") {
      if (Number.isFinite(r.estimatedUsd)) estimatedUsd += r.estimatedUsd;
      else unknownCost++;
    }
    if (r.status !== "received") { unusable++; continue; }
    try { proposalLab.validate(r.proposal); } catch { unusable++; continue; }
    for (const [id, engine] of Object.entries(challengeEngines)) {
      const result = proposalLab.assess(r.proposal, engine);
      findings.push({ proposal: r.proposal.title, build: id, status: result.status });
      if (result.status === "Needs review") { if (id === "A") needsReview++; continue; }
      if (result.status === "Confirmed mismatch") {
        if (id === "A") controlFlags++; else caught.add(id);
      }
    }
  }
  return { receipts: receipts.length, flaggedSeededBuilds: [...caught].sort(), seededBuildCount: 3,
    controlFlags, needsReview, unusable, knownEstimatedUsd: estimatedUsd, receiptsWithUnknownCost: unknownCost, findings };
}
if (require.main === module) {
  const args = process.argv.slice(2);
  const sample = args.length === 1 && args[0] === "--sample";
  if (!args.length) throw Error("Pass --sample or paths to the saved receipts.");
  const inputs = sample ? offlineProposals.map(proposal => ({ source: "authored", status: "received", proposal }))
    : args.map(path => JSON.parse(fs.readFileSync(path, "utf8")));
  const grouped = new Map();
  for (const r of inputs) {
    const key = sample ? "authored offline examples" : r.strategy;
    if (!sample && !["paired", "basic"].includes(key)) throw Error("Expected a paired or basic receipt.");
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(r);
  }
  console.log(JSON.stringify(Object.fromEntries([...grouped].map(([k, rs]) => [k, benchmark(rs)])), null, 2));
}
module.exports = { benchmark };
