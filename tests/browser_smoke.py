"""Exercise the actual judge switch on desktop and narrow layouts. Requires Playwright."""
import unittest
import os
import runpy
import tempfile
from unittest.mock import patch
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


class JudgeSwitchTest(unittest.TestCase):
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
                        self.assertLessEqual(page.locator("body").evaluate("el => el.scrollWidth"), width)
                        self.assertEqual(errors, [])
                        page.close()


if __name__ == "__main__":
    unittest.main()
