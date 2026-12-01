const toggle = document.querySelector("#cancel-friday");

function clock(iso) {
  const time = iso.slice(11, 16);
  const hours = Number(time.slice(0, 2));
  return [String(hours % 12 || 12).padStart(2, "0") + time.slice(2), hours < 12 ? "AM" : "PM"];
}

function describeDeparture(trips) {
  return trips.length ? trips.map(trip => clock(trip.at).join(" ")).join(", ") : "No departures";
}

function renderBoard(result, query) {
  const board = document.querySelector("#board-template").content.firstElementChild.cloneNode(true);
  board.querySelector(".build").textContent = "Build " + result.id;
  const passing = result.baseline.filter(test => test.passed).length;
  const badge = board.querySelector(".test-count");
  badge.textContent = passing + "/" + result.baseline.length + " tests passed";
  badge.classList.toggle("failing", passing !== result.baseline.length);
  const [next] = result.actual;
  const [time, period] = next ? clock(next.at) : ["––:––", ""];
  board.classList.toggle("empty", !next);
  board.querySelector(".departure").textContent = time;
  board.querySelector(".meridiem").textContent = period;
  const wait = next && (Date.parse(next.at + ":00Z") - Date.parse(query + ":00Z")) / 60000;
  board.querySelector(".trip-message").textContent = next
    ? "To " + timetable.direction + " · in " + wait + " min"
    : "No departures in the next 30 min";
  return board;
}

function row(values) {
  const tr = document.createElement("tr");
  values.forEach((value, index) => {
    const cell = document.createElement(index === 0 ? "th" : "td");
    if (index === 0) cell.scope = "row";
    cell.textContent = value;
    tr.append(cell);
  });
  return tr;
}

function render() {
  const scenario = toggle.checked ? judgeScenarios.cancelled : judgeScenarios.overnight;
  const { boards, agree } = runExperiment(boardEngines, timetable, scenario, startingCases);
  document.querySelector("#board-list").replaceChildren(...boards.map(board => renderBoard(board, scenario.query)));
  document.querySelector("#switch-state").textContent = toggle.checked ? "On" : "Off";
  document.querySelector("#agreement").textContent = agree ? "Boards agree" : "Boards disagree";
  document.querySelector("#case-reason").textContent = scenario.reason;
  document.querySelector("#case-results").replaceChildren(
    row(["Independent label", describeDeparture(scenario.expected), "Expected"]),
    ...boards.map(board => row(["Build " + board.id, describeDeparture(board.actual), board.matches ? "Match" : "Mismatch"]))
  );
  document.querySelector("#suite-results").replaceChildren(...startingCases.map((item, index) =>
    row([item.label, ...boards.map(board => board.baseline[index].passed ? "Pass" : "Fail")])
  ));
}

toggle.addEventListener("change", render);
render();
