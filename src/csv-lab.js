const csvLab = (() => {
  const shared = typeof module !== "undefined" ? require("./findings").findings : findings;
  const separators = { newline: "\r\n", comma: ",", quote: '"' };
  const keys = ["title", "left", "right", "separator", "baseCount", "editedCount", "decodedAddress", "clauses"];
  const clauseIds = ["csv-record", "csv-quoted-field", "csv-double-quote"];
  function validate(p) {
    if (!p || typeof p !== "object" || !keys.every(k => Object.hasOwn(p, k)) || Object.keys(p).length !== keys.length)
      throw Error("CSV proposals require the eight documented fields.");
    if (typeof p.title !== "string" || !p.title.trim() || p.title.length > 100)
      throw Error("Use a title of 1–100 characters.");
    if (![p.left, p.right].every(v => typeof v === "string" && /^[ -~]{1,60}$/.test(v)))
      throw Error("Address fragments must each have 1–60 printable ASCII characters.");
    if (typeof p.separator !== "string" || !Object.hasOwn(separators, p.separator))
      throw Error("Choose newline, comma or quote.");
    if (![p.baseCount, p.editedCount].every(n => Number.isInteger(n) && n >= 0 && n <= 100) ||
        typeof p.decodedAddress !== "string" || p.decodedAddress.length > 256)
      throw Error("Invalid customer count or decoded address.");
    if (!Array.isArray(p.clauses) || !p.clauses.length || new Set(p.clauses).size !== p.clauses.length ||
        !p.clauses.every(c => clauseIds.includes(c))) throw Error("Use distinct CSV clause IDs.");
    return p;
  }
  function encodeCustomer(id, address) {
    return id + ',"' + address.replaceAll('"', '""') + '"\r\n';
  }

  function sourceLabel(left, right, separator) {
    const addresses = [left + " " + right, left + separators[separator] + right];
    const clauses = ["csv-record"];
    if (addresses.some(value => /[,\r\n]/.test(value))) clauses.push("csv-quoted-field");
    if (addresses.some(value => value.includes('"'))) clauses.push("csv-double-quote");
    return { addresses, clauses };
  }

  function checkPrediction(p, label) {
    return {
      citationGap: label.clauses.some(id => !p.clauses.includes(id)),
      predictionsMatch: p.baseCount === 1 && p.editedCount === 1 && p.decodedAddress === label.addresses[1]
    };
  }

  function casePair(p) {
    validate(p);
    const label = sourceLabel(p.left, p.right, p.separator);
    // The source customer exists before serialization. No CSV parser supplies the label.
    const cases = label.addresses.map(address => ({
      input: "id,address\r\n" + encodeCustomer("1001", address),
      expected: [["1001", address]]
    }));
    return { cases, ...checkPrediction(p, label) };
  }

  function assess(p, engine) {
    const { cases, citationGap, predictionsMatch } = casePair(p);
    const observations = cases.map(c => {
      const actual = engine(c.input);
      return { ...c, actual, match: JSON.stringify(actual) === JSON.stringify(c.expected) };
    });
    return { status: shared.verdict(predictionsMatch, citationGap, observations), cases, observations, citationGap };
  }

  function separatorVariants(records) {
    const seen = new Set(), verified = [], variants = [];
    const key = (p, separator) => JSON.stringify([p.left, p.right, separator]);
    for (const r of records) {
      if (r.status !== "received") continue;
      const p = validate(r.proposal);
      seen.add(key(p, p.separator));
      const check = checkPrediction(p, sourceLabel(p.left, p.right, p.separator));
      if (check.predictionsMatch && !check.citationGap) verified.push(r);
    }
    for (const { strategy, proposal: p } of verified) {
      for (const separator of Object.keys(separators)) {
        const id = key(p, separator);
        if (seen.has(id)) continue;
        seen.add(id);
        const label = sourceLabel(p.left, p.right, separator);
        variants.push({ strategy, proposal: {
          title: "Local " + separator + " variant", left: p.left, right: p.right, separator,
          baseCount: 1, editedCount: 1, decodedAddress: label.addresses[1], clauses: label.clauses
        } });
      }
    }
    return variants;
  }
  function suiteInputs(records) {
    const unique = new Map();
    function include(source, { strategy, proposal }) {
      const { cases, citationGap, predictionsMatch } = casePair(proposal);
      if (citationGap || !predictionsMatch) return;
      cases.forEach(({ input, expected }, i) => {
        if (!unique.has(input)) unique.set(input, { input, expected, checks: [] });
        unique.get(input).checks.push([source, strategy, proposal.separator, i === 0 ? "original" : "edited"].join("/"));
      });
    }
    for (const r of records) if (r.status === "received") include("ember", r);
    for (const v of separatorVariants(records)) include("local", v);
    return [...unique.values()];
  }
  function replayBatch(p, customerCount, engines) {
    validate(p);
    if (![100, 1000, 10000].includes(customerCount)) throw Error("Choose 100, 1,000 or 10,000 customers.");
    const editedAddress = p.left + separators[p.separator] + p.right;
    const expected = new Map();
    const lines = ["id,address\r\n"];
    for (let i = 1; i <= customerCount; i++) {
      const id = String(1000 + i);
      const address = i % 10 === 0 ? editedAddress : i + " Market St";
      expected.set(id, address);
      lines.push(encodeCustomer(id, address));
    }
    const input = lines.join("");
    const builds = Object.entries(engines).map(([build, engine]) => {
      const actual = engine(input);
      const exact = new Set();
      for (const record of actual) {
        if (record.length === 2 && expected.has(record[0]) && expected.get(record[0]) === record[1])
          exact.add(record[0]);
      }
      return { build, outputRows: actual.length, damagedCustomers: customerCount - exact.size };
    });
    return { customerCount, editedCustomers: customerCount / 10, builds };
  }
  return { validate, assess, separatorVariants, suiteInputs, replayBatch, regression: (result, build) => shared.regression(result, build, "csv") };
})();
if (typeof module !== "undefined") module.exports = { csvLab };
