"""Exercise the actual judge switch on desktop and narrow layouts. Requires Playwright."""
import unittest
import os
import runpy
import json
import subprocess
import tempfile
from unittest.mock import patch
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


class JudgeSwitchTest(unittest.TestCase):
    def test_packaged_csv_trial(self):
        with tempfile.TemporaryDirectory() as temp, sync_playwright() as playwright:
            folder = Path(temp)
            proposal = {"title": "Quoted comma", "left": "Park", "right": "Unit 3", "separator": "comma",
                        "decodedAddress": "Park,Unit 3", "baseCount": 1, "editedCount": 1,
                        "clauses": ["csv-record", "csv-quoted-field"]}
            for strategy in ("paired", "basic"):
                receipt = {"source": "meta-api", "domain": "csv", "model": "test-model", "strategy": strategy,
                           "status": "received", "estimatedUsd": None, "proposal": {**proposal}}
                if strategy == "basic":
                    receipt["proposal"]["editedCount"] = 2
                (folder / (strategy + ".json")).write_text(json.dumps(receipt))
            report = folder / "trial.html"
            report.write_bytes(subprocess.check_output(["node", "tools/package-demo.cjs", "--csv-trial", temp]))
            with playwright.chromium.launch(channel="chrome") as browser:
                page = browser.new_page(viewport={"width": 375, "height": 900})
                page.goto(report.as_uri())
                expect(page.locator("#lab-domain")).to_have_value("csv")
                expect(page.locator("#csv-trial-rows tr").first.locator("td").first).to_have_text("D")
                expect(page.locator("#csv-trial-rows tr").last).to_contain_text("Needs review")
                page.get_by_text("Check your own CSV importer", exact=True).click()
                expect(page.locator("#csv-check-count")).to_contain_text("6 checks from this trial using 4 distinct CSV inputs")
                with page.expect_download() as download_info:
                    page.get_by_role("button", name="Download importer check (.py)").click()
                output = folder / "from-browser.py"
                download_info.value.save_as(output)
                summary = subprocess.check_output(["python3", str(output), "--reference"], cwd=folder, text=True)
                self.assertIn("4/4 distinct CSV inputs passed (6 checks)", summary)
                self.assertNotIn("ember/basic", summary)
                expect(page.locator("#lab-build")).to_have_value("D")
                expect(page.locator("#lab-status")).to_have_text("Confirmed mismatch")
                page.get_by_role("button", name="Replay import").click()
                expect(page.locator("#batch-rows td")).to_have_text(["10,000", "0", "10,000", "1,000"])
                page.locator("#lab-preset").select_option("basic")
                page.locator("#lab-run").click()
                expect(page.locator("#csv-batch")).to_be_hidden()
                expect(page.locator("#lab-status")).to_have_text("Needs review")
                self.assertLessEqual(page.locator("body").evaluate("el => el.scrollWidth"), 375)

    def test_cancel_and_restore(self):
        page_url = Path(os.environ.get("FALSE_GREEN_DEMO", Path(__file__).resolve().parents[1] / "index.html")).resolve().as_uri()
        with sync_playwright() as playwright:
            with playwright.chromium.launch(channel="chrome") as browser:
                for width in (1280, 375):
                    with self.subTest(width=width):
                        page = browser.new_page(viewport={"width": width, "height": 900})
                        errors = []
                        page.on("pageerror", lambda error: errors.append(str(error)))
                        page.goto(page_url)
                        switch = page.get_by_role("switch", name="Cancel Friday service")
                        boards = page.locator("#board-list article")
                        expect(boards).to_have_count(2)
                        expect(page.locator(".test-count")).to_have_text(["6/6 tests passed"] * 2)
                        expect(boards.nth(0)).to_contain_text("01:10")
                        expect(boards.nth(1)).to_contain_text("No departures")
                        page.get_by_text("Inspect the expected departure").click()
                        results = page.locator("#case-results tr")
                        expect(results.nth(2)).to_contain_text("Mismatch")
                        switch.check()
                        expect(page.locator(".trip-message")).to_have_text(["No departures in the next 30 min"] * 2)
                        expect(results.nth(0)).to_contain_text("No departures")
                        expect(results.nth(2)).to_contain_text("Match")
                        expect(page.locator("#agreement")).to_have_text("Boards agree")
                        switch.focus()
                        page.keyboard.press("Space")
                        expect(switch).not_to_be_checked()
                        expect(boards.nth(0)).to_contain_text("01:10")
                        expect(results.nth(2)).to_contain_text("Mismatch")
                        expect(page.locator("#agreement")).to_have_text("Boards disagree")
                        page.get_by_text("Inspect the green starting suite").click()
                        expect(page.locator("#suite-results tr")).to_have_count(6)
                        self.assertEqual(page.locator("#suite-results td").all_text_contents(), ["Pass"] * 12)
                        page.get_by_role("button", name="Run experiment").click()
                        expect(page.locator("#lab-status")).to_have_text("Confirmed mismatch")
                        expect(page.locator("#lab-context")).to_contain_text("muse-ember-1.0 · basic prompt")
                        with page.expect_download() as download_info:
                            page.locator("#lab-export").click()
                        with tempfile.TemporaryDirectory() as tmp:
                            export = Path(tmp) / "test_false_green.py"
                            download_info.value.save_as(export)
                            check = runpy.run_path(str(export))["test_departure_contract"]
                            with patch.dict(os.environ, {"FALSE_GREEN_BUILD": "B"}), self.assertRaises(AssertionError):
                                check()
                            with patch.dict(os.environ, {"FALSE_GREEN_BUILD": "A"}):
                                check()
                        page.locator("#lab-preset").select_option("paired")
                        page.locator("#lab-run").click()
                        expect(page.locator("#lab-status")).to_have_text("Needs review")
                        expect(page.locator("#lab-context")).to_contain_text("muse-ember-1.0 · paired prompt")
                        expect(page.locator("#csv-batch")).to_be_hidden()
                        expect(page.locator("#lab-rows tr").nth(1).locator("td").first).to_have_text("Present")
                        expect(page.locator("#lab-export")).to_be_hidden()
                        page.locator("#lab-build").select_option("D")
                        page.locator("#lab-preset").select_option("1")
                        page.locator("#lab-run").click()
                        expect(page.locator("#lab-status")).to_have_text("Confirmed mismatch")
                        page.locator("#lab-build").select_option("A")
                        page.locator("#lab-run").click()
                        expect(page.locator("#lab-export")).to_be_hidden()
                        page.get_by_text("Import a proposal", exact=True).click()
                        page.locator("#lab-file").set_input_files({"name": "case.json", "mimeType": "application/json",
                            "buffer": b'{"title":"Check","departure":"25:10","queryMinute":1505,"windowMinutes":30,"running":false,"cancelled":false,"clauses":["service-day","query-window","service-removal"]}'})
                        expect(page.locator("#lab-status")).to_have_text("Needs review")
                        expect(page.locator("#lab-export")).to_be_hidden()
                        page.get_by_text("Inspect the recorded run").click()
                        expect(page.locator("#replay-days tr")).to_have_count(7)
                        page.locator("#lab-domain").select_option("csv")
                        expect(page.locator("#csv-trial-rows tr").first.locator("td").first).to_have_text("B")
                        expect(page.locator("#csv-trial-rows tr").last.locator("td").first).to_have_text("C")
                        page.get_by_text("Test other separators locally", exact=True).click()
                        expect(page.locator("#sweep-summary")).to_contain_text("4 new cases · additional seeded builds caught: D")
                        expect(page.locator("#sweep-summary")).to_contain_text("control flags: 0")
                        page.get_by_role("button", name="Inspect paired comma variant").click()
                        expect(page.locator("#lab-build")).to_have_value("D")
                        expect(page.locator("#lab-status")).to_have_text("Confirmed mismatch")
                        expect(page.locator("#lab-context")).to_contain_text("Local separator change")
                        with page.expect_download() as download_info:
                            page.locator("#lab-export").click()
                        with tempfile.TemporaryDirectory() as tmp:
                            output = Path(tmp) / "test_local_variant.py"
                            download_info.value.save_as(output)
                            check = runpy.run_path(str(output))["test_csv_contract"]
                            with patch.dict(os.environ, {"FALSE_GREEN_BUILD": "D"}), self.assertRaises(AssertionError):
                                check()
                            with patch.dict(os.environ, {"FALSE_GREEN_BUILD": "A"}):
                                check()
                        page.get_by_role("button", name="Replay import").click()
                        expect(page.locator("#batch-rows td")).to_have_text(["10,000", "0", "10,000", "1,000"])
                        page.locator("#lab-domain").select_option("transit")
                        expect(page.locator("#csv-trial-summary")).to_be_hidden()
                        page.locator("#lab-domain").select_option("csv")
                        expect(page.locator("#lab-preset option", has_text="Local comma · from paired")).to_have_count(1)
                        page.locator("#lab-build").select_option("B")
                        page.locator("#lab-preset").select_option("0")
                        page.locator("#lab-run").click()
                        expect(page.locator("#lab-status")).to_have_text("Confirmed mismatch")
                        expect(page.locator("#csv-baseline")).to_have_text("Starting suite: 4/4 checks passed.")
                        edited = page.locator("#lab-rows tr").nth(1)
                        expect(edited.locator("td").last).to_contain_text("2 rows")
                        page.get_by_role("button", name="Replay import").click()
                        expect(page.locator("#batch-summary")).to_contain_text("1,000 of 10,000 customers")
                        expect(page.locator("#batch-rows td")).to_have_text(["10,000", "0", "11,000", "1,000"])
                        page.locator("#batch-count").select_option("100")
                        expect(page.locator("#batch-result")).to_be_hidden()
                        page.get_by_role("button", name="Replay import").click()
                        expect(page.locator("#batch-rows td")).to_have_text(["100", "0", "110", "10"])
                        page.locator("#lab-preset").select_option("custom")
                        expect(page.locator("#batch-result")).to_be_hidden()
                        page.locator("#csv-left").fill("O'Brien, 18 Cedar")
                        page.locator("#csv-right").fill('Apt "B"')
                        page.locator("#lab-run").click()
                        expect(page.locator("#csv-after")).to_contain_text('Apt ""B""')
                        with page.expect_download() as download_info:
                            page.locator("#lab-export").click()
                        with tempfile.TemporaryDirectory() as tmp:
                            output = Path(tmp) / "test_csv_import.py"
                            download_info.value.save_as(output)
                            check_csv = runpy.run_path(str(output))["test_csv_contract"]
                            with patch.dict(os.environ, {"FALSE_GREEN_BUILD": "B"}), self.assertRaises(AssertionError):
                                check_csv()
                            with patch.dict(os.environ, {"FALSE_GREEN_BUILD": "A"}):
                                check_csv()
                        page.locator("#csv-left").fill("")
                        page.locator("#lab-run").click()
                        expect(page.locator("#run-error")).to_contain_text("Address fragments")
                        expect(page.locator("#lab-export")).to_be_hidden()
                        page.locator("#lab-domain").select_option("transit")
                        expect(page.locator("#lab-preset option")).to_have_count(4)
                        expect(page.locator("#lab-preset")).to_have_value("basic")
                        self.assertLessEqual(page.locator("body").evaluate("el => el.scrollWidth"), width)
                        self.assertEqual(errors, [])
                        page.close()


if __name__ == "__main__":
    unittest.main()
