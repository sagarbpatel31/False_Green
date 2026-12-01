// Authored checks, separate from the public contract supplied to Muse.
const csvExamples = [
  { title: "An apartment on the next line", left: "18 Cedar St", right: "Suite 4", separator: "newline",
    baseCount: 1, editedCount: 1, decodedAddress: "18 Cedar St\r\nSuite 4", clauses: ["csv-record", "csv-quoted-field"] },
  { title: "A delivery note with quotes", left: "Door height 72", right: " clearance", separator: "quote",
    baseCount: 1, editedCount: 1, decodedAddress: 'Door height 72" clearance', clauses: ["csv-record", "csv-double-quote"] },
  { title: "A comma in the address", left: "Cedar St", right: " Unit 4", separator: "comma",
    baseCount: 1, editedCount: 1, decodedAddress: "Cedar St, Unit 4", clauses: ["csv-record", "csv-quoted-field"] }
];
const csvStartingCases = [
  { label: "One plain address", input: "id,address\r\n1001,Cedar St", expected: [["1001", "Cedar St"]] },
  { label: "Quoted plain address", input: 'id,address\r\n1001,"18 Cedar"', expected: [["1001", "18 Cedar"]] },
  { label: "Two customers", input: "id,address\r\n1001,A\r\n1002,B\r\n", expected: [["1001", "A"], ["1002", "B"]] },
  { label: "Empty field", input: "id,address\r\n1001,\r\n", expected: [["1001", ""]] }
];
if (typeof module !== "undefined") module.exports = { csvExamples, csvStartingCases };
