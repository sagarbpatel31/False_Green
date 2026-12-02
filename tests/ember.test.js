const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { request, tokenCost, generate, runComparison } = require("../tools/ember.cjs");
const { offlineProposals } = require("../fixtures/offline-proposals");
const { title, ...transitFields } = offlineProposals[0];

test("CLI is dry by default; strategies share interface, schema, model and cap", () => {
  const dry = JSON.parse(execFileSync(process.execPath, ["tools/ember.cjs"]));
  assert.equal(dry.modelCalls, 0);
  const a = dry.request, b = request("basic");
  assert.equal(a.model, "muse-ember-1.0");
  assert.equal(a.max_completion_tokens, 4096);
  assert.equal(Object.hasOwn(a.response_format.json_schema.schema.properties, "title"), false);
  assert.deepEqual({ ...a, messages: [] }, { ...b, messages: [] });
  assert.deepEqual(a.messages[1], b.messages[1]);
  assert.doesNotMatch(JSON.stringify(a), /Build [ABCD]|25:10|owl-last|candidate|regression\.test/);
  assert.throws(() => request("other"));
});
test("mock transport exercises a strict structured response and usage", async () => {
  let calls = 0;
  const receipt = await generate(request("paired"), "paired", "test-placeholder", async (url, options) => {
    calls++;
    assert.equal(url, "https://api.meta.ai/v1/chat/completions");
    assert.equal(options.redirect, "error");
    return { ok: true, status: 200, json: async () => ({ id: "mock", choices: [
      { finish_reason: "stop", message: { content: JSON.stringify(transitFields) } }],
      usage: { prompt_tokens: 1000, completion_tokens: 400, prompt_tokens_details: { cached_tokens: 100 } } }) };
  });
  assert.equal(calls, 1);
  assert.equal(receipt.status, "received");
  assert.equal(receipt.titleSource, "runner");
  assert.deepEqual(receipt.proposal, { ...transitFields, title: "Friday 25:10 · query minute 1505 · 30 min" });
  assert.ok(Math.abs(receipt.estimatedUsd - 0.0002904) < 1e-12);
});
test("truncated output retains usage; transport failures stay unconfirmed", async () => {
  const make = (finish_reason, content) => async () => ({ ok: true, status: 200, json: async () => ({
    choices: [{ finish_reason, message: { content } }], usage: { prompt_tokens: 10, completion_tokens: 3 }
  }) });
  const args = [request("basic"), "basic", "unused"];
  const truncated = await generate(...args, make("length", ""));
  assert.equal(truncated.status, "incomplete");
  assert.equal(truncated.finishReason, "length");
  assert.equal(truncated.maxCompletionTokens, 4096);
  assert.equal(truncated.contentCharacters, 0);
  assert.ok(truncated.estimatedUsd > 0);
  assert.equal((await generate(...args, make("stop", " "))).detail, "No proposal text");
  assert.equal((await generate(...args, make("stop", "{"))).status, "invalid-response");
  for (const fields of [{ ...transitFields, queryMinute: -1 }, { ...transitFields, unexpected: true }])
    assert.equal((await generate(...args, make("stop", JSON.stringify(fields)))).status, "invalid-response");
  assert.equal((await generate(...args, async () => { throw Error("timeout"); })).status, "transport-unconfirmed");
  assert.equal(tokenCost({}), null);
});

test("comparison is dry by default and continues to the baseline after a truncation", async t => {
  const dry = JSON.parse(execFileSync(process.execPath, ["tools/ember.cjs", "--compare"]));
  assert.equal(dry.modelCalls, 0);
  assert.deepEqual(dry.requests, [request("paired"), request("basic")]);

  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ember-trial-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const original = path.join(root, "transit-paired-01.json");
  fs.writeFileSync(original, '{"status":"incomplete"}');
  const bodies = [];
  const transport = async (_url, options) => {
    bodies.push(JSON.parse(options.body));
    const choice = bodies.length === 1 ? { finish_reason: "length", message: { content: "" } }
      : { finish_reason: "stop", message: { content: JSON.stringify(transitFields) } };
    return { ok: true, status: 200, json: async () => ({ choices: [choice],
      usage: { prompt_tokens: 512, completion_tokens: 128 } }) };
  };
  const rows = await runComparison("transit", "test-placeholder", root, transport);
  assert.deepEqual(bodies, dry.requests);
  assert.deepEqual(rows.map(r => r.status), ["incomplete", "received"]);
  const directories = fs.readdirSync(root, { withFileTypes: true }).filter(entry => entry.isDirectory());
  assert.equal(directories.length, 1);
  for (const row of rows) {
    const file = path.join(root, directories[0].name, row.strategy + ".json");
    assert.deepEqual(JSON.parse(fs.readFileSync(file)), row);
  }
  assert.equal(fs.readFileSync(original, "utf8"), '{"status":"incomplete"}');
});

test("a single live strategy saves and scores a fresh receipt on every invocation", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ember-single-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const preload = path.join(root, "mock.cjs");
  fs.writeFileSync(preload, `global.fetch = async () => ({ ok: true, status: 200, json: async () => ({
    choices: [{ finish_reason: "stop", message: { content: ${JSON.stringify(JSON.stringify(transitFields))} } }]
  }) });`);
  const cmd = ["--require", preload, path.resolve("tools/ember.cjs"), "--live", "--strategy", "paired"];
  const opts = { cwd: root, env: { ...process.env, MODEL_API_KEY: "fake" }, encoding: "utf8" };
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = spawnSync(process.execPath, cmd, opts);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Seeded builds caught: B, C/);
  }
  const paths = fs.readdirSync(path.join(root, "receipts")).map(dir => path.join(root, "receipts", dir, "paired.json"));
  assert.equal(paths.length, 2);
  const saved = fs.readFileSync(paths[0], "utf8");
  const collision = spawnSync(process.execPath, [...cmd, "--out", paths[0]], opts);
  assert.equal(collision.status, 1);
  assert.match(collision.stderr, /No request sent/);
  assert.equal(fs.readFileSync(paths[0], "utf8"), saved);
});

test("a CSV comparison packages both outcomes and only public experiment fields", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ember-csv-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const left = "</script>";
  const experiment = { left, right: "Unit 3", separator: "newline", baseCount: 1, editedCount: 1,
    decodedAddress: left + "\r\nUnit 3", clauses: ["csv-record", "csv-quoted-field"] };
  let calls = 0;
  await runComparison("csv", "private-test-token", root, async () => {
    const choice = ++calls === 1 ? { finish_reason: "stop", message: { content: JSON.stringify(experiment) } }
      : { finish_reason: "length", message: { content: "" } };
    return { ok: true, status: 200, json: async () => ({ id: "private-response-id", choices: [choice] }) };
  });
  assert.equal(calls, 2);
  const directory = path.join(root, fs.readdirSync(root)[0]);
  const report = fs.readFileSync(path.join(directory, "False-Green.html"), "utf8");
  assert.equal(execFileSync(process.execPath, ["tools/package-demo.cjs", "--csv-trial", directory], { encoding: "utf8" }), report);
  assert.doesNotMatch(report, /private-response-id|private-test-token|<script defer src=/);
  assert.match(report, /<body data-trial="csv">/);
  const records = JSON.parse(report.match(/const recordedCsvTrial = (\[.*\]);/)[1]);
  assert.equal(records[0].proposal.left, left);
  assert.equal(records[0].estimatedUsd, null);
  assert.equal(records[1].status, "incomplete");
  assert.equal(Object.hasOwn(records[1], "proposal"), false);
});
