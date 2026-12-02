// Run without flags to inspect the complete request offline.
const fs = require("node:fs");
const path = require("node:path");
const { transitContract } = require("../fixtures/contract");
const { proposalLab } = require("../src/lab");
const { csvContract } = require("../fixtures/csv-contract");
const { csvLab } = require("../src/csv-lab");
const endpoint = "https://api.meta.ai/v1/chat/completions";
const model = "muse-ember-1.0";
const transitProperties = {
  departure: { type: "string" }, queryMinute: { type: "integer" },
  windowMinutes: { type: "integer" }, running: { type: "boolean" }, cancelled: { type: "boolean" },
  clauses: { type: "array", items: { type: "string", enum: transitContract.clauses.map(c => c.id) } }
};

const csvProperties = {
  left: { type: "string" }, right: { type: "string" },
  separator: { type: "string", enum: ["newline", "comma", "quote"] },
  baseCount: { type: "integer" }, editedCount: { type: "integer" }, decodedAddress: { type: "string" },
  clauses: { type: "array", items: { type: "string", enum: csvContract.clauses.map(c => c.id) } }
};

function request(strategy, domain = "transit") {
  if (!["transit", "csv"].includes(domain)) throw Error("Choose domain transit or csv.");
  const csv = domain === "csv";
  const properties = csv ? csvProperties : transitProperties;
  const contract = csv ? csvContract : transitContract;
  const directions = {
    paired: "Identify a plausible misreading of interacting clauses. Design a small pair of experiments that distinguishes it. Think about boundaries and changing exactly one fact.",
    basic: "Design a representative test for this specification."
  };
  if (!Object.hasOwn(directions, strategy)) throw Error("Choose strategy paired or basic.");
  return { model, reasoning_effort: "low", max_completion_tokens: 4096, messages: [
    { role: "system", content: directions[strategy] + " Return one proposal conforming to the supplied schema. Supply the predictions for both cases described in the interface. Cite the IDs of all clauses used." },
    { role: "user", content: JSON.stringify(contract) }
  ], response_format: { type: "json_schema", json_schema: { name: csv ? "csv_experiment" : "departure_experiment", strict: true,
    schema: { type: "object", properties, required: Object.keys(properties), additionalProperties: false } } } };
}

function tokenCost(usage) {
  if (!usage || !Number.isInteger(usage.prompt_tokens) || !Number.isInteger(usage.completion_tokens)) return null;
  const input = usage.prompt_tokens, output = usage.completion_tokens;
  const cached = usage.prompt_tokens_details?.cached_tokens ?? 0;
  if (input < 0 || output < 0 || !Number.isInteger(cached) || cached < 0 || cached > input) return null;
  const multiplier = input > 200000 ? 3 : 1;
  return ((input - cached) * 0.10 + cached * 0.004 + output * 0.50) * multiplier / 1e6;
}

