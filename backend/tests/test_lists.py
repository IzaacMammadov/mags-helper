"""Bank holidays, police stations and Crown Courts."""

import datetime
import json
import os
import re

import lists
from tests.common import Night, Web, keep, no_network, page

BATH = lists.AVON + "bath-police-station"


def forces(held: list[dict]) -> dict[str, bytes]:
    """The two police pages, laid out as they are, with the times held. Not copies of theirs."""
    apart = re.compile(rf"; (?=(?:{'|'.join(lists.DAYS)})\b)")
    rows = "".join(f"<tr><td>{s['from'][9:]}</td><td>{apart.sub(' ', s['hours'])}</td></tr>" for s in held if s.get("from", "").startswith("scotland "))
    week = "".join(f"<tr><td>Day {day}</td><td>Times {'09:00 - 17:00' if n < 3 else 'Closed'}</td></tr>" for n, day in enumerate(lists.DAYS))
    bath = f"<html><main><h1>Bath Police Station</h1><table>{week}</table></main></html>"
    return {lists.SCOTLAND: f"<html><main><table>{rows}</table></main></html>".encode(), BATH: bath.encode()}


class Holidays(Night):
    def setUp(self):
        super().setUp()
        self.ship("bank_holidays.json")
        self.before = self.data("bank_holidays.json")
        self.web = Web({lists.HOLIDAYS: page("bank-holidays.json")})

    def run_it(self, fetch=None) -> dict:
        with keep.Report("holidays") as told:
            lists.holidays(told, fetch or self.web)
        return self.report("holidays")

    def events(self) -> list:
        return json.loads(self.web.pages[lists.HOLIDAYS])["england-and-wales"]["events"]

    def put(self, events: list) -> None:
        self.web.pages[lists.HOLIDAYS] = json.dumps({"england-and-wales": {"events": events}}).encode()

    def test_nothing_new(self):
        self.run_it()
        self.quiet("holidays")
        self.assertEqual(self.data("bank_holidays.json"), self.before)

    def test_one_proclaimed(self):
        year = datetime.date.today().year
        self.put([*self.events(), {"title": "Bank holiday for the final", "date": f"{year}-07-21"}])
        self.assertEqual(self.run_it()["changed"], [f"21 July {year} (Bank holiday for the final) is now a bank holiday. MagsHelper has been updated."])
        self.assertIn(f"{year}-07-21", json.loads(self.data("bank_holidays.json"))[str(year)])

    def test_bad_ones(self):
        year = str(datetime.date.today().year)
        whole = self.web.pages[lists.HOLIDAYS]
        for bad in (whole[:400], b"<html>Sorry</html>", b'{"england-and-wales": []}'):
            self.web.pages[lists.HOLIDAYS] = bad
            self.assertTrue(self.run_it()["failed"])
        self.web.pages[lists.HOLIDAYS] = whole
        self.put([e for e in self.events() if not e["date"].startswith(f"{year}-0")])
        self.assertIn("in full", self.run_it()["problems"][0])
        self.assertTrue(self.run_it(no_network)["failed"])
        self.assertEqual(self.data("bank_holidays.json"), self.before)


