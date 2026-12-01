const fs = require("node:fs");
const { challengeEngines } = require("../src/challenge");
const { proposalLab } = require("../src/lab");
const { offlineProposals } = require("../fixtures/offline-proposals");

const { csvLab } = require("../src/csv-lab");
const { csvEngines } = require("../src/csv-importers");
const { csvExamples } = require("../fixtures/csv-examples");

function benchmark(receipts, domain = "transit") {
  if (!["transit", "csv"].includes(domain)) throw Error("Unknown domain.");
  const lab = domain === "csv" ? csvLab : proposalLab;
  const engines = domain === "csv" ? csvEngines : challengeEngines;
  const findings = [], caught = new Set();
  let controlFlags = 0, needsReview = 0, unusable = 0, estimatedUsd = 0, unknownCost = 0;
  for (const r of receipts) {
    if ((r.domain ?? "transit") !== domain) throw Error("Receipt domain differs from benchmark domain.");
    if (r.source !== "authored") {
      if (Number.isFinite(r.estimatedUsd)) estimatedUsd += r.estimatedUsd;
      else unknownCost++;
    }
    if (r.status !== "received") { unusable++; continue; }
    try { lab.validate(r.proposal); } catch { unusable++; continue; }
    for (const [id, engine] of Object.entries(engines)) {
      const result = lab.assess(r.proposal, engine);
      findings.push({ proposal: r.proposal.title, build: id, status: result.status });
      if (result.status === "Needs review") { if (id === "A") needsReview++; continue; }
      if (result.status === "Confirmed mismatch") {
        if (id === "A") controlFlags++; else caught.add(id);
      }
    }
  }
  return { domain, receipts: receipts.length, flaggedSeededBuilds: [...caught].sort(), seededBuildCount: 3,
    controlFlags, needsReview, unusable, knownEstimatedUsd: estimatedUsd, receiptsWithUnknownCost: unknownCost, findings };
}
if (require.main === module) {
  const { parseArgs } = require("node:util");
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    sample: { type: "boolean" }, domain: { type: "string" }
  } });
  if (values.domain && !["csv", "transit"].includes(values.domain)) throw Error("Choose csv or transit.");
  if (Boolean(values.sample) === Boolean(positionals.length))
    throw Error("Use --sample [--domain csv] or receipt paths.");
  const domain = values.domain ?? "transit";
  const examples = domain === "csv" ? csvExamples : offlineProposals;
  const inputs = values.sample ? examples.map(proposal => ({ domain, source: "authored", status: "received", proposal }))
    : positionals.map(path => JSON.parse(fs.readFileSync(path, "utf8")));
  const groups = new Map();
  for (const r of inputs) {
    const pack = r.domain ?? "transit"; // Earlier receipts predate domain tagging.
    if (values.domain && pack !== values.domain) throw Error("Receipt domain differs from --domain.");
    if (!values.sample && !["paired", "basic"].includes(r.strategy)) throw Error("Expected a paired or basic receipt.");
    const label = values.sample ? "authored offline examples" : r.strategy;
    const key = pack === "transit" ? label : pack + "/" + label;
    if (!groups.has(key)) groups.set(key, { pack, receipts: [] });
    groups.get(key).receipts.push(r);
  }
  const scores = [...groups].map(([key, group]) => [key, benchmark(group.receipts, group.pack)]);
  console.log(JSON.stringify(Object.fromEntries(scores), null, 2));
}
module.exports = { benchmark };
