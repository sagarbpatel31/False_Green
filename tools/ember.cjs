// Run without flags to inspect the complete request offline.
const fs = require("node:fs");
const { transitContract } = require("../fixtures/contract");
const { proposalLab } = require("../src/lab");
const { csvContract } = require("../fixtures/csv-contract");
const { csvLab } = require("../src/csv-lab");
const endpoint = "https://api.meta.ai/v1/chat/completions";
const model = "muse-ember-1.0";
const transitProperties = {
  title: { type: "string" }, departure: { type: "string" }, queryMinute: { type: "integer" },
  windowMinutes: { type: "integer" }, running: { type: "boolean" }, cancelled: { type: "boolean" },
  clauses: { type: "array", items: { type: "string", enum: transitContract.clauses.map(c => c.id) } }
};

const csvProperties = {
  title: { type: "string" }, left: { type: "string" }, right: { type: "string" },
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
  return { model, reasoning_effort: "low", max_completion_tokens: 900, messages: [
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
  const receipt = { source: "meta-api", model, strategy, domain, status: "unconfirmed", usage: null, estimatedUsd: null };
  try {
    const response = await transport(endpoint, { method: "POST", redirect: "error", signal: AbortSignal.timeout(60000),
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    receipt.httpStatus = response.status;
    if (!response.ok) return { ...receipt, status: "http-error" };
    const data = await response.json();
    receipt.responseId = data.id ?? null;
    receipt.usage = data.usage ?? null;
    receipt.estimatedUsd = tokenCost(receipt.usage);
    const choice = data.choices?.[0];
    if (choice?.finish_reason !== "stop" || typeof choice.message?.content !== "string")
      return { ...receipt, status: "incomplete" };
    const proposal = lab.validate(JSON.parse(choice.message.content));
    return { ...receipt, status: "received", proposal };
  } catch {
    return { ...receipt, status: receipt.httpStatus === 200 ? "invalid-response" : "transport-unconfirmed" };
  }
}

async function main(args) {
  const { parseArgs } = require("node:util");
  const { values } = parseArgs({ args, options: {
    domain: { type: "string", default: "transit" },
    live: { type: "boolean", default: false }, strategy: { type: "string", default: "paired" }, out: { type: "string" }
  } });
  const body = request(values.strategy, values.domain);
  if (!values.live) {
    console.log(JSON.stringify({ mode: "dry-run", modelCalls: 0, request: body }, null, 2));
    return;
  }
  if (!values.out || !process.env.MODEL_API_KEY) throw Error("A live call requires --out <new receipt.json> and MODEL_API_KEY.");
  const fd = fs.openSync(values.out, "wx", 0o600);
  try {
    fs.writeFileSync(fd, JSON.stringify({ status: "started", model, domain: values.domain, strategy: values.strategy }));
    fs.fsyncSync(fd);
    const receipt = await generate(body, values.strategy, process.env.MODEL_API_KEY);
    fs.writeFileSync(values.out, JSON.stringify(receipt, null, 2) + "\n", { mode: 0o600 });
    console.log(receipt.status + " · receipt saved to " + values.out);
    if (receipt.status !== "received") process.exitCode = 1;
  } finally { fs.closeSync(fd); }
}
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1; });
module.exports = { request, tokenCost, generate };
