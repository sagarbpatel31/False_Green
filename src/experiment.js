// All dependencies are passed in. Board engines receive schedule inputs only.
function observe(engine, feed, scenario) {
  const exceptions = scenario.cancelFriday
    ? [{ serviceId: "fri", date: feed.fridayDate, exceptionType: 2 }]
    : [];
  return engine(feed, scenario.query, scenario.windowMinutes ?? 30, exceptions);
}

function matchesLabel(actual, expected) {
  return actual.length === expected.length &&
    actual.every((item, i) => item.tripId === expected[i].tripId && item.at === expected[i].at);
}

function runExperiment(engines, feed, scenario, startingSuite) {
  const boards = Object.entries(engines).map(([id, engine]) => {
    const baseline = startingSuite.map(test => ({
      label: test.label, passed: matchesLabel(observe(engine, feed, test), test.expected)
    }));
    const actual = observe(engine, feed, scenario);
    return { id, actual, baseline, matches: matchesLabel(actual, scenario.expected) };
  });
  return { scenario, boards, agree: matchesLabel(boards[0].actual, boards[1].actual) };
}

if (typeof module !== "undefined") module.exports = { observe, matchesLabel, runExperiment };
