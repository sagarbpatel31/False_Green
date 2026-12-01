const fs = require("node:fs");
const { boardEngines } = require("../src/boards.js");

// Grouping keys keep the route, service ID and exact GTFS time. Their weights
// count original stop-time rows, including different stops on the same trip.
function replayWeek({ dates, groups, services, exceptions }) {
  const feed = { services, departures: groups.map((g, i) => ({ ...g, tripId: String(i) })) };
  const routes = new Map();
  const days = dates.map(date => {
    const run = engine => new Set(engine(feed, date + "T01:05", 30, exceptions).map(d => d.tripId));
    const a = run(boardEngines.A);
    const b = run(boardEngines.B);
    const day = { date, control: 0, candidate: 0, omitted: 0, extra: 0 };
    for (const id of new Set([...a, ...b])) {
      const group = groups[Number(id)];
      if (a.has(id)) day.control += group.count;
      if (b.has(id)) day.candidate += group.count;
      if (a.has(id) && !b.has(id)) {
        day.omitted += group.count;
        const route = routes.get(group.routeId) ?? { id: group.routeId, name: group.route, omitted: 0 };
        route.omitted += group.count;
        routes.set(group.routeId, route);
      } else if (!a.has(id) && b.has(id)) {
        day.extra += group.count;
      }
    }
    return day;
  });
  return { days, routes: [...routes.values()].sort((a, b) => b.omitted - a.omitted || a.id.localeCompare(b.id)) };
}
if (require.main === module) console.log(JSON.stringify(replayWeek(JSON.parse(fs.readFileSync(0, "utf8")))));
module.exports = { replayWeek };
