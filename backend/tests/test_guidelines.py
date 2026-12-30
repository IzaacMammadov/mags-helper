"""The offences and the guidelines: build_data.py and pages.py."""

import csv
import io
import json
import os
import re
import shutil
import urllib.error

import build_data
import main
import pages
from tests import TOP
from tests.common import BACKEND, Night, Web, gone, keep, no_network, page

GUIDE = "https://www.sentencingcouncil.org.uk/guidelines/"
THEFT, BELTS = GUIDE + "theft-from-a-shop-or-stall/", GUIDE + "seat-belt-offences/"
INDEX = "https://assets.publishing.service.gov.uk/index-{}.csv"


class Guidelines(Night):
    """Three offences and three guidelines, in place of all of them."""

    def setUp(self):
        super().setUp()
        with open(os.path.join(BACKEND, "..", "CJS_Codes.csv"), encoding="cp1252", newline="") as f:
            rows = list(csv.reader(f))
        self.rows = [rows[0], *(r for r in rows if r[0] in ("TH68010", "RT88509", "AL19001") or r[0].startswith("AW06"))]
        self.write_index(self.rows)
        keep.write_json(keep.held("offence_index.json"), {"title": "CJS Offence Index: September 2026", "url": INDEX.format(1)})
        keep.write_json(
            keep.held("guideline_map.json"),
            {"TH68010": {"url": THEFT, "name": "Theft from a shop or stall"}, "RT88509": {"url": BELTS, "name": "Seat belt offences"}},
        )
        self.ship("figures.json")
        self.web = Web({})
        for url in (THEFT, BELTS, main.GENERAL_GUIDELINE):
            self.web.pages[url] = page(pages.slug(url) + ".html")
        self.listed([("/guidelines/theft-from-a-shop-or-stall/", "Theft from a shop or stall", "TH68010"), ("/guidelines/seat-belt-offences/", "Seat belt offences", "RT88509")])
        self.edition(1)
        self.was = main._fetch, keep.fetch, main.CSV_PATH, main.GUIDELINE_MAP_PATH, main.rules.choose
        # It comes with the code, so it is the same for the server as where the site is worked on.
        self.taken, pages.TAKEN = pages.TAKEN, os.path.join(TOP, "guidelines_taken.json")
        self.addCleanup(self.put_back)
        # With these three alone the rules find nothing of what they are for, and would say so.
        main.rules.choose = lambda offences, found, known: found
        main._fetch = lambda url: self.web(url).decode()
        keep.fetch = lambda url, **more: self.web(url, **more)
        for held in (main.OFFENCES, main.GUIDELINE_FACTORS_CACHE):
            held.clear()

    def tearDown(self):
        main._fetch, keep.fetch, main.CSV_PATH, main.GUIDELINE_MAP_PATH, main.rules.choose = self.was

    def put_back(self) -> None:
        if os.path.exists(pages.TAKEN):
            os.remove(pages.TAKEN)
        pages.TAKEN = self.taken

    def csv(self, rows) -> bytes:
        out = io.StringIO()
        csv.writer(out, lineterminator="\n").writerows(rows)
        return out.getvalue().encode("cp1252")

    def write_index(self, rows) -> None:
        keep.write_bytes(keep.held("CJS_Codes.csv"), self.csv(rows))

    def edition(self, n: int, rows=None) -> None:
        listed = [{"title": "Something else", "url": "x.csv"}, {"title": f"CJS Offence Index: edition {n}", "url": INDEX.format(n)}]
        self.web.pages[build_data.INDEX_PAGE] = json.dumps({"details": {"attachments": listed}}).encode()
        if rows:
            self.web.pages[INDEX.format(n)] = self.csv(rows)

    def listed(self, which) -> None:
        said = json.dumps([{"id": i, "name": n, "url": u, "courtType": ["Magistrates"], "tags": [c]} for i, (u, n, c) in enumerate(which)])
        for url in main.GUIDELINE_SOURCES:
            self.web.pages[url] = f"<script>var guidelineData = {said};</script></html>".encode()

    def run_it(self, take=()) -> dict:
        build_data.settle_in()
        for held in (main.OFFENCES, main.GUIDELINE_FACTORS_CACHE):
            held.clear()
        with keep.Report("offences") as told:
            build_data.refresh_offences(told)
        with keep.Report("guidelines") as told:
            build_data.build(told, list(take))
        return self.report("guidelines")

    def all(self) -> dict[str, bytes]:
        return {name: self.data(name) for name in build_data.FILES}

    def alter(self, url: str, was: str, now: str, regex: bool = False) -> None:
        text = self.web.pages[url].decode()
        self.assertTrue(re.search(was, text) if regex else was in text, was)
        self.web.pages[url] = (re.sub(was, now, text) if regex else text.replace(was, now)).encode()

    def test_nothing_new(self):
        self.run_it()
        self.quiet("offences")
        self.assertEqual(self.quiet("guidelines")["found"], "3 are in use.")
        before = self.all()
        self.assertIn(b"TH68010", before["offences.json"])
        self.run_it()
        self.quiet("guidelines")
        self.assertEqual(self.all(), before)

    def test_a_guideline_changed_is_named(self):
        self.run_it()
        self.alter(THEFT, "Previous convictions", "Earlier convictions")
        told = self.run_it()
        self.assertEqual(len(told["changed"]), 1)
        self.assertRegex(told["changed"][0], r"^The guideline “Theft from a shop or stall” has changed, and MagsHelper now shows the new version\.\nWhat changed: .*the aggravating factors")
        self.assertIn(b"Earlier convictions", self.data("guidelines.json"))

    def test_one_that_has_moved_is_kept_as_it_was(self):
        self.run_it()
        before = self.all()
        del self.web.pages[BELTS]
        # One of three is too many to go on with. It is one of 196 there.
        self.assertIn("Nothing was changed", self.run_it()["problems"][0])
        self.assertEqual(self.all(), before)

    def test_half_a_page_and_sentences_lost(self):
        self.run_it()
        before = self.all()
        quarter = pages.read_guidelines

        def of_many(urls, told, take):
            """As though these were among a good many others."""
            return quarter(Many(urls), told, take)

        pages.read_guidelines = of_many
        try:
            whole = self.web.pages[THEFT]
            self.web.pages[THEFT] = whole[: len(whole) // 2]
            self.assertEqual(self.run_it()["problems"], ["Could not update the guideline “theft from a shop or stall”, so MagsHelper still shows the version it had. The reason: only part of the page came."])
            self.assertEqual(self.all(), before)

            # The tables laid out in some way not read here.
            self.web.pages[THEFT] = whole
            self.alter(THEFT, r"<(/?)table", r"<\1section", regex=True)
            told = self.run_it()
            self.assertRegex(told["problems"][0], r"^Could not update the guideline “theft from a shop or stall”.* could not be found in the new page\.$")
            self.assertEqual(told["changed"], [])
            self.assertEqual(self.all(), before)

            # Until a person has looked, and takes it.
            self.assertEqual(self.run_it(take=["theft-from-a-shop-or-stall"])["problems"], [])
            self.assertNotEqual(self.all(), before)
        finally:
            pages.read_guidelines = quarter

    def test_one_a_person_has_taken_is_taken_by_the_server_too(self):
        """The two each have pages of their own, and what was taken goes from one to the other with the code."""
        real = pages.read_guidelines
        pages.read_guidelines = lambda urls, told, take: real(Many(urls), told, take)
        here = {name: getattr(keep, name) for name in ("HELD", "DATA", "REPORTS")}

        def follow() -> None:
            """What took the folders as it was loaded."""
            build_data.OUT = build_data.limits.DATA = keep.DATA
            build_data.INDEX_HELD = keep.held("offence_index.json")
            build_data.check_driving.OFFENCES = os.path.join(keep.DATA, "offences.json")

        def on(name: str) -> None:
            top = os.path.join(TOP, "two", name)
            keep.HELD, keep.DATA, keep.REPORTS = (os.path.join(top, part) for part in ("held", "data", "held/reports"))
            follow()
            if not os.path.exists(top):
                shutil.copytree(here["HELD"], keep.HELD)
                shutil.copytree(here["DATA"], keep.DATA)
            main.CSV_PATH, main.GUIDELINE_MAP_PATH = keep.held("CJS_Codes.csv"), keep.held("guideline_map.json")

        def nothing_told(told: dict) -> None:
            self.assertEqual((told["failed"], told["problems"]), (False, []))

        theft = "theft-from-a-shop-or-stall"
        try:
            for name in ("laptop", "server"):
                on(name)
                nothing_told(self.run_it())
            before = self.all()
            whole = self.web.pages[THEFT]
            self.alter(THEFT, r"<(/?)table", r"<\1section", regex=True)
            told = self.run_it()
            self.assertIn("could not be found in the new page", told["problems"][0])
            self.assertRegex(told["found"], r"^\d are in use\. 1 could not be updated, and was left as it was\.$")
            self.assertEqual(self.all(), before)

            on("laptop")
            self.assertEqual(self.run_it(take=["theft"])["problems"][0], "There is no guideline “theft” to take")
            nothing_told(self.run_it(take=[theft]))
            new = self.all()
            self.assertNotEqual(new, before)

            on("server")
            for name, data in new.items():
                keep.write_bytes(os.path.join(keep.DATA, name), data)
            # What is around the guideline on its page is no matter.
            self.web.pages[THEFT] += b"<!-- served at 04:10 --></html>"
            for _ in range(2):
                nothing_told(self.run_it())
                self.assertEqual(self.all(), new)

            # And what it loses after that is asked about again.
            self.web.pages[THEFT] = whole
            nothing_told(self.run_it())
            self.assertEqual(self.all(), before)
            self.alter(THEFT, r"<(/?)table", r"<\1section", regex=True)
            self.alter(THEFT, "Previous convictions", "Earlier convictions")
            self.assertEqual(len(self.run_it()["problems"]), 1)
            self.assertEqual(self.all(), before)
        finally:
            pages.read_guidelines = real
            for name, folder in here.items():
                setattr(keep, name, folder)
            follow()

    def test_the_councils_list_cut_short(self):
        self.run_it()
        before = self.all()
        self.listed([("/guidelines/theft-from-a-shop-or-stall/", "Theft from a shop or stall", "TH68010")])
        self.assertIn("1 of the 2 offences with a guideline are not in the Council's list", self.run_it()["problems"][0])
        for url in main.GUIDELINE_SOURCES:
            self.web.pages[url] = b"<html>We have a new website</html>"
        self.assertIn("Could not read which guideline goes with which offence", self.run_it()["problems"][0])
        self.assertEqual(self.all(), before)

    def test_a_new_index(self):
        self.run_it()
        self.edition(2, [*self.rows, ["ZZ26001", "A new offence", "", "CE", "Y", "Y", "", "", "N", "N", "3"]])
        self.run_it()
        self.assertEqual(self.report("offences")["changed"], ["A new list of offences has come out, and MagsHelper now uses it: CJS Offence Index: edition 2. Offences added: 1. Offences taken out: 0."])
        self.assertIn(b"ZZ26001", self.data("offences.json"))
        self.run_it()
        self.quiet("offences")

    def test_a_bad_index(self):
        self.run_it()
        before = self.all()
        self.edition(2, self.rows[: len(self.rows) // 2])
        self.run_it()
        self.assertIn("offences held are not in it", self.report("offences")["problems"][0])
        self.edition(3, [["Something", "else"], *self.rows[1:]])
        self.run_it()
        self.assertTrue(self.report("offences")["failed"])
        self.web.pages[build_data.INDEX_PAGE] = b'{"details": {}}'
        self.run_it()
        self.assertEqual(self.report("offences")["problems"], ["the page it is published on is not laid out as it was"])
        self.assertEqual(self.all(), before)

    def test_network_down(self):
        self.run_it()
        before = self.all()
        self.web = no_network
        self.run_it()
        for job in ("offences", "guidelines"):
            self.assertTrue(self.report(job)["failed"])
            self.assertIn("no connection", " ".join(self.report(job)["problems"]))
        self.assertEqual(self.all(), before)

    def test_the_maximum_goes_by_the_figures(self):
        figures = json.loads(self.data("figures.json"))
        figures["fineLevels"]["2"] = 600
        keep.write_json(os.path.join(keep.DATA, "figures.json"), figures)
        self.run_it()
        self.assertIn("£600", json.loads(self.data("guidelines.json"))["offences"]["RT88509"][2])


class Many(list):
    def __len__(self):
        return super().__len__() + 100


class Lost(Night):
    def test_a_table_read_as_another_kind_is_not_lost(self):
        at = {"startingPoint": "26 weeks’ custody", "range": "Band C fine – 1 year’s custody"}
        was = {"grid": {"cells": [[at]]}, "selector": None}
        now = {"grid": None, "selector": {"options": [{"fields": {"Starting point": at["startingPoint"], "Range": at["range"]}}]}}
        self.assertIsNone(pages.lost(was, now))
        self.assertEqual(pages.lost(was, {"grid": None, "selector": None}), "1 of its 1 tables")

    def test_one_table_of_several_is_lost(self):
        table = {"outcome": {"startingPoint": "Band B fine"}}
        self.assertEqual(pages.lost({"variants": [table, table]}, {"variants": [table]}), "1 of its 2 tables")
        self.assertEqual(pages.lost(table, {"outcome": {"text": "Band B fine"}}), "its starting points")

    def test_an_error_is_told_in_words(self):
        self.assertEqual(keep.reason(gone(THEFT)), "the page is no longer there")
        self.assertEqual(keep.reason(urllib.error.URLError("x")), "no connection (x)")
