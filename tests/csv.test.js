const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { csvLab } = require("../src/csv-lab");
const { csvCheckScript } = require("../src/csv-check");
const { csvEngines } = require("../src/csv-importers");
const { csvExamples, csvStartingCases } = require("../fixtures/csv-examples");
const { recordedCsvTrial } = require("../fixtures/recorded-csv");
const { benchmark } = require("../tools/benchmark.cjs");
const { request, generate } = require("../tools/ember.cjs");

test("all four CSV builds pass every starting check", () => {
  for (const engine of Object.values(csvEngines))
    for (const c of csvStartingCases) assert.deepEqual(engine(c.input), c.expected);
});

test("a quoted newline alone changes Build B's record count", () => {
  const p = csvExamples[0];
  const { observations: [before, after] } = csvLab.assess(p, csvEngines.B);
  assert.deepEqual(before.actual, [["1001", "18 Cedar St Suite 4"]]);
  assert.deepEqual(after.actual, [["1001", "18 Cedar St"], ["Suite 4"]]);
  assert.deepEqual(after.expected, [["1001", "18 Cedar St\r\nSuite 4"]]);
});

test("exact fields reveal corruption even when record counts agree", () => {
  const { observations: [a, b] } = csvLab.assess(csvExamples[1], csvEngines.C);
  assert.equal(a.match, true);
  assert.equal(b.actual.length, b.expected.length);
  assert.equal(b.match, false);
  assert.equal(b.actual[0][1], "Door height 72 clearance");
  assert.equal(b.expected[0][1], 'Door height 72" clearance');
  assert.equal(csvLab.assess(csvExamples[2], csvEngines.D).observations[1].actual[0].length, 3);
});

test("CSV benchmark isolates each defect and keeps the correct control clear", () => {
  const results = benchmark(csvExamples.map(proposal => ({ source: "authored", domain: "csv", status: "received", proposal })), "csv");
  assert.deepEqual(results.flaggedSeededBuilds, ["B", "C", "D"]);
  assert.equal(results.controlFlags, 0);
  assert.equal(results.needsReview, 0);
  assert.equal(results.findings.filter(r => r.status === "Confirmed mismatch").length, 3);
});

test("the recorded trial finds B and C, and a local comma variant adds D", () => {
  const original = structuredClone(recordedCsvTrial);
  const direct = benchmark(recordedCsvTrial, "csv");
  assert.deepEqual(direct.flaggedSeededBuilds, ["B", "C"]);
  assert.equal(direct.controlFlags, 0);
  assert.equal(direct.needsReview, 0);
  const variants = csvLab.separatorVariants(recordedCsvTrial);
  assert.equal(variants.length, 4);
  for (const { strategy, proposal } of variants) {
    const parent = recordedCsvTrial.find(r => r.strategy === strategy).proposal;
    assert.deepEqual([proposal.left, proposal.right], [parent.left, parent.right]);
    assert.notEqual(proposal.separator, parent.separator);
    const expectedHit = { newline: "B", quote: "C", comma: "D" }[proposal.separator];
    for (const [id, engine] of Object.entries(csvEngines))
      assert.equal(csvLab.assess(proposal, engine).status, id === expectedHit ? "Confirmed mismatch" : "No mismatch in this pair");
  }
  assert.deepEqual(recordedCsvTrial, original);
});

test("local variants deduplicate shared inputs and exclude rejected seeds", () => {
  const seed = recordedCsvTrial[0];
  const p = { ...seed.proposal, left: 'A,"B', decodedAddress: 'A,"B\r\nright',
    clauses: ["csv-record", "csv-quoted-field", "csv-double-quote"] };
  const badCount = { ...seed, proposal: { ...p, editedCount: 2 } };
  const missingClause = { ...seed, proposal: { ...p, clauses: ["csv-record", "csv-quoted-field"] } };
  assert.deepEqual(csvLab.separatorVariants([badCount, missingClause, { status: "incomplete" }]), []);
  const records = [{ ...seed, proposal: p }, { ...seed, strategy: "basic", proposal: p }];
  const variants = csvLab.separatorVariants(records);
  assert.deepEqual(variants.map(v => v.proposal.separator), ["comma", "quote"]);
  for (const v of variants) assert.deepEqual(v.proposal.clauses, p.clauses);
  const alreadyTried = { ...seed, proposal: { ...variants[0].proposal, editedCount: 2 } };
  assert.deepEqual(csvLab.separatorVariants([...records, alreadyTried]).map(v => v.proposal.separator), ["quote"]);
});

