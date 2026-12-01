// The original A/B demo stays intact. C and D are separate seeded alternatives
// that pass the starting suite and make different service-day mistakes.
const challengeEngines = (() => {
  const { A, B } = typeof module !== "undefined" ? require("./boards").boardEngines : boardEngines;
  return {
    A, B,
    C(feed, query, minutes, exceptions) {
      // A naive overnight fix only honors removals on the rider's calendar date.
      return A(feed, query, minutes, exceptions.filter(e => e.exceptionType !== 2 || e.date >= query.slice(0, 10)));
    },
    D(feed, query, minutes, exceptions) {
      const departures = feed.departures.map(trip => trip.departure === "24:00:00"
        ? { ...trip, departure: "00:00:00" } : trip);
      return A({ ...feed, departures }, query, minutes, exceptions);
    }
  };
})();
if (typeof module !== "undefined") module.exports = { challengeEngines };
