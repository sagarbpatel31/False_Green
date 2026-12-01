// Public experiment contract. The proposer never receives importer implementations or test results.
const csvContract = {
  clauses: [
    { id: "csv-record", url: "https://datatracker.ietf.org/doc/html/rfc4180#section-2",
      rule: "CRLF separates records outside a quoted field. The first record in this interface is a header." },
    { id: "csv-quoted-field", url: "https://datatracker.ietf.org/doc/html/rfc4180#section-2",
      rule: "Within a quoted field, a comma or CRLF belongs to the field value." },
    { id: "csv-double-quote", url: "https://datatracker.ietf.org/doc/html/rfc4180#section-2",
      rule: "Two consecutive double quotes inside a quoted field encode one literal double quote." }
  ],
  interface: "One customer has ID 1001 and an address formed from left and right strings (1–60 printable ASCII characters each). The input has a header and one customer. In the first case left and right are joined with a space. In the second change only the separator: newline (CRLF), comma (one comma), or quote (one double quote). The address is always written as an RFC 4180 quoted field. Predict the number of customer rows, excluding the header, for both cases and the exact decoded address for the second. Cite the applicable clause IDs."
};
if (typeof module !== "undefined") module.exports = { csvContract };
