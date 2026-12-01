const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { request, tokenCost, generate } = require("../tools/ember.cjs");
const { offlineProposals } = require("../fixtures/offline-proposals");

test("CLI is dry by default; strategies share interface, schema, model and cap", () => {
  const dry = JSON.parse(execFileSync(process.execPath, ["tools/ember.cjs"]));
  assert.equal(dry.modelCalls, 0);
  const a = dry.request, b = request("basic");
  assert.equal(a.model, "muse-ember-1.0");
  assert.equal(a.max_completion_tokens, 900);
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
      { finish_reason: "stop", message: { content: JSON.stringify(offlineProposals[0]) } }],
      usage: { prompt_tokens: 1000, completion_tokens: 400, prompt_tokens_details: { cached_tokens: 100 } } }) };
  });
  assert.equal(calls, 1);
  assert.equal(receipt.status, "received");
  assert.deepEqual(receipt.proposal, offlineProposals[0]);
  assert.ok(Math.abs(receipt.estimatedUsd - 0.0002904) < 1e-12);
});
test("truncated output retains usage; transport failures stay unconfirmed", async () => {
  const make = (finish_reason, content) => async () => ({ ok: true, status: 200, json: async () => ({
    choices: [{ finish_reason, message: { content } }], usage: { prompt_tokens: 10, completion_tokens: 3 }
  }) });
  const args = [request("basic"), "basic", "unused"];
  const truncated = await generate(...args, make("length", ""));
  assert.equal(truncated.status, "incomplete");
  assert.ok(truncated.estimatedUsd > 0);
  assert.equal((await generate(...args, make("stop", "{"))).status, "invalid-response");
  assert.equal((await generate(...args, async () => { throw Error("timeout"); })).status, "transport-unconfirmed");
  assert.equal(tokenCost({}), null);
});
