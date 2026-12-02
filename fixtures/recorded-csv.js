// Public replay fields from the first matched live CSV trial.
const recordedCsvTrial = [
  {
    "domain": "csv",
    "source": "meta-api",
    "model": "muse-ember-1.0",
    "strategy": "paired",
    "status": "received",
    "estimatedUsd": 0.0004702,
    "proposal": {
      "baseCount": 1,
      "clauses": [
        "csv-record",
        "csv-quoted-field"
      ],
      "decodedAddress": "left\r\nright",
      "editedCount": 1,
      "left": "left",
      "right": "right",
      "separator": "newline",
      "title": "Quoted newline in a customer address"
    }
  },
  {
    "domain": "csv",
    "source": "meta-api",
    "model": "muse-ember-1.0",
    "strategy": "basic",
    "status": "received",
    "estimatedUsd": 0.0004302,
    "proposal": {
      "baseCount": 1,
      "clauses": [
        "csv-record",
        "csv-quoted-field",
        "csv-double-quote"
      ],
      "decodedAddress": "Elm\"Oak",
      "editedCount": 1,
      "left": "Elm",
      "right": "Oak",
      "separator": "quote",
      "title": "Quoted quote in a customer address"
    }
  }
];
if (typeof module !== "undefined") module.exports = { recordedCsvTrial };