class Stations(Night):
    today = datetime.date(2026, 12, 25)

    def setUp(self):
        super().setUp()
        self.ship("stations.json")
        held = json.loads(self.data("stations.json"))
        # One of Avon and Somerset's, for the rest of them are read alike.
        held["stations"] = [s for s in held["stations"] if not s.get("from", "").startswith(lists.AVON) or s["from"] == BATH]
        self.web = Web(forces(held["stations"]))
        for s in held["stations"]:
            if s.get("from") == BATH:
                s["hours"] = lists.avon(self.web.pages[BATH])
        keep.write_json(os.path.join(keep.DATA, "stations.json"), held)
        self.before = self.data("stations.json")

    def run_it(self, fetch=None, today=None) -> dict:
        with keep.Report("stations") as told:
            lists.stations(told, fetch or self.web, today or self.today)
        return self.report("stations")

    def bath(self) -> dict:
        return next(s for s in json.loads(self.data("stations.json"))["stations"] if s.get("from") == BATH)

    def test_nothing_new(self):
        self.run_it()
        self.quiet("stations")
        self.assertEqual(self.data("stations.json"), self.before)

    def test_new_times(self):
        text = self.web.pages[BATH].decode()
        self.assertIn("09:00", text)
        usual = self.bath()["hours"]
        self.web.pages[BATH] = text.replace("09:00", "10:30").encode()
        day = lambda n: self.today + datetime.timedelta(n)  # noqa: E731
        for n in (0, 7, 13):
            told = self.run_it(today=day(n))
            self.assertIn("1 of them has different opening times on the police website", told["found"])
            self.assertEqual(self.bath()["hours"], usual)
        told = [line for line in self.run_it(today=day(14))["changed"] if line.startswith("Bath")]
        self.assertRegex(told[0], r"^Bath Police Station has new opening times\. MagsHelper now shows them\.\nBefore: .*9am.*\nNow: .*10:30am")
        self.assertTrue(self.bath()["hours"].startswith("Monday to Wednesday: 10:30am to 5pm"))
        self.assertNotIn("new", self.bath())

    def test_the_hours_of_one_week_are_not_the_usual_ones(self):
        usual, text = self.bath()["hours"], self.web.pages[BATH]
        self.web.pages[BATH] = text.replace(b"17:00", b"16:00")
        self.run_it()
        self.web.pages[BATH] = text
        self.run_it(today=self.today + datetime.timedelta(5))
        self.assertEqual(self.bath()["hours"], usual)
        self.assertEqual(self.data("stations.json"), self.before)

    def test_one_that_shuts(self):
        self.web.pages[BATH] = b"<html><main><h1>Bath Police Station (closed)</h1></main></html>"
        told = self.run_it()["changed"]
        self.assertEqual(len(told), 1)
        self.assertTrue(told[0].startswith("Bath Police Station is now closed to the public. MagsHelper now shows it as closed.\nBefore: "))
        self.assertTrue(self.bath()["shut"])

    def test_what_is_said_of_new_times(self):
        """The police put off the day a counter opens again."""
        was, now = (f"Temporary closure: it will re-open on {day} January" for day in ("Thursday, 14", "Saturday, 16"))
        self.assertRegex(lists.new_times("Banchory", was, now, True, True), r"^Banchory is still closed to the public.*\nBefore: .*Thursday, 14.*\nNow: .*Saturday, 16")
        self.assertIn("is open to the public again", lists.new_times("Banchory", was, "9am to 5pm", True, False))
        self.assertTrue(lists.new_times("Banchory", "", "9am to 5pm", False, False).endswith("\nNow: 9am to 5pm"))

    def test_a_page_moved_half_there_or_laid_out_anew(self):
        half = self.web.pages[lists.SCOTLAND]
        for bad in ({}, {BATH: b"<html><main><h1>Bath</h1></main></html>", lists.SCOTLAND: half[: len(half) // 4]}):
            told = self.run_it(Web(bad))
            self.assertEqual(len(told["problems"]), 2)
            self.assertEqual(self.data("stations.json"), self.before)
        self.assertEqual(len(self.run_it(no_network)["problems"]), 2)
        self.assertEqual(self.data("stations.json"), self.before)

    def test_weeks_gone_by_are_taken_off(self):
        told = self.run_it(today=datetime.date(2027, 1, 4))
        self.assertEqual(len(told["changed"]), 1)
        self.assertRegex(told["changed"][0], "^These police stations had only given opening times for weeks which are now over")
        now = {s["name"]: s["hours"] for s in json.loads(self.data("stations.json"))["stations"]}
        for name in told["changed"][0].removesuffix(".").split(": ")[1].split(", "):
            self.assertEqual(now[name], "")
        # And said once.
        self.assertEqual(self.run_it(today=datetime.date(2027, 1, 5))["changed"], [])

    def test_the_rest_are_for_a_person(self):
        self.assertEqual(self.run_it()["waiting"], [])
        self.assertIn("last done on 23 December 2026", self.run_it(today=datetime.date(2027, 3, 1))["waiting"][-1])


class Courts(Night):
    def setUp(self):
        super().setUp()
        names = {f"place-{i}": f"Place {i} Magistrates’ Court" for i in range(220)} | {f"town-{i}": f"Town {i} Crown Court" for i in range(20)}
        self.web = Web({})
        for word in ("court", "centre", "house", "trial", "crown", "hall", "building"):
            self.web.pages[f"{lists.COURTS}/search-by-name?search={word}"] = "".join(f'<a href="/courts/{s}">{n}</a>' for s, n in names.items()).encode()
        for slug, name in names.items():
            self.web.pages[f"{lists.COURTS}/courts/{slug}"] = f"<main><h1>{name}</h1></main>".encode()
        self.web.pages[f"{lists.COURTS}/courts/place-7"] = b"<main>Crown court code 417</main>"
        keep.write_json(keep.held("courts_read.json"), {f"town-{i}": f"Town {i} Crown Court" for i in range(20)} | {"place-7": "Place 7 Magistrates’ Court"})

    def run_it(self, fetch=None) -> dict:
        with keep.Report("courts") as told:
            lists.courts(told, fetch or self.web)
        return self.report("courts")

    def test_nothing_new(self):
        self.run_it()
        self.assertEqual(self.quiet("courts")["found"], "HMCTS lists 21.")

    def test_one_new_and_one_gone(self):
        self.web.pages[f"{lists.COURTS}/courts/place-9"] = b"<main>Crown court code 500</main>"
        self.web.pages[f"{lists.COURTS}/courts/place-7"] = b"<main>Closed</main>"
        told = self.run_it()["look"]
        self.assertEqual([re.sub(" a Crown.*", "", line) for line in told], ["HMCTS now lists", "HMCTS no longer lists"])
        self.assertEqual(self.run_it()["look"], [])

    def test_a_list_cut_short(self):
        before = keep.read_json(keep.held("courts_read.json"))
        for word in ("court", "centre", "house", "trial", "crown", "hall", "building"):
            self.web.pages[f"{lists.COURTS}/search-by-name?search={word}"] = b'<a href="/courts/town-1">Town 1 Crown Court</a>'
        self.assertIn("lists only 1 courts", self.run_it()["problems"][0])
        self.assertTrue(self.run_it(no_network)["failed"])
        self.assertEqual(keep.read_json(keep.held("courts_read.json")), before)
