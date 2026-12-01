"""Measure both departure board engines on a seven-day TriMet GTFS snapshot."""
import argparse
import csv
import hashlib
import io
import json
import subprocess
import time
import zipfile
from collections import Counter
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

SOURCE = "https://developer.trimet.org/schedule/gtfs.zip"
WEEKDAYS = ("sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday")


def rows(archive, filename):
    if filename in archive.namelist():
        with archive.open(filename) as raw, io.TextIOWrapper(raw, encoding="utf-8-sig", newline="") as stream:
            yield from csv.DictReader(stream)


def iso(value):
    return date.fromisoformat(value).isoformat()


def replay(path, start=None):
    began = time.monotonic()
    with path.open("rb") as raw:
        digest = hashlib.file_digest(raw, "sha256").hexdigest()
    with zipfile.ZipFile(path) as z:
        required = {"agency.txt", "trips.txt", "routes.txt", "stop_times.txt"}
        if missing := required.difference(z.namelist()):
            raise ValueError(f"Missing required tables: {sorted(missing)}")
        if {r["agency_timezone"] for r in rows(z, "agency.txt")} != {"America/Los_Angeles"}:
            raise ValueError("This replay expects Portland local times.")
        services = {r["service_id"]: {"start": iso(r["start_date"]), "end": iso(r["end_date"]),
                    "weekdays": [i for i, day in enumerate(WEEKDAYS) if r[day] == "1"]}
                    for r in rows(z, "calendar.txt")}
        exceptions = [{"serviceId": r["service_id"], "date": iso(r["date"]), "exceptionType": int(r["exception_type"])}
                      for r in rows(z, "calendar_dates.txt")]
        starts = [s["start"] for s in services.values()] + [r["date"] for r in exceptions]
        ends = [s["end"] for s in services.values()] + [r["date"] for r in exceptions]
        if not starts:
            raise ValueError("Feed has no service calendar.")
        info = next(rows(z, "feed_info.txt"), {})
        first = date.fromisoformat(info.get("feed_start_date") or min(starts))
        last = date.fromisoformat(info.get("feed_end_date") or max(ends))
        routes = {r["route_id"]: r["route_short_name"] or r["route_long_name"] for r in rows(z, "routes.txt")}
        trips = {r["trip_id"]: (r["route_id"], r["service_id"]) for r in rows(z, "trips.txt")}
        frequency = {r["trip_id"] for r in rows(z, "frequencies.txt")}
        groups = Counter()
        scanned = 0
        for r in rows(z, "stop_times.txt"):
            scanned += 1
            if r.get("pickup_type", "") not in ("0", "") or not r["departure_time"] or r["trip_id"] in frequency:
                continue
            h, m, s = map(int, r["departure_time"].split(":"))
            if h % 24 == 1 and 5 <= m < 35:
                route, service = trips[r["trip_id"]]
                groups[(route, service, f"{h:02}:{m:02}:{s:02}")] += 1
    back = max((int(t.split(":")[0]) // 24 for _, _, t in groups), default=1)
    zone = ZoneInfo("America/Los_Angeles")
    start = start or min(max(datetime.now(zone).date(), first + timedelta(days=back)), last - timedelta(days=6))
    if start - timedelta(days=back) < first or start + timedelta(days=6) > last:
        raise ValueError(f"Choose a full week inside coverage {first} through {last}, allowing prior service days.")
    offsets = {datetime.combine(start + timedelta(days=d), datetime.min.time(), zone).utcoffset()
               for d in range(-back, 8)}
    if len(offsets) != 1:
        raise ValueError("Choose a week away from a daylight-saving transition.")
    request = {"dates": [(start + timedelta(days=d)).isoformat() for d in range(7)],
               "services": services, "exceptions": exceptions,
               "groups": [{"route": routes[r], "routeId": r, "serviceId": svc, "departure": t, "count": n}
                          for (r, svc, t), n in sorted(groups.items())]}
    proc = subprocess.run(["node", str(Path(__file__).with_name("replay.cjs"))], input=json.dumps(request),
                          text=True, capture_output=True, check=True)
    return {**json.loads(proc.stdout), "source": SOURCE, "sha256": digest, "feedStart": first.isoformat(),
            "feedEnd": last.isoformat(), "scannedStopTimes": scanned, "elapsedSeconds": round(time.monotonic()-began, 3),
            "modelCalls": 0, "window": "01:05–01:35", "timezone": str(zone)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--start", type=date.fromisoformat)
    args = parser.parse_args()
    print(json.dumps(replay(args.archive, args.start), separators=(",", ":")))