test("portable inputs retain Ember and local check names when the input bytes repeat", () => {
  const inputs = csvLab.suiteInputs(recordedCsvTrial);
  assert.equal(inputs.length, 8);
  assert.equal(new Set(inputs.map(c => c.input)).size, 8);
  const names = inputs.flatMap(c => c.checks);
  assert.equal(names.filter(n => n.startsWith("ember/")).length, 4);
  assert.equal(names.filter(n => n.startsWith("local/")).length, 8);
  assert.equal(new Set(names).size, 12);
  const multiline = inputs.find(c => c.checks.includes("ember/paired/newline/edited"));
  assert.equal(multiline.input, 'id,address\r\n1001,"left\r\nright"\r\n');
  assert.deepEqual(multiline.expected, [["1001", "left\r\nright"]]);
  const bad = { ...recordedCsvTrial[0], proposal: { ...recordedCsvTrial[0].proposal, editedCount: 2 } };
  assert.deepEqual(csvLab.suiteInputs([bad, { status: "incomplete" }]), []);
  assert.throws(() => csvCheckScript([]), /no verified CSV proposals/);
});

test("batch replay measures inserted rows separately from damaged customer records", () => {
  for (const [i, build] of ["B", "C", "D"].entries()) {
    const batch = csvLab.replayBatch(csvExamples[i], 10000, { A: csvEngines.A, [build]: csvEngines[build] });
    assert.equal(batch.editedCustomers, 1000);
    assert.deepEqual(batch.builds, [
      { build: "A", outputRows: 10000, damagedCustomers: 0 },
      { build, outputRows: build === "B" ? 11000 : 10000, damagedCustomers: 1000 }
    ]);
  }
});

test("CSV replay uses original customer records for its labels and measures by customer ID", () => {
  const p = { ...csvExamples[0], right: "1002", decodedAddress: "wrong prediction" };
  const batch = csvLab.replayBatch(p, 100, { reorder: input => csvEngines.A(input).reverse(), B: csvEngines.B });
  assert.deepEqual(batch.builds, [
    { build: "reorder", outputRows: 100, damagedCustomers: 0 },
    { build: "B", outputRows: 110, damagedCustomers: 10 }
  ]);
  assert.throws(() => csvLab.replayBatch(p, 0, csvEngines));
});

test("uncited interactions and wrong cell predictions require review", () => {
  for (const patch of [{ decodedAddress: "Wrong" }, { baseCount: 2 }, { left: 'A "quote"', clauses: ["csv-record", "csv-quoted-field"] }]) {
    const r = csvLab.assess({ ...csvExamples[0], ...patch }, csvEngines.B);
    assert.equal(r.status, "Needs review"); assert.throws(() => csvLab.regression(r, "B"));
  }
  for (const bad of [{separator: "abc"}, {left: ""}, {right: "a\nb"}, {baseCount: true}, {clauses:["csv-record","csv-record"]}, {extra: null}])
    assert.throws(() => csvLab.validate({...csvExamples[0], ...bad}));
});

test("CSV adapter dry-runs and mock receipts use the public contract and the shared token cap", async () => {
  const dry = JSON.parse(execFileSync(process.execPath, ["tools/ember.cjs", "--domain", "csv"]));
  assert.equal(dry.modelCalls, 0);
  const a = request("paired", "csv"), b = request("basic", "csv");
  assert.deepEqual(a.messages[1], b.messages[1]);
  assert.deepEqual(a.response_format, b.response_format);
  assert.equal(Object.hasOwn(a.response_format.json_schema.schema.properties, "title"), false);
  assert.equal(a.max_completion_tokens, b.max_completion_tokens);
  assert.doesNotMatch(a.messages[1].content, /18 Cedar|Build [ABCD]|Suite 4|split-physical-lines/);
  const { title, ...fields } = csvExamples[0];
  const receipt = await generate(a, "paired", "fake-key", async () => ({ok:true,status:200,json:async()=>({
    choices:[{finish_reason:"stop",message:{content:JSON.stringify(fields)}}],
    usage:{prompt_tokens:100, completion_tokens:12}
  })}));
  assert.equal(receipt.status, "received"); assert.equal(receipt.domain, "csv");
  assert.deepEqual(receipt.proposal, { ...fields, title: "Quoted newline in a customer address" });
  assert.equal(benchmark([receipt], "csv").flaggedSeededBuilds[0], "B");
});
