// UTC arithmetic here is a host-time-zone-independent coordinate for local
// timetable fields. This experiment uses fixed, non-DST-transition dates.
const boardEngines = (() => {
  const DAY = 86_400_000;
  const MINUTE = 60_000;

  function serviceActive(serviceId, date, feed, exceptions) {
    const override = exceptions.find(row => row.serviceId === serviceId && row.date === date);
    if (override) return override.exceptionType === 1;
    const service = feed.services[serviceId];
    return Boolean(service) && date >= service.start && date <= service.end &&
      service.weekdays.includes(new Date(date + "T00:00:00Z").getUTCDay());
  }

  function gtfsOffset(time) {
    const [hours, minutes, seconds] = time.split(":").map(Number);
    return ((hours * 60 + minutes) * 60 + seconds) * 1000;
  }

  function collect(feed, query, windowMinutes, exceptions, includePriorService) {
    const start = Date.parse(query + ":00Z");
    const end = start + windowMinutes * MINUTE;
    const today = Math.floor(start / DAY) * DAY;
    const lastDay = Math.floor((end - 1) / DAY) * DAY;
    const matches = [];
    for (const trip of feed.departures) {
      const offset = gtfsOffset(trip.departure);
      // Build B's seeded defect is here: it begins its search on the rider's
      // calendar day even when the departure belongs to an earlier service day.
      const firstDay = includePriorService ? today - Math.floor(offset / DAY) * DAY : today;
      for (let day = firstDay; day <= lastDay; day += DAY) {
        const departure = day + offset;
        if (departure < start || departure >= end) continue;
        const serviceDate = new Date(day).toISOString().slice(0, 10);
        if (serviceActive(trip.serviceId, serviceDate, feed, exceptions)) {
          matches.push({ tripId: trip.tripId, at: new Date(departure).toISOString().slice(0, 16) });
        }
      }
    }
    return matches.sort((one, two) => one.at.localeCompare(two.at) || one.tripId.localeCompare(two.tripId));
  }

  return {
    A: (feed, query, minutes, exceptions) => collect(feed, query, minutes, exceptions, true),
    B: (feed, query, minutes, exceptions) => collect(feed, query, minutes, exceptions, false)
  };
})();

if (typeof module !== "undefined") module.exports = { boardEngines };
