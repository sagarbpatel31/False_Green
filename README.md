# False Green

Two departure boards pass the same six starting tests. At 1:05 AM on Saturday, one drops the last bus. Flip **Cancel Friday service** to change the schedule and compare both builds against an independently specified answer.

## Run the experiment

Open `index.html` from the checkout in a browser. The boards, toggle, and evidence run locally and require no installation, server, or API key.

For a portable one-file copy, run `node tools/package-demo.cjs > False-Green.html`, or download the **false-green-offline-demo** artifact from the CI run. The original and packaged pages both run offline.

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


## Run the offline test lab

Open **Test lab** and run **Ember basic · overnight departure**. In a live transit trial, the basic prompt proposed checking the instant a Friday 25:10 trip departs. Replaying the proposal catches B dropping the overnight trip and C keeping it after Friday service is cancelled. A and D match the expected results for this case. The paired attempt in that same trial failed title validation and produced no score.

Select **Ember paired · cancelled service** to replay a later call using the revised format. Ember predicted that a 25:00 trip would appear under both service conditions. Its prediction for cancelled service conflicts with the independent label, so the lab reports **Needs review** and withholds the regression export.

The experiment menu also includes two authored cases. Each pair changes only the removal of the Friday service date. A separate single-date calculation produces the expected outcomes. A proposal with a wrong prediction or missing applicable citation is labeled **Needs review**. A confirmed mismatch unlocks a Python regression test. From the repository root, run the downloaded test against its selected build and then the control:

```sh
python3 -m pytest /path/to/test_false_green.py
FALSE_GREEN_BUILD=A python3 -m pytest /path/to/test_false_green.py
```

The first command should fail on the selected seeded build; the second should pass. The test calls the same JavaScript board engines through Node. Run `node tools/benchmark.cjs --sample` for the offline detection matrix. It reports seeded builds caught, flags on the control, and proposals needing review. These two authored cases test the harness; they do not measure Ember performance.

## Portland replay

The offline page includes a measured seven-day replay on TriMet's public schedule. The input feed hash, dates, local query window, counts and originating Actions run are available under **Inspect the recorded run**. Counts are scheduled stop departures with regular pickup. A single trip can contribute visits to several stops. The replay compares the intentionally faulty demo engine with the control. Frequency-based trips and blank departure times are excluded.

To reproduce from the same archived ZIP (Python 3.11+ and Node 22):

```sh
python3 tools/portland.py /path/to/gtfs.zip --start 2026-11-30
```

