// Authored examples for the offline lab. They are not model outputs.
const offlineProposals = [
  { title: "The last bus", departure: "25:10", queryMinute: 1505, windowMinutes: 30,
    running: true, cancelled: false, clauses: ["service-day", "service-removal", "query-window"] },
  { title: "Exactly midnight", departure: "24:00", queryMinute: 1440, windowMinutes: 1,
    running: true, cancelled: false, clauses: ["service-day", "service-removal", "query-window"] }
];
if (typeof module !== "undefined") module.exports = { offlineProposals };