async function generate(body, strategy, key, transport = fetch) {
  const domain = body.response_format.json_schema.name === "csv_experiment" ? "csv" : "transit";
  const lab = domain === "csv" ? csvLab : proposalLab;
  const receipt = { source: "meta-api", model, strategy, domain, status: "unconfirmed", usage: null, estimatedUsd: null,
    reasoningEffort: body.reasoning_effort, maxCompletionTokens: body.max_completion_tokens };
  try {
    const response = await transport(endpoint, { method: "POST", redirect: "error", signal: AbortSignal.timeout(90000),
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    receipt.httpStatus = response.status;
    if (!response.ok) return { ...receipt, status: "http-error" };
    const data = await response.json();
    receipt.responseId = data.id ?? null;
    receipt.usage = data.usage ?? null;
    receipt.estimatedUsd = tokenCost(receipt.usage);
    const choice = data.choices?.[0];
    receipt.finishReason = choice?.finish_reason ?? null;
    const content = choice?.message?.content;
    receipt.contentCharacters = typeof content === "string" ? content.length : 0;
    if (choice?.message?.refusal) return { ...receipt, status: "incomplete", detail: "Model declined the request" };
    if (receipt.finishReason !== "stop") return { ...receipt, status: "incomplete",
      detail: receipt.finishReason ? "Finish reason: " + receipt.finishReason : "Missing finish reason" };
    if (typeof content !== "string" || !content.trim())
      return { ...receipt, status: "incomplete", detail: "No proposal text" };
    let proposal;
    try { proposal = JSON.parse(content); }
    catch { return { ...receipt, status: "invalid-response", detail: "Proposal is not valid JSON" }; }
    // Titles are UI labels. Validate every model-supplied experiment field before
    // using any of them in the label shared by the receipt and the offline lab.
    try {
      if (Object.hasOwn(proposal ?? {}, "title")) throw Error("Unexpected field: title");
      proposal = lab.validate({ ...proposal, title: "Ember experiment" });
      proposal.title = domain === "csv"
        ? "Quoted " + proposal.separator + " in a customer address"
        : "Friday " + proposal.departure + " · query minute " + proposal.queryMinute + " · " + proposal.windowMinutes + " min";
    }
    catch (error) { return { ...receipt, status: "invalid-response", detail: error.message }; }
    return { ...receipt, status: "received", titleSource: "runner", proposal };
  } catch {
    return { ...receipt, status: receipt.httpStatus === 200 ? "invalid-response" : "transport-unconfirmed" };
  }
}

async function saveReceipt(out, body, strategy, key, transport) {
  let fd;
  try { fd = fs.openSync(out, "wx", 0o600); }
  catch (error) {
    if (error.code === "EEXIST") throw Error("Receipt already exists at " + out + ". No request sent. Omit --out to save a fresh receipt.");
    throw error;
  }
  try {
    fs.writeFileSync(fd, JSON.stringify({ status: "started", model, strategy,
      domain: body.response_format.json_schema.name === "csv_experiment" ? "csv" : "transit" }));
    fs.fsyncSync(fd);
  } finally { fs.closeSync(fd); }
  const receipt = await generate(body, strategy, key, transport);
  fs.writeFileSync(out, JSON.stringify(receipt, null, 2) + "\n", { mode: 0o600 });
  const details = [strategy, receipt.status];
  if (receipt.detail) details.push(receipt.detail);
  if (receipt.status === "http-error") details.push("HTTP " + receipt.httpStatus);
  if (Number.isInteger(receipt.usage?.completion_tokens))
    details.push(receipt.usage.completion_tokens + "/" + receipt.maxCompletionTokens + " output tokens");
  details.push(receipt.estimatedUsd === null ? "cost unknown" : "~$" + receipt.estimatedUsd.toFixed(6));
  console.log(details.join(" · ") + " · " + out);
  if (receipt.status === "received") {
    const { benchmark } = require("./benchmark.cjs");
    const score = benchmark([receipt], receipt.domain);
    const builds = score.flaggedSeededBuilds.join(", ") || "none";
    console.log("  Seeded builds caught: " + builds + " · control flags: " + score.controlFlags +
      " · control cases needing review: " + score.needsReview);
  }
  return receipt;
}

function trialDirectory(domain, root = "receipts") {
  fs.mkdirSync(root, { recursive: true });
  return fs.mkdtempSync(path.join(root, domain + "-trial-"));
}

async function runComparison(domain, key, root = "receipts", transport = fetch) {
  const directory = trialDirectory(domain, root);
  const receipts = [];
  for (const strategy of ["paired", "basic"]) {
    const out = path.join(directory, strategy + ".json");
    const receipt = await saveReceipt(out, request(strategy, domain), strategy, key, transport);
    receipts.push(receipt);
  }
  if (domain === "csv") {
    const { packageDemo } = require("./package-demo.cjs");
    const report = path.join(directory, "False-Green.html");
    fs.writeFileSync(report, packageDemo(receipts), { flag: "wx", mode: 0o600 });
    console.log("Offline CSV replay · " + report);
  }
  return receipts;
}

async function main(args) {
  const { parseArgs } = require("node:util");
  const { values } = parseArgs({ args, options: {
    domain: { type: "string", default: "transit" }, compare: { type: "boolean", default: false },
    live: { type: "boolean", default: false }, strategy: { type: "string" }, out: { type: "string" }
  } });
  if (values.compare && (values.strategy !== undefined || values.out !== undefined))
    throw Error("--compare chooses both strategies and a fresh receipt directory. Omit --strategy and --out.");
  const strategy = values.strategy ?? "paired";
  const body = request(strategy, values.domain);
  if (!values.live) {
    const plan = values.compare ? { requests: [body, request("basic", values.domain)] } : { request: body };
    console.log(JSON.stringify({ mode: "dry-run", modelCalls: 0, ...plan }, null, 2));
    return;
  }
  const key = process.env.MODEL_API_KEY;
  if (!key) throw Error("A live call requires MODEL_API_KEY.");
  if (values.compare) {
    const receipts = await runComparison(values.domain, key);
    if (receipts.some(r => r.status !== "received")) process.exitCode = 1;
    return;
  }
  if (!values.out && !values.strategy) throw Error("Select --strategy paired, --strategy basic or --compare for a live run.");
  const out = values.out ?? path.join(trialDirectory(values.domain), strategy + ".json");
  const receipt = await saveReceipt(out, body, strategy, key);
  if (receipt.status !== "received") process.exitCode = 1;
}
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1; });
module.exports = { request, tokenCost, generate, runComparison };