The [public feed](https://developer.trimet.org/GTFS.shtml) changes over time. Match the SHA-256 digest before comparing numbers. The **Measure Portland replay** workflow can also measure a current feed; it uploads only an aggregate JSON report.

## Ember request and receipt

Inspect the full request locally with `node tools/ember.cjs`. Dry runs and CI never contact Meta. The prompt contains three public rules and the experiment interface. Engines, known proposals, fixtures, and expected labels are excluded. The adapter uses Meta's [structured output](https://dev.meta.ai/docs/structured-output) via the Chat Completions endpoint.

With `MODEL_API_KEY` saved in the checkout’s ignored `.env` file, run one transit trial from the repository root. This makes two sequential requests, one per strategy. Each invocation creates a new folder under `receipts/`, prints the estimated cost of each request, and scores each usable proposal against the control and three seeded builds.

```sh
node --env-file=.env tools/ember.cjs --live --compare
```

Use `--compare` without `--live` to inspect both requests offline. To make and score one request, use `node --env-file=.env tools/ember.cjs --live --strategy paired`. Each invocation creates a fresh receipt directory. To choose the filename yourself, pass `--out` with a new path in an existing directory. Use `node tools/benchmark.cjs <receipt paths...>` to rescore saved attempts offline.

Ember supplies the inputs, predictions and clause citations. The runner validates those fields, derives a display title from the inputs and records `titleSource: "runner"` in the receipt. The lab can still import and replay older completed receipts with model-written titles.

Both strategies use the same model, public input, output schema, low reasoning effort and 4,096-token completion limit. Ember counts internal reasoning and visible output toward this limit. The receipt includes the settings, available finish reason, proposal text length, token usage and estimated cost at the [published rates](https://dev.meta.ai/docs/pricing-rate-limits). The comparison continues after an incomplete proposal and exits with a failure status if either attempt is unusable. The client sends no automatic retries. Import a completed receipt into the lab to inspect its proposed test.

## CSV importer experiment

The main demo includes both responses from the first matched live CSV trial. In **Test lab → CSV imports**, the paired Ember prompt found Build B splitting one customer into two rows at a quoted line break. The basic prompt found Build C dropping the quote from `Elm"Oak`. The control preserved both records. The two requests cost an estimated $0.0009004 in total.

Open **Test other separators locally** to keep each verified proposal’s two address fragments and test the remaining separators allowed by the contract. The lab builds fresh labels from the customer data and skips inputs already tried. In this trial, four local variants added Build D to the two builds caught directly by Ember. Choose **Inspect** on the paired comma variant, then **Replay import** to see 10,000 output rows and 1,000 changed customer addresses on D. The local variants and batch replay use zero additional model calls.

In **Test lab**, choose **CSV imports**, **Build B**, and **An apartment on the next line**. Both the original and edited CSV encode one customer. The edited file replaces the space between the street and apartment with a CRLF inside the quoted address. Build B invents a second row. Build C drops escaped quotation marks and Build D splits on quoted commas. All four importers pass the same four starting checks. The control supports the well-formed, header-bearing CSV used by this experiment.

Select **Try your own address** to make a fresh pair. The original customer data supplies the independent label before serialization. Confirmed mismatches export a pytest regression. Run it from the checkout, with Node available, and use `FALSE_GREEN_BUILD=A` to replay against the control. The harness, review rules, receipt format and exporter are shared with transit.

After running a verified CSV case, choose **Replay import** to apply its edited address to every tenth customer in a synthetic file of 100, 1,000 or 10,000 customers. The control and selected importer read identical bytes. The table counts output rows and customers whose original ID and full address cannot be recovered together as an exact two-field record. This catches field corruption even when the output row count looks correct. Replays make zero model calls.

```sh
node tools/benchmark.cjs --sample --domain csv
node tools/ember.cjs --domain csv --strategy paired
python3 tests/csv_differential.py
```

The first command scores authored samples, the second prints the offline Muse request, and the third checks 144 valid files against Python's standard CSV reader. The cases cover empty values, spaces, commas, quotes, multiline addresses, quoted fields, and final line endings. To run a matched two-call Ember trial, use `node --env-file=.env tools/ember.cjs --live --domain csv --compare`. Both prompts receive the same CSV contract, schema and token limit. In the lab, choose **CSV imports** and **Import a proposal** to replay a completed receipt. The format rules come from [RFC 4180 section 2](https://datatracker.ietf.org/doc/html/rfc4180#section-2).

Each new CSV comparison also saves a portable `False-Green.html` beside its receipts. Open it to see both prompt outcomes, control verdicts and estimated costs. Its experiment menu includes every usable response from that trial. To package an earlier CSV comparison offline, run `node tools/package-demo.cjs --csv-trial receipts/<trial-directory> > trial.html`.

### Check your own importer

Choose **Check your own CSV importer → Download importer check (.py)** in the CSV lab. The Python file contains the verified trial inputs, their independently labeled rows, and the origin of each check. It runs outside the checkout with Python 3.8 or later. The recorded trial has 12 original/edited checks covering eight distinct CSV files. The runner sends each distinct input once.

```sh
python3 check_csv_import.py --reference
python3 check_csv_import.py -- python3 my_importer_adapter.py
```

An adapter gets one UTF-8 CSV file on standard input, including its header and original CRLF bytes. It writes a JSON array of data rows to standard output, with every field represented as a string and the header excluded. A mismatch prints the input, expected rows, and observed rows. Exit code 0 means all inputs passed, 1 means data differed, and 2 means the adapter or invocation failed. Each adapter invocation has a ten-second timeout.

To try a known failure from the repository:

```sh
node tools/package-demo.cjs --csv-check > check_csv_import.py
python3 check_csv_import.py -- node tools/evaluate.cjs D --csv-stdin
```

The same export accepts `--csv-trial receipts/<trial-directory>` to use another recorded comparison. Proposals that require review are excluded.
