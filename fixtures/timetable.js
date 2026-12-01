// A fictional, one-stop schedule. Dates are local civil dates in Portland.
const timetable = {
  stop: "Union Station", route: "N8", direction: "St. Johns", fridayDate: "2026-11-27",
  services: {
    fri: { weekdays: [5], start: "2026-11-01", end: "2026-11-30" },
    sat: { weekdays: [6], start: "2026-11-01", end: "2026-11-30" }
  },
  departures: [
    { tripId: "day-out", serviceId: "fri", departure: "16:00:00" },
    { tripId: "owl-last", serviceId: "fri", departure: "25:10:00" },
    { tripId: "sat-first", serviceId: "sat", departure: "06:00:00" }
  ]
};

if (typeof module !== "undefined") module.exports = { timetable };
