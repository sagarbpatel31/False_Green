# False Green

Two departure boards pass the same six starting tests. At 1:05 AM on Saturday, one drops the last bus. Flip **Cancel Friday service** to change the schedule and compare both builds against an independently specified answer.

## Run the experiment

Open `index.html` from the checkout in a browser. The boards, toggle, and evidence run locally and require no installation, server, or API key.

The fictional N8 schedule uses Portland local time on November 27–28, 2026. Friday includes a trip at `25:10:00`, five minutes after the rider's Saturday query. The display covers the next 30 minutes, including the query instant and excluding the end of the window.

| Friday service | Independent expected result | Build A | Build B |
| --- | --- | --- | --- |
| Runs | 1:10 AM Saturday | 1:10 AM | No departures |
| Cancelled | No departures | No departures | No departures |

Expand **Inspect the expected departure** for the rule and actual results. Expand **Inspect the green starting suite** to see what the original tests checked.

## Reproduce the checks

Use Node.js 22 or later. Both commands use Node's built-in test runner.

```sh
node --test tests/baseline.test.js
node --test tests/*.test.js
```

The starting suite exercises both builds on ordinary departures, window boundaries, inactive service, and a daytime cancellation. The experiment tests separately verify the overnight mismatch, the cancellation, and restoration. CI also exercises the real browser control at desktop and mobile widths. To run that check locally with Google Chrome installed:

```sh
python3 -m pip install playwright==1.55.0
python3 tests/browser_smoke.py
```

## Where the answers come from

The two literal example labels in `fixtures/scenarios.js` are specified independently of the engines. They follow the GTFS [service-day definition](https://gtfs.org/documentation/schedule/reference/#term-definitions) and [calendar date exceptions](https://gtfs.org/documentation/schedule/reference/#calendar_datestxt). Both builds receive identical timetable data, query windows, and Friday exceptions. Neither receives the expected result.

Build A searches the service dates that can contribute departures to the rider’s window. Build B has a deliberately seeded defect: it only searches from the query’s calendar date forward. Both operate on a fixed, minute-resolution timetable away from daylight-saving transitions. This milestone is deterministic and uses no Muse Ember credits.
