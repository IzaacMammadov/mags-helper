"""The law watch, and the figures taken from it."""

import datetime
import glob
import json
import os
import re

import figures
import law
from tests.common import BACKEND, Night, Web, keep, no_network, page

SECTION = "ukpga/2020/17/section/224"
LATER = "ukpga/2026/20/section/47"
FINES = "supplementary-information/approach-to-fines/"
XML = {at: f"{law.LEGISLATION}{at}/data.xml" for at in (SECTION, LATER)}

SMALL = {
    "law": {
        "Sentencing Act 2020": {"at": "ukpga/2020/17", "provisions": {"section/224": "the most custody"}},
        "Crime and Policing Act 2026": {"at": "ukpga/2026/20", "provisions": {"section/47": "theft from a shop"}},
    },
    "council": {FINES: {"name": "the approach to fines", "what": "fine bands"}},
}


class Watching(Night):
    def setUp(self):
        super().setUp()
        self.list, self.base = law.LIST, law.BASE
        law.LIST, law.BASE = (os.path.join(keep.HELD, n) for n in ("list.json", "base.json"))
        keep.write_json(law.LIST, SMALL)
        self.web = Web({XML[SECTION]: page("section-224.xml"), XML[LATER]: page("not-in-force.xml"), law.COUNCIL + FINES: page("approach-to-fines.html")})
        read, why = law.read_all(self.web)
        self.assertEqual(why, {})
        keep.write_json(law.BASE, read)

    def tearDown(self):
        law.LIST, law.BASE = self.list, self.base

    def watch(self, fetch=None) -> dict:
        with keep.Report("law") as told:
            law.watch(told, fetch or self.web)
        return self.report("law")

    def alter(self, url: str, was: str, now: str) -> None:
        text = self.web.pages[url].decode()
        self.assertTrue(was in text, was)
        self.web.pages[url] = text.replace(was, now).encode()

    def test_nothing_new(self):
        self.watch()
        self.assertEqual(self.quiet("law")["found"], "3 provisions and pages compared")

    def test_the_day_a_provision_began_to_read_as_it_does(self):
        self.assertRegex(keep.read_json(law.BASE)[SECTION]["since"], r"^20\d\d-\d\d-\d\d$")

    def test_a_figure_changed_is_told_once_and_then_waits(self):
        self.alter(XML[SECTION], ">12 months<", ">6 months<")
        told = self.watch()
        self.assertEqual(len(told["changed"]), 1)
        self.assertIn("Section 224 of the Sentencing Act 2020 has changed (the most custody)", told["changed"][0])
        self.assertRegex(told["changed"][0], r"was: .*12 months.*\n  now: .*6 months")
        told = self.watch()
        self.assertEqual(told["changed"], [])
        self.assertIn("Section 224 of the Sentencing Act 2020", told["waiting"][0])

    def test_coming_into_force(self):
        self.alter(XML[LATER], 'Status="Prospective"', "")
        self.assertEqual(self.watch()["changed"], ["Section 47 of the Crime and Policing Act 2026 is now in force (theft from a shop)"])

    def test_an_amendment_given_a_day(self):
        base = keep.read_json(law.BASE)
        for its in base[SECTION]["coming"].values():
            self.assertIsNone(its["on"])
        keep.write_json(law.BASE, base)
        read = dict(base[SECTION], coming={k: v | {"on": "2027-05-04"} for k, v in base[SECTION]["coming"].items()})
        self.assertEqual(
            law.compare(base[SECTION], read, "Section 224", "custody"),
            ["Paragraph 42 of Schedule 22 of the Sentencing Act 2020 changes Section 224 on 4 May 2027 (custody)"],
        )
        told: list[str] = []
        day = datetime.date
        self.assertEqual(law.soon({SECTION: read}, told, day(2027, 3, 1)), [])
        self.assertEqual(len(law.soon({SECTION: read}, told, day(2027, 4, 25))), 1)
        self.assertEqual(law.soon({SECTION: read}, told, day(2027, 4, 26)), [])
        self.assertEqual(len(law.soon({SECTION: read}, told, day(2027, 5, 4))), 1)
        self.assertEqual(law.soon({SECTION: read}, told, day(2027, 5, 5)), [])

    def test_a_page_moved_or_half_there_is_kept_as_it_was(self):
        self.watch()
        before = keep.read_json(keep.held(law.NOW))
        whole = self.web.pages[law.COUNCIL + FINES]
        self.web.pages[law.COUNCIL + FINES] = whole[: len(whole) // 2]
        told = self.watch()
        self.assertEqual(told["changed"], [])
        self.assertEqual(told["problems"], ["Could not be read (it is not a whole page): the approach to fines"])
        del self.web.pages[law.COUNCIL + FINES]
        self.assertEqual(self.watch()["problems"], ["Could not be read (the page is no longer there): the approach to fines"])
        self.assertEqual(keep.read_json(keep.held(law.NOW)), before)

    def test_half_a_provision(self):
        self.web.pages[XML[SECTION]] = page("section-224.xml")[:-3000]
        self.assertIn("it is not whole", self.watch()["problems"][0])

    def test_network_down(self):
        told = self.watch(no_network)
        self.assertTrue(told["failed"])
        self.assertIn("3 of 3 provisions and pages could not be read (no connection", told["problems"][0])


class TheList(Night):
    """What is listed is what the site rests on."""

    def test_every_link_in_the_page_is_watched(self):
        listed = keep.read_json(law.LIST)
        watched = {f"{its['at']}/{p}" for its in listed["law"].values() for p in its["provisions"]}
        source = {}
        for path in glob.glob(os.path.join(BACKEND, "../frontend/src/**/*.ts*"), recursive=True):
            with open(path, encoding="utf-8") as f:
                source[path] = f.read()
        named = {m[1]: m[2] for text in source.values() for m in re.finditer(r"const ([A-Z][A-Z_\d]*) = [`']([^`']+)[`']", text)}
        missing = set()
        for text in source.values():
            links = [m[1] for m in re.finditer(r"[`'\"]([^`'\"\n]*)[`'\"]", text)]
            # The two short ways the source has of giving a section, or a paragraph of Schedule 9.
            links += [f"{law.LEGISLATION}ukpga/2020/17/section/{m[1]}" for m in re.finditer(r"\bcode\('(\d\w*)'", text)]
            links += [f"{law.LEGISLATION}ukpga/2020/17/schedule/9/paragraph/{m[1]}" for m in re.finditer(r"\bsch9\('(\d+[A-Z]*)", text)]
            for link in links:
                for _ in range(4):
                    link = re.sub(r"\$\{(\w+)\}", lambda m: named.get(m[1], m[0]), link)
                m = re.match(r"https?://www\.legislation\.gov\.uk/((?:ukpga|uksi)/\d+/\d+/[^#?$]*[^#?$/])$", link.split("#")[0])
                if m and not any(m[1] == at or m[1].startswith(at + "/") or at.startswith(m[1] + "/") for at in watched):
                    missing.add(m[1])
        self.assertEqual(missing, set(), "Add these to backend/law.json, then run law.py --accept")

    def test_every_one_has_been_read(self):
        base = keep.read_json(law.BASE)
        self.assertEqual({at for at, *_ in law.watched()} ^ set(base), set(), "Run law.py --accept")


class Figures(Night):
    def setUp(self):
        super().setUp()
        self.ship("figures.json")
        self.before = self.data("figures.json")
        self.texts = keep.read_json(law.BASE)

    def take(self, everything: bool = False) -> dict:
        keep.write_json(keep.held(law.NOW), self.texts)
        with keep.Report("figures") as told:
            figures.take(told, everything)
        return self.report("figures")

    def alter(self, at: str, was: str, now: str) -> None:
        its = self.texts[at]["text"]
        self.assertTrue(any(was in line for line in its), was)
        self.texts[at]["text"] = [line.replace(was, now) for line in its]

    def now(self) -> dict:
        return json.loads(self.data("figures.json"))

    def test_nothing_new(self):
        self.take()
        self.assertEqual(self.quiet("figures")["found"], f"{len(figures.FIGURES)} figures")
        self.assertEqual(self.data("figures.json"), self.before)

    def test_a_new_surcharge_waits_for_a_person(self):
        """It is only for offences committed from the day it starts."""
        self.alter(figures.SURCHARGE, "£114", "£120")
        self.texts[figures.SURCHARGE]["since"] = "2027-06-16"
        line = "The surcharge on a community order is now £120, only where every offence was committed on or after 16 June 2027. The site still uses £114"
        self.assertEqual(self.take()["changed"], [line])
        self.assertEqual(self.data("figures.json"), self.before)
        # Said as news once, and then as something to do.
        told = self.take()
        self.assertEqual((told["changed"], told["waiting"]), ([], [line]))
        # Another after it is news again.
        self.alter(figures.SURCHARGE, "£120", "£125")
        self.assertIn("is now £125", self.take()["changed"][0])
        self.assertEqual(self.data("figures.json"), self.before)
        self.assertEqual(self.take(everything=True)["changed"], ["The surcharge on a community order is now £125, and was £114. The site uses it"])
        self.assertEqual(self.now()["surcharge"]["community"], 125)
        self.take()
        self.assertEqual(self.quiet("figures")["waiting"], [])

    def test_a_new_fine_level_waits_for_a_person(self):
        self.alter(figures.FINES, "£1,000", "£1,500")
        self.assertEqual(self.take()["changed"], ["A level 3 fine is now £1,500, only for offences committed on or after the day it changed. The site still uses £1,000"])
        scale = self.texts[figures.CODE + "section/122"]
        scale["text"] = [f"{line} | £1,500" if line.startswith("| 3 |") else line for line in scale["text"]]
        scale["since"] = "2027-04-01"
        self.assertIn("on or after 1 April 2027. The site still uses £1,000", self.take()["waiting"][0])
        self.assertEqual(self.data("figures.json"), self.before)

    def test_a_new_general_limit_waits_for_a_person(self):
        at = figures.CODE + "section/224"
        self.alter(at, "12 months in the case", "6 months in the case")
        self.texts[at]["since"] = "2027-03-30"
        told = self.take()
        self.assertEqual(told["problems"], [])
        self.assertEqual(
            told["changed"],
            ["The most custody for one either-way offence is now 6 months, only for convictions on or after 30 March 2027. The site still uses 12 months"],
        )
        self.assertEqual(self.data("figures.json"), self.before)

    def test_the_councils_own_are_used_at_once(self):
        self.alter(figures.FINES, "deemed to be £120", "deemed to be £130")
        self.alter(figures.SURCHARGE, "£114", "£120")
        self.assertIn("The weekly income taken for someone on benefits is now £130, and was £120. The site uses it", self.take()["changed"])
        now = self.now()
        self.assertEqual((now["incomes"]["low"], now["surcharge"]["community"]), (130, 114))

    def test_one_out_of_the_way_is_not_believed(self):
        self.alter(figures.SURCHARGE, "£114", "£11400")
        self.assertIn("(it says £11,400). The site still uses £114", self.take()["problems"][0])
        self.assertEqual(self.data("figures.json"), self.before)

    def test_words_altered_are_not_guessed_at(self):
        self.alter(figures.CODE + "section/277", "at least 14 days, but", "not less than 28 days, but")
        self.assertEqual(self.take()["problems"], ["Could not be sure of the least term that can be suspended (the words it is in have changed). The site still uses 14 days"])
        self.assertEqual(self.data("figures.json"), self.before)

    def test_figures_which_make_no_sense_together(self):
        self.alter(figures.SURCHARGE, "£114", "£190")
        self.assertIn("do not make sense together (surcharge)", self.take()["problems"][0])
        self.assertEqual(self.data("figures.json"), self.before)

    def test_what_is_not_in_force_is_not_taken(self):
        at = figures.CODE + "section/277"
        self.texts[at]["text"].append(law.LATER + "a at least 28 days, but")
        self.take()
        self.quiet("figures")

    def test_what_is_built_in_is_what_was_last_read(self):
        """The page has each figure in its own source too, for when the file cannot be had."""
        source = ""
        for name in ("fines.ts", "sentence.ts", "sentencingLaw.ts"):
            with open(os.path.join(BACKEND, "../frontend/src", name), encoding="utf-8") as f:
                source += f.read()
        its = self.now()
        s, days = its["surcharge"], its["leastDays"]
        for said in (
            "{ " + ", ".join(f"{n}: {most}" for n, most in its["fineLevels"].items()) + " }",
            f"assumed({its['incomes']['low']}, {its['incomes']['unknown']})",
            *(f"  {name}: {figure}," for name, figure in s.items()),
            f"LIMIT_MONTHS = {{ summary: {its['limitMonths']['summary']}, eitherWay: {its['limitMonths']['eitherWay']} }}",
            f"MIN_CUSTODY_DAYS = {{ adult: {days['adult']}, youngAdult: {days['youngAdult']} }}",
            f"MIN_SUSPENDED_DAYS = {days['suspended']}",
            f"SSO_BREACH_FINE_MAX = {its['breachFine']}",
            *(f"{b}: {{ start: {x['start']}, min: {x['min']}, max: {x['max']}," for b, x in its["bands"].items()),
        ):
            self.assertIn(said, source)
