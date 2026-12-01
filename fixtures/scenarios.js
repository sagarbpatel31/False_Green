// Labeled directly from the GTFS service-day and calendar-date rules. Expected
// values are literal observations, never derived from either board.
const judgeScenarios = {
  overnight: {
    id: "overnight", label: "Friday service runs", cancelFriday: false,
    query: "2026-11-28T01:05", windowMinutes: 30,
    expected: [{ tripId: "owl-last", at: "2026-11-28T01:10" }],
    reason: "Friday’s 25:10 is Saturday at 1:10 AM. At 1:05 AM the rider should see the last bus, five minutes away."
  },
  cancelled: {
    id: "cancelled", label: "Friday service cancelled", cancelFriday: true,
    query: "2026-11-28T01:05", windowMinutes: 30, expected: [],
    reason: "Removing the Friday service date also removes its 25:10 trip. Neither board should show a departure in this window."
  }
};

const startingCases = [
  { label: "Upcoming daytime trip", query: "2026-11-27T15:55", expected: [{ tripId: "day-out", at: "2026-11-27T16:00" }] },
  { label: "Departure at the query time", query: "2026-11-27T16:00", expected: [{ tripId: "day-out", at: "2026-11-27T16:00" }] },
  { label: "Departed trip excluded", query: "2026-11-27T16:01", expected: [] },
  { label: "End of the 30-minute window excluded", query: "2026-11-27T15:30", expected: [] },
  { label: "Friday-only afternoon trip absent Saturday", query: "2026-11-28T15:55", expected: [] },
  { label: "Cancelled Friday afternoon trip absent", query: "2026-11-27T15:55", cancelFriday: true, expected: [] }
];

if (typeof module !== "undefined") module.exports = { judgeScenarios, startingCases };
