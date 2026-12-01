(() => {
  const el = id => document.getElementById(id);
  const build = el("lab-build"), preset = el("lab-preset"), file = el("lab-file");
  let imported, latest;
  let importRevision = 0;
  function clearResult() {
    latest = undefined;
    el("lab-result").hidden = true;
    el("lab-export").hidden = true;
  }
  function run() {
    const proposal = preset.value === "imported" ? imported : offlineProposals[Number(preset.value)];
    const result = proposalLab.assess(proposal, challengeEngines[build.value]);
    latest = result;
    el("lab-status").textContent = result.status;
    el("lab-context").textContent = proposal.title + " · " + (preset.value === "imported" ? "Imported proposal" : "Authored offline example") +
      " · Build " + build.value + " · Friday " + proposal.departure + " · query " + result.cases[0].query.replace("T", " ") +
      " · " + proposal.windowMinutes + " min";
    el("lab-rows").replaceChildren(...result.observations.map(c => row([
      c.cancelFriday ? "Cancelled" : "Runs", (c.cancelFriday ? proposal.cancelled : proposal.running) ? "Present" : "Absent",
      describeDeparture(c.expected), describeDeparture(c.actual)
    ])));
    el("lab-reason").textContent = result.status === "Needs review" ?
      (result.citationGap ? "The proposal omits a required clause." : "The prediction conflicts with the independent schedule calculation.") :
      "The expected column is calculated from the single service date and query window.";
    el("lab-clauses").replaceChildren("Cited rules · ");
    proposal.clauses.forEach((id, i) => {
      const clause = transitContract.clauses.find(c => c.id === id);
      const node = document.createElement(clause.url ? "a" : "span");
      if (clause.url) node.href = clause.url;
      node.textContent = id;
      node.title = clause.rule;
      if (i) el("lab-clauses").append(" · ");
      el("lab-clauses").append(node);
    });
    el("lab-export").hidden = result.status !== "Confirmed mismatch";
    el("lab-result").hidden = false;
  }
  build.addEventListener("change", clearResult);
  preset.addEventListener("change", () => { importRevision++; clearResult(); });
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
      const valid = proposalLab.validate(data?.proposal ?? data);
      imported = valid;
      if (!preset.querySelector('[value="imported"]')) preset.add(new Option("Imported proposal", "imported"));
      preset.value = "imported";
      el("import-status").textContent = "Loaded " + valid.title + ".";
      run();
    } catch (error) {
      if (rev !== importRevision) return;
      imported = undefined;
      preset.querySelector('[value="imported"]')?.remove();
      preset.value = "0";
      el("import-status").textContent = "Could not load proposal. " + error.message;
    } finally { if (rev === importRevision) file.value = ""; }
  });
  el("lab-export").addEventListener("click", () => {
    if (!latest || latest.status !== "Confirmed mismatch") return;
    const url = URL.createObjectURL(new Blob([proposalLab.regression(latest, build.value)], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url; link.download = "test_false_green.py"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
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
