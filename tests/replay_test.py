"""Exercise the archive reader and production JS board engines together."""
import csv
import io
import tempfile
import unittest
import zipfile
from datetime import date
from pathlib import Path
from tools.portland import replay


class ReplayTest(unittest.TestCase):
    def test_exceptions_only_service_group_weights_and_regular_pickup(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "fixture.zip"
            with zipfile.ZipFile(path, "w") as archive:
                tables = {
                    "agency": [["agency_timezone"], ["America/Los_Angeles"]],
                    "feed_info": [["feed_start_date", "feed_end_date"], ["20261101", "20261231"]],
                    "routes": [["route_id", "route_short_name", "route_long_name"], ["r", "5", "Day"]],
                    "trips": [["route_id", "service_id", "trip_id"], ["r", "fri", "x"], ["r", "sat", "y"]],
                    "calendar_dates": [["service_id", "date", "exception_type"], ["fri", "20261127", "1"], ["sat", "20261128", "1"]],
                    "stop_times": [["trip_id", "departure_time", "pickup_type"], ["x", "25:10:01", "0"],
                                   ["x", "25:10:01", ""], ["x", "25:11:00", "1"], ["x", "25:35:00", "0"],
                                   ["y", "01:08:00", "0"]]}
                for name, records in tables.items():
                    data = io.StringIO()
                    csv.writer(data).writerows(records)
                    archive.writestr(name + ".txt", data.getvalue())
            r = replay(path, date(2026, 11, 28))
            self.assertEqual(r["days"][0], {"date": "2026-11-28", "control": 3, "candidate": 1, "omitted": 2, "extra": 0})
            self.assertEqual(sum(d["omitted"] for d in r["days"]), 2)
            self.assertEqual(r["routes"], [{"id": "r", "name": "5", "omitted": 2}])
            self.assertEqual(r["scannedStopTimes"], 5)
            with self.assertRaises(ValueError):
                replay(path, date(2026, 12, 31))
