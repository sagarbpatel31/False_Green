(() => {
  const el = id => document.getElementById(id);
  const build = el("lab-build"), preset = el("lab-preset"), file = el("lab-file"), domain = el("lab-domain");
  const packs = {
    transit: { lab: proposalLab, engines: challengeEngines, examples: offlineProposals, contract: transitContract, recorded: recordedTransit },
    csv: { lab: csvLab, engines: csvEngines, examples: csvExamples, contract: csvContract,
      recorded: Object.fromEntries(recordedCsvTrial.filter(r => r.status === "received").map(r => [r.strategy, r])) }
  };
  function costLabel(usd) { return Number.isFinite(usd) ? "$" + usd.toFixed(6) : "unknown"; }
  function scoreCsv(proposal) {
    const hits = [];
    let control;
    for (const [id, engine] of Object.entries(csvEngines)) {
      const status = csvLab.assess(proposal, engine).status;
      if (id === "A") control = status;
      else if (status === "Confirmed mismatch") hits.push(id);
    }
    return { hits, control };
  }
  const csvHits = new Map();
  const localVariants = new Map();
  const trialRows = recordedCsvTrial.map(r => {
    if (r.status !== "received") return row([r.strategy, r.status, "Unscored", costLabel(r.estimatedUsd)]);
    const { hits, control } = scoreCsv(r.proposal);
    csvHits.set(r.strategy, hits);
    return row([r.strategy, control === "Needs review" ? "Needs review" : hits.join(", ") || "None", control, costLabel(r.estimatedUsd)]);
  });
  el("csv-trial-rows").replaceChildren(...trialRows);
  const suiteInputs = csvLab.suiteInputs(recordedCsvTrial);
  el("csv-own-importer").hidden = !suiteInputs.length;
  const checkCount = suiteInputs.reduce((total, input) => total + input.checks.length, 0);
  el("csv-check-count").textContent = "Replay " + checkCount + " checks from this trial using " + suiteInputs.length +
    " distinct CSV inputs. The download runs offline with Python 3.";
  let imported, latest;
  let importRevision = 0;
  function variantOption(id, v) {
    return new Option("Local " + v.proposal.separator + " · from " + v.strategy, id);
  }
  el("separator-sweep").addEventListener("toggle", () => {
    if (!el("separator-sweep").open || el("sweep-summary").textContent) return;
    const variants = csvLab.separatorVariants(recordedCsvTrial);
    const directHits = new Set([...csvHits.values()].flat());
    const extraHits = new Set();
    let controlFlags = 0;
    const rows = variants.map((v, i) => {
      const id = "variant-" + i;
      localVariants.set(id, v);
      if (domain.value === "csv") preset.add(variantOption(id, v));
      const { hits, control } = scoreCsv(v.proposal);
      const additional = hits.filter(build => !directHits.has(build));
      additional.forEach(build => extraHits.add(build));
      if (control === "Confirmed mismatch") controlFlags++;
      const tr = row([v.strategy, v.proposal.separator, hits.join(", ") || "None", ""]);
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Inspect";
      button.setAttribute("aria-label", "Inspect " + v.strategy + " " + v.proposal.separator + " variant");
      button.addEventListener("click", () => {
        importRevision++;
        preset.value = id;
        build.value = additional[0] ?? hits[0] ?? "A";
        el("csv-custom").hidden = true;
        run();
        el("lab-result").scrollIntoView({ block: "nearest" });
      });
      tr.lastElementChild.append(button);
      return tr;
    });
    el("sweep-rows").replaceChildren(...rows);
    el("sweep-table").hidden = !rows.length;
    el("sweep-summary").textContent = rows.length
      ? rows.length + " new cases · additional seeded builds caught: " + ([...extraHits].sort().join(", ") || "none") +
        " · control flags: " + controlFlags + " · additional model calls: 0"
      : "No new separator cases are available from the verified proposals.";
  });
  function clearResult() {
    latest = undefined;
    el("lab-result").hidden = true;
    el("batch-result").hidden = true;
    el("csv-batch").hidden = true;
    el("lab-export").hidden = true;
    el("run-error").textContent = "";
  }
  function selectDomain(key) {
    importRevision++;
    clearResult();
    imported = undefined;
    domain.value = key;
    const csv = key === "csv";
    const options = packs[key].examples.map((p, i) => new Option(p.title + " · offline example", String(i)));
    if (csv) {
      options.unshift(...Object.values(packs.csv.recorded).map(r => new Option("Ember " + r.strategy + " · " + r.proposal.separator, r.strategy)));
      options.push(new Option("Try your own address", "custom"));
      for (const [id, v] of localVariants) options.push(variantOption(id, v));
    }
    else options.unshift(new Option("Ember basic · overnight departure", "basic"),
      new Option("Ember paired · cancelled service", "paired"));
    preset.replaceChildren(...options);
    build.value = "B";
    file.value = "";
    el("csv-custom").hidden = true;
    el("csv-trial-summary").hidden = !csv || !trialRows.length;
    el("import-status").textContent = "";
    el("pack-help").textContent = csv
      ? "One customer, one address. Change a space to a line break and see how many customers the importer creates."
      : "Choose a case or load a proposal JSON. Each run checks the same trip with Friday service running and cancelled.";
    el("case-column").textContent = csv ? "Input" : "Friday service";
  }
  function getProposal(pack) {
    if (domain.value === "csv" && localVariants.has(preset.value)) return localVariants.get(preset.value).proposal;
    if (Object.hasOwn(pack.recorded, preset.value)) return pack.recorded[preset.value].proposal;
    if (preset.value === "imported") return imported;
    if (preset.value !== "custom") return pack.examples[Number(preset.value)];
    const left = el("csv-left").value, right = el("csv-right").value, separator = el("csv-separator").value;
    const joiner = { newline: "\r\n", comma: ",", quote: '"' }[separator];
    return { title: "Your address", left, right, separator, baseCount: 1, editedCount: 1,
      decodedAddress: left + joiner + right, clauses: csvContract.clauses.map(c => c.id) };
  }
  function describeRecords(records) {
    const lines = records.map(fields => fields.map(value => value.replaceAll("\r\n", " ↵ ")).join(" | "));
    return records.length + (records.length === 1 ? " row\n" : " rows\n") + lines.join("\n");
  }
  function renderCsv(proposal, result) {
    for (const [index, key] of ["csv-before", "csv-after"].entries()) {
      el(key).textContent = result.cases[index].input.trimEnd();
    }
    const engine = csvEngines[build.value];
    const passes = csvStartingCases.filter(c => JSON.stringify(engine(c.input)) === JSON.stringify(c.expected)).length;
    el("csv-baseline").textContent = "Starting suite: " + passes + "/" + csvStartingCases.length + " checks passed.";
    el("lab-rows").replaceChildren(...result.observations.map((c, i) => row([
      i ? "Edited" : "Original", (i ? proposal.editedCount : proposal.baseCount) + " row(s)",
      describeRecords(c.expected), describeRecords(c.actual)
    ])));
    if (result.status === "Needs review" && !result.citationGap) {
      el("lab-reason").textContent = "Proposed edited address: " + JSON.stringify(proposal.decodedAddress) +
        ". Compare the proposed count and address with the original customer.";
    }
  }
  function run() {
    clearResult();
    const pack = packs[domain.value];
    let proposal, result;
    try {
      proposal = getProposal(pack);
      result = pack.lab.assess(proposal, pack.engines[build.value]);
    } catch (error) { el("run-error").textContent = error.message; return; }
    latest = result;
    const csv = domain.value === "csv";
    const recorded = pack.recorded[preset.value];
    const variant = csv && localVariants.get(preset.value);
    const sources = { imported: "Imported proposal", custom: "Your example" };
    const source = variant ? "Local separator change from Ember’s " + variant.strategy + " proposal"
      : recorded ? recorded.model + " · " + recorded.strategy + " prompt · estimated " + costLabel(recorded.estimatedUsd)
      : sources[preset.value] ?? "Authored offline example";
    el("lab-status").textContent = result.status;
    el("lab-context").textContent = proposal.title + " · " + source + " · Build " + build.value +
      (csv ? "" : " · Friday " + proposal.departure + " · query " + result.cases[0].query.replace("T", " ") + " · " + proposal.windowMinutes + " min");
    el("lab-reason").textContent = result.status === "Needs review" ?
      (result.citationGap ? "The proposal omits a required clause." : "The prediction conflicts with the independent expected result.") :
      (csv ? "Expected records come from the customer data before it was encoded as CSV." :
        "The expected column is calculated from the single service date and query window.");
    el("csv-inputs").hidden = !csv;
    if (csv) renderCsv(proposal, result);
    else el("lab-rows").replaceChildren(...result.observations.map(c => row([
      c.cancelFriday ? "Cancelled" : "Runs", (c.cancelFriday ? proposal.cancelled : proposal.running) ? "Present" : "Absent",
      describeDeparture(c.expected), describeDeparture(c.actual)
    ])));
    el("lab-clauses").replaceChildren("Cited rules · ");
    proposal.clauses.forEach((id, i) => {
      const clause = pack.contract.clauses.find(c => c.id === id);
      const node = document.createElement(clause.url ? "a" : "span");
      if (clause.url) node.href = clause.url;
      node.textContent = id; node.title = clause.rule;
      if (i) el("lab-clauses").append(" · ");
      el("lab-clauses").append(node);
    });
    el("lab-export").hidden = result.status !== "Confirmed mismatch";
    el("csv-batch").hidden = !csv || result.status === "Needs review";
    el("lab-result").hidden = false;
  }
  el("batch-count").addEventListener("change", () => { el("batch-result").hidden = true; });
  el("batch-run").addEventListener("click", () => {
    if (domain.value !== "csv" || !latest || latest.status === "Needs review") return;
    const engines = { A: csvEngines.A, [build.value]: csvEngines[build.value] };
    const batch = csvLab.replayBatch(getProposal(packs.csv), Number(el("batch-count").value), engines);
    const number = n => n.toLocaleString("en-US");
    el("batch-summary").textContent = number(batch.editedCustomers) + " of " + number(batch.customerCount) +
      " customers received the edited address. Additional model calls: 0.";
    el("batch-rows").replaceChildren(...batch.builds.map(r => row([
      r.build === "A" ? "A (control)" : "Build " + r.build, number(r.outputRows), number(r.damagedCustomers)
    ])));
    el("batch-result").hidden = false;
  });
  build.addEventListener("change", clearResult);
  domain.addEventListener("change", () => selectDomain(domain.value));
  preset.addEventListener("change", () => {
    importRevision++; clearResult(); el("csv-custom").hidden = preset.value !== "custom";
  });
  el("csv-custom").addEventListener("input", clearResult);
  el("lab-run").addEventListener("click", run);
  file.addEventListener("change", async () => {
    const selected = file.files[0];
    if (!selected) return;
    const rev = ++importRevision;
    clearResult();
    try {
      if (selected.size > 65536) throw Error("File exceeds 64 KB.");
      const data = JSON.parse(await selected.text());
      if (rev !== importRevision) return;
      if (data?.status && data.status !== "received") throw Error("Receipt contains no completed proposal.");
      if (data?.domain && data.domain !== domain.value) throw Error("Choose the matching specification before importing this receipt.");
      imported = packs[domain.value].lab.validate(data?.proposal ?? data);
      if (!preset.querySelector('[value="imported"]')) preset.add(new Option("Imported proposal", "imported"));
      preset.value = "imported"; el("csv-custom").hidden = true;
      el("import-status").textContent = "Loaded " + imported.title + ".";
      run();
    } catch (error) {
      if (rev !== importRevision) return;
      imported = undefined; preset.querySelector('[value="imported"]')?.remove(); preset.value = "0";
      el("csv-custom").hidden = true;
      el("import-status").textContent = "Could not load proposal. " + error.message;
    } finally { if (rev === importRevision) file.value = ""; }
  });
  function downloadPython(text, filename) {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url; link.download = filename; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  el("csv-check-export").addEventListener("click", () => {
    downloadPython(csvCheckScript(suiteInputs), "check_csv_import.py");
  });
  el("lab-export").addEventListener("click", () => {
    if (!latest || latest.status !== "Confirmed mismatch") return;
    downloadPython(packs[domain.value].lab.regression(latest, build.value),
      domain.value === "csv" ? "test_csv_import.py" : "test_false_green.py");
  });
  const openCsvTrial = document.body.dataset.trial === "csv" && !location.hash;
  selectDomain(openCsvTrial || location.hash === "#csv" ? "csv" : "transit");
  if (openCsvTrial) {
    if (Object.hasOwn(packs.csv.recorded, preset.value)) {
      build.value = csvHits.get(preset.value)?.[0] ?? "B";
      run();
    }
    el("lab").scrollIntoView();
  }
  const r = portlandReport;
  el("replay-description").textContent = "Build B on TriMet’s published schedule, " + r.days[0].date + " through " +
    r.days.at(-1).date + ". Each day covers " + r.window + " AM. Counts include each scheduled stop with regular pickup.";
  el("replay-omissions").textContent = r.days.reduce((n, day) => n + day.omitted, 0).toLocaleString("en-US");
  el("replay-routes").textContent = r.routes.length;
  el("replay-runtime").textContent = r.elapsedSeconds.toFixed(1) + " s";
  el("replay-days").replaceChildren(...r.days.map(d => row([d.date, d.control, d.candidate, d.omitted])));
  el("replay-provenance").textContent = r.scannedStopTimes.toLocaleString("en-US") + " stop-time rows scanned · " +
    r.modelCalls + " model calls · input ZIP SHA-256 " + r.sha256;
  el("replay-link").href = r.runUrl;
})();
