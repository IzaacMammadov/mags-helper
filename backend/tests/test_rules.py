"""Which guideline an offence has: guideline_rules.py, over the whole Offence Index."""

import csv
import os
import unittest
from types import SimpleNamespace

import guideline_rules as rules
from tests.common import BACKEND

NAMES = (
    "Production of a controlled drug / Cultivation of cannabis plant",
    "Supplying or offering to supply a controlled drug/ Possession of a controlled drug with intent to supply it to another",
    "Possession of a controlled drug",
    "Witness intimidation",
    "Individuals: Breach of duty of employer towards employees and non-employees",
    "Sexual activity with a child/ Causing or inciting a child to engage in sexual activity",
    "Paying for the sexual services of a child",
    "Overloading/exceeding axle weight",
    "Overloading/exceeding axle weight – goods vehicle (over 3.5 tonnes)",
    "Tyres defective",
    "Tyres defective – goods vehicle (over 3.5 tonnes)",
    "Speeding (Revised 2017)",
)


class Rules(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(BACKEND, "..", "CJS_Codes.csv"), encoding="cp1252", newline="") as f:
            cls.offences = {
                r["CJS Offence Code"]: SimpleNamespace(
                    code=r["CJS Offence Code"], title=rules.spaced(r["Offence Title"]), legislation=rules.spaced(r["Legislation"])
                )
                for r in csv.DictReader(f)
            }
        cls.entries = {n: {"url": n, "name": n, "magistrates": True} for n in NAMES}

    def chosen(self, code: str, *tagged: str) -> list[str]:
        of = {c: o for c, o in self.offences.items() if c in (code, code[:-1])}
        entries = list(self.entries.values())
        found = rules.choose(of, {code: [self.entries[n] for n in NAMES for t in tagged if n.startswith(t)]}, entries)
        return [e["name"] for e in found.get(code, [])]

    def test_spaces(self):
        self.assertEqual(rules.spaced("Contrary\xa0to section 2 of the Criminal Justice andPublic Order Act1994. "), "Contrary to section 2 of the Criminal Justice and Public Order Act 1994.")
        for code in ("HS74001", "HS74002", "HS74006"):
            self.assertEqual(self.chosen(code), [NAMES[4]], code)
        self.assertEqual(self.chosen("CJ94007"), ["Witness intimidation"])

    def test_a_drug_offence_goes_by_its_section(self):
        for code, name in (("MD71621", NAMES[2]), ("MD71621A", NAMES[2]), ("MD71622", NAMES[0]), ("MD71623", NAMES[0]), ("MD71130", NAMES[1])):
            self.assertEqual(self.chosen(code, "Supplying"), [name], code)

    def test_an_attempt_goes_by_the_rule_for_the_offence(self):
        self.assertEqual(self.chosen("SX03107"), [NAMES[5]])
        self.assertEqual(self.chosen("SX03107A", "Paying"), [NAMES[5]])

    def test_speeding_on_a_motorway_or_past_roadworks(self):
        for code in ("RR84018", "RR84169", "RR84200", "RR84703", "SV77006", "SV77013"):
            self.assertEqual(self.chosen(code), ["Speeding (Revised 2017)"], code)
        # Too slow, and in a horse-drawn vehicle, are not.
        for code in ("RR84127", "RR84128", "RR84005"):
            self.assertEqual(self.chosen(code), [], code)

    def test_the_goods_guideline_is_offered_wherever_the_other_is(self):
        for code in ("RC86955", "RC86956", "RC86957"):
            self.assertEqual(self.chosen(code, "Overloading/exceeding axle weight"), [NAMES[8], NAMES[7]], code)
        # The titles of these are of some other vehicle.
        for code in ("RC86027", "RC86028", "RC86029", "RC86556"):
            self.assertEqual(self.chosen(code, "Tyres"), ["Tyres defective"], code)
