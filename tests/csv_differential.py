"""Cross-check the control on valid CSV against Python's independent standard library."""
import csv
import io
import itertools
import json
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]


class CsvDifferentialTest(unittest.TestCase):
    def test_recorded_and_derived_cases_match_independent_customer_records(self):
        script = """
          const {recordedCsvTrial} = require('./fixtures/recorded-csv');
          const {csvLab} = require('./src/csv-lab'), {csvEngines} = require('./src/csv-importers');
          const cases = [...recordedCsvTrial, ...csvLab.separatorVariants(recordedCsvTrial)];
          console.log(JSON.stringify(cases.map(({proposal}) => ({
            proposal, observations: csvLab.assess(proposal, csvEngines.A).observations
          }))));
        """
        result = subprocess.check_output(["node", "-e", script], cwd=ROOT, text=True)
        cases = json.loads(result)
        self.assertEqual(len(cases), 6)
        for case in cases:
            p = case["proposal"]
            edited = {"newline": "\r\n", "quote": '"', "comma": ","}[p["separator"]]
            self.assertEqual(len(case["observations"]), 2)
            for separator, observed in zip((" ", edited), case["observations"]):
                expected = [["1001", p["left"] + separator + p["right"]]]
                rows = list(csv.reader(io.StringIO(observed["input"], newline=""), strict=True))
                self.assertEqual(rows, [["id", "address"], *expected])
                self.assertEqual(observed["expected"], expected)
                self.assertEqual(observed["actual"], expected)

    def test_control_matches_python_reader(self):
        atoms = ["", "Cedar", " Apt 4 ", 'Gate "A"', "Street, Unit 6", "Floor 1\r\nDesk 2"]
        cases, expected = [], []
        for left, right, quoting, trailing in itertools.product(atoms, atoms, [csv.QUOTE_MINIMAL, csv.QUOTE_ALL], [False, True]):
            rows = [["1001", left], ["1002", right]]
            stream = io.StringIO(newline="")
            writer = csv.writer(stream, quoting=quoting, lineterminator="\r\n")
            writer.writerows([["id", "address"], *rows])
            sample = stream.getvalue()
            if not trailing:
                sample = sample.removesuffix("\r\n")
            oracle = list(csv.reader(io.StringIO(sample, newline=""), strict=True))[1:]
            self.assertEqual(oracle, rows)
            cases.append({"input": sample})
            expected.append(oracle)
        self.assertEqual(len(cases), 144)
        run = subprocess.run(["node", "tools/evaluate.cjs", "A"], cwd=ROOT, check=True,
                             text=True, capture_output=True, input=json.dumps({"domain": "csv", "cases": cases}))
        self.assertEqual(json.loads(run.stdout), expected)


if __name__ == "__main__":
    unittest.main()
