// Shared by the transit and CSV runners. Unverified predictions and citations
// are kept out of the confirmed findings and downloadable tests.
const findings = {
  verdict(predictionsMatch, citationGap, observations) {
    if (!predictionsMatch || citationGap) return "Needs review";
    return observations.some(o => !o.match) ? "Confirmed mismatch" : "No mismatch in this pair";
  },

  regression(result, build, domain = "transit") {
    if (result.status !== "Confirmed mismatch" || !["A", "B", "C", "D"].includes(build))
      throw Error("Only a confirmed finding can be exported.");
    const payload = { domain, cases: result.cases };
    if (domain === "transit") payload.feed = result.feed;
    // The nested JSON string is a quoted Python string literal. User-provided
    // field characters stay data, including backslashes, quotes and line breaks.
    const literal = JSON.stringify(JSON.stringify(payload));
    const functionName = domain === "csv" ? "test_csv_contract" : "test_departure_contract";
    return [
      '"""False Green regression. Run from the repository root with python -m pytest."""',
      'import json', 'import os', 'import subprocess', '',
      'CASE = json.loads(' + literal + ')', '',
      'def ' + functionName + '():',
      '    build = os.environ.get("FALSE_GREEN_BUILD", "' + build + '")',
      '    proc = subprocess.run(["node", "tools/evaluate.cjs", build],',
      '                          input=json.dumps(CASE), text=True, capture_output=True, check=True)',
      '    assert json.loads(proc.stdout) == [case["expected"] for case in CASE["cases"]]', ''
    ].join("\n");
  }
};
if (typeof module !== "undefined") module.exports = { findings };
