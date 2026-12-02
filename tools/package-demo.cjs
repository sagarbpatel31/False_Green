// Produce a portable copy of the exact same browser app, including its measured
// report. Scripts run in original document order, after HTML has been parsed.
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const read = name => fs.readFileSync(path.join(root, name), "utf8");
function csvTrialData(receipts) {
  const { csvLab } = require("../src/csv-lab");
  return ["paired", "basic"].map((strategy, i) => {
    const r = receipts[i];
    if (r?.domain !== "csv" || r.strategy !== strategy || r.source !== "meta-api" || typeof r.status !== "string")
      throw Error("Expected one CSV comparison with paired.json and basic.json in that order.");
    const record = { domain: r.domain, source: r.source, model: r.model, strategy, status: r.status, estimatedUsd: r.estimatedUsd ?? null };
    if (r.status === "received") record.proposal = csvLab.validate(r.proposal);
    return record;
  });
}

function packageDemo(csvReceipts) {
  const trial = csvReceipts && csvTrialData(csvReceipts);
  let html = read("index.html");
  if (trial) html = html.replace("<body>", '<body data-trial="csv">');
  html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g,
    (_, href) => "<style>\n" + read(href) + "\n</style>");
  const scripts = [];
  html = html.replace(/<script defer src="([^"]+)"><\/script>/g, (_, src) => {
    const script = trial && src === "fixtures/recorded-csv.js"
      ? "const recordedCsvTrial = " + JSON.stringify(trial).replace(/</g, "\\u003c") + ";"
      : read(src);
    scripts.push("<script>\n" + script.replace(/<\/script/gi, "<\\/script") + "\n</script>");
    return "";
  });
  return html.replace("</body>", () => scripts.join("\n") + "\n</body>");
}

if (require.main === module) {
  const { values } = require("node:util").parseArgs({ options: { "csv-trial": { type: "string" }, "csv-check": { type: "boolean" } } });
  const dir = values["csv-trial"];
  const receipts = dir && ["paired", "basic"].map(s => JSON.parse(fs.readFileSync(path.join(dir, s + ".json"), "utf8")));
  if (values["csv-check"]) {
    const { csvLab } = require("../src/csv-lab");
    const { csvCheckScript } = require("../src/csv-check");
    const trial = receipts ? csvTrialData(receipts) : require("../fixtures/recorded-csv").recordedCsvTrial;
    process.stdout.write(csvCheckScript(csvLab.suiteInputs(trial)));
  } else {
    process.stdout.write(packageDemo(receipts));
  }
}
module.exports = { packageDemo, csvTrialData };
