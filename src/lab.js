// Validate and score data-only proposals. The independent expected result is
// derived on a one-date number line. It never invokes a board or uses model votes.
const proposalLab = (() => {
  const keys = ["title", "departure", "queryMinute", "windowMinutes", "running", "cancelled", "clauses"];
  const clauseIds = ["service-day", "service-removal", "query-window"];
  const bounded = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  const epoch = Date.UTC(2026, 10, 27);
  const dateAt = minute => new Date(epoch + minute * 60000).toISOString().slice(0, 16);

  function validate(p) {
    if (!p || typeof p !== "object" || Object.keys(p).length !== keys.length || !keys.every(k => Object.hasOwn(p, k)))
      throw Error("The proposal must contain exactly the seven documented fields.");
    if (typeof p.title !== "string" || !p.title.trim() || p.title.length > 100)
      throw Error("Use a title of 1–100 characters.");
    if (typeof p.departure !== "string" || !/^(?:[0-3]\d|4[0-7]):[0-5]\d$/.test(p.departure))
      throw Error("departure must be a GTFS time from 00:00 through 47:59.");
    if (!bounded(p.queryMinute, 0, 2879) || !bounded(p.windowMinutes, 1, 120))
      throw Error("The query or lookahead is outside the supported range.");
    if (typeof p.running !== "boolean" || typeof p.cancelled !== "boolean")
      throw Error("Both predictions must be booleans.");
    if (!Array.isArray(p.clauses) || !p.clauses.length || new Set(p.clauses).size !== p.clauses.length ||
        !p.clauses.every(id => clauseIds.includes(id))) throw Error("Use distinct, recognized clause IDs.");
    return p;
  }

  function assess(p, engine) {
    validate(p);
    const [h, m] = p.departure.split(":").map(Number);
    const offset = 60 * h + m;
    const inWindow = p.queryMinute <= offset && offset < p.queryMinute + p.windowMinutes;
    const event = { tripId: "X", at: dateAt(offset) };
    const cases = [false, true].map(cancelFriday => ({
      query: dateAt(p.queryMinute), windowMinutes: p.windowMinutes, cancelFriday,
      expected: !cancelFriday && inWindow ? [event] : []
    }));
    const date = "2026-11-27";
    const feed = { fridayDate: date, services: { fri: { start: date, end: date, weekdays: [5] } },
      departures: [{ tripId: "X", serviceId: "fri", departure: p.departure + ":00" }] };
    const observations = cases.map(c => {
      const exceptions = c.cancelFriday ? [{ serviceId: "fri", date, exceptionType: 2 }] : [];
      const actual = engine(feed, c.query, c.windowMinutes, exceptions);
      const match = actual.length === c.expected.length &&
        actual.every((v, i) => v.tripId === c.expected[i].tripId && v.at === c.expected[i].at);
      return { ...c, actual, match };
    });
    const citationGap = !p.clauses.includes("query-window") || !p.clauses.includes("service-removal") ||
      (h >= 24 && !p.clauses.includes("service-day"));
    let status = "No mismatch in this pair";
    if (citationGap || p.running !== inWindow || p.cancelled) status = "Needs review";
    else if (observations.some(c => !c.match)) status = "Confirmed mismatch";
    return { status, observations, feed, cases, citationGap };
  }

  function regression(result, build) {
    if (result.status !== "Confirmed mismatch" || !["A", "B", "C", "D"].includes(build))
      throw Error("Only a confirmed finding can be exported.");
    // Only locally constructed data enters the executable file. The title and
    // other model-provided prose are deliberately omitted.
    const payload = JSON.stringify({ feed: result.feed, cases: result.cases }, null, 2);
    return [
      '"""False Green regression. Run from the repository root with python -m pytest."""',
      'import json', 'import os', 'import subprocess', '',
      "CASE = json.loads('''" + payload + "''')", '',
      'def test_departure_contract():',
      '    build = os.environ.get("FALSE_GREEN_BUILD", "' + build + '")',
      '    proc = subprocess.run(["node", "tools/evaluate.cjs", build],',
      '                          input=json.dumps(CASE), text=True, capture_output=True, check=True)',
      '    assert json.loads(proc.stdout) == [case["expected"] for case in CASE["cases"]]', ''
    ].join("\n");
  }
  return { validate, assess, regression };
})();
if (typeof module !== "undefined") module.exports = { proposalLab };
