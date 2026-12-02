// Build a standalone Python check from data-only CSV inputs and independent labels.
function csvCheckScript(inputs) {
  if (!inputs.length) throw Error("This trial has no verified CSV proposals.");
  const literal = JSON.stringify(JSON.stringify(inputs));
  return `#!/usr/bin/env python3
"""Check a CSV importer. Requires Python 3.8 or newer.

Run with --reference to check Python's CSV reader, or -- COMMAND [ARG ...]
to check an adapter. The adapter receives one UTF-8 CSV on standard input
per invocation. Print the decoded data rows as a JSON array of string arrays.
Exit codes: 0 pass, 1 data mismatch, 2 adapter or invocation error.
"""
import csv
import io
import json
import subprocess
import sys

INPUTS = json.loads(${literal})


def run_adapter(command, text):
    proc = subprocess.run(command, input=text.encode("utf-8"), capture_output=True, timeout=10)
    if proc.returncode:
        detail = proc.stderr.decode("utf-8", errors="replace").strip()
        raise ValueError("adapter exited %d: %s" % (proc.returncode, detail[:500]))
    rows = json.loads(proc.stdout.decode("utf-8"))
    if not isinstance(rows, list) or not all(
        isinstance(row, list) and all(isinstance(cell, str) for cell in row) for row in rows
    ):
        raise ValueError("expected a JSON array of rows containing string fields")
    return rows


def main(args):
    if args in (["--help"], ["-h"]):
        print(__doc__)
        return 0
    reference = args == ["--reference"]
    if not reference and (len(args) < 2 or args[0] != "--"):
        print(__doc__, file=sys.stderr)
        return 2
    passed = 0
    checks = sum(len(case["checks"]) for case in INPUTS)
    for case in INPUTS:
        label = ", ".join(case["checks"])
        try:
            if reference:
                stream = io.StringIO(case["input"], newline="")
                actual = list(csv.reader(stream, strict=True))[1:]
            else:
                actual = run_adapter(args[1:], case["input"])
        except (OSError, ValueError, csv.Error, subprocess.TimeoutExpired) as error:
            print("ADAPTER ERROR", label, str(error), file=sys.stderr)
            return 2
        if actual == case["expected"]:
            passed += 1
            print("PASS", label)
        else:
            print("MISMATCH", label)
            print("  CSV     ", repr(case["input"]))
            print("  expected", json.dumps(case["expected"]))
            print("  observed", json.dumps(actual))
    print("%d/%d distinct CSV inputs passed (%d checks)." % (passed, len(INPUTS), checks))
    return 0 if passed == len(INPUTS) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
`;
}
if (typeof module !== "undefined") module.exports = { csvCheckScript };
