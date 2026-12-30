"""The postcodes, and which health body and authority each has: on a small Directory and small lookups."""

import csv
import io
import json
import os
import urllib.parse
import zipfile

import areas
from tests.common import Night, keep, no_network

ICB, LHB = "NHS Somewhere Integrated Care Board", "Cardiff and Vale University Health Board"
OTHER = "NHS Elsewhere Integrated Care Board"
LETTERS = "ABDEFGHJLN"


class Ons:
    """The ONS's service, with a council of its own, a county with one district, and a council in Wales."""

    def __init__(self, title="ONS Postcode Directory (November 2026) for the UK", item="one", crossing=True):
        self.title, self.item, self.crossing = title, item, crossing
        self.fetched: list[str] = []
        self.short = 0

    def rows(self, name: str, query: dict) -> list[dict]:
        small = [
            {"LSOA21CD": "L1", "LAD26CD": "E06000001", "LAD26NM": "Hartlepool", "ICB26CD": "E54000001", "ICB26NM": ICB},
            {"LSOA21CD": "L2", "LAD26CD": "E07000001", "LAD26NM": "Mole Valley", "ICB26CD": "E54000001", "ICB26NM": ICB},
        ]
        if self.crossing:
            small.append({"LSOA21CD": "L3", "LAD26CD": "E07000001", "LAD26NM": "Mole Valley", "ICB26CD": "E54000002", "ICB26NM": OTHER})
        if "SICBL" in name:
            return small
        if "WD26" in name:
            return [{"LSOA21CD": "L2", "LAD26CD": "E07000001", "WD26NM": "Ashtead"}, {"LSOA21CD": "L3", "LAD26CD": "E07000001", "WD26NM": "Dorking"}]
        if "CTY" in name:
            return [{"LAD26CD": "E07000001", "CTY26CD": "E10000030", "CTY26NM": "Surrey"}]
        return [{"UA25CD": "W06000015", "UA25NM": "Cardiff", "LHB25CD": "W11000029", "LHB25NM": LHB}]

    def __call__(self, url: str, **_) -> bytes:
        self.fetched.append(url)
        if self.short:
            # It now and then answers with nothing at all.
            self.short -= 1
            return b'{"results": [], "features": []}'
        query = {k: v[0] for k, v in urllib.parse.parse_qs(urllib.parse.urlparse(url).query).items()}
        if url.startswith(areas.SEARCH):
            q = query["q"]
            if "Postcode Directory" in q:
                found = [{"title": "ONS Postcode Directory (November 2026) User Guide", "id": "guide"}, {"title": self.title, "id": self.item}]
            else:
                name = {"SICBL": "LSOA21_SICBL26_ICB26_LAD26_EN_LU", "WD": "LSOA21_WD26_LAD26_EW_LU", "County": "LAD26_CTY26_EN_LU", "Health": "UA25_LHB25_WA_LU"}
                found = [{"title": n, "url": f"{areas.SERVICES}/{n}/FeatureServer"} for part, n in name.items() if part in q]
            return json.dumps({"results": found}).encode()
        its = self.rows(url.split("/services/")[1].split("/")[0], query)
        return json.dumps({"features": [{"attributes": r} for r in its]}).encode()


def directory(path: str, drop: int = 0, unknown: bool = False) -> None:
    """A hundred postcode areas of ten postcodes: England, but for one in Wales and one in Scotland."""
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for n in range(100 - drop):
            out = io.StringIO()
            sheet = csv.writer(out)
            sheet.writerow(["pcds", "lad26cd", "ctry26cd", "icb26cd", "sicbl26cd", "lat", "long"])
            area = LETTERS[n // 10] + LETTERS[n % 10]
            for i, letter in enumerate(LETTERS):
                its = ["E06000001", "E92000001", "E54000001", "E38000001"]
                if n == 98:
                    its = ["W06000015", "W92000004", "W99999999", "W11000029"]
                if n == 97:
                    its = ["S12000036", "S92000003", "S99999999", "S03000001"]
                if n == 1 and i >= 7:
                    its = ["E07000001", "E92000001", "E54000002", "E38000002"]
                if unknown and n < 60:
                    its = ["E06999999", "E92000001", "E54000001", "E38000001"]
                sheet.writerow([f"{area}1 {i % 3}{letter}{letter}", *its, 51.5 + n / 1000, -0.1 - i / 1000])
            z.writestr(f"Data/multi_csv/ONSPD_{area}.csv", out.getvalue())


class Areas(Night):
    def setUp(self):
        super().setUp()
        self.zip = os.path.join(keep.HELD, "given.zip")
        directory(self.zip)
        # What is held is made by the same hand, from an edition before.
        ons = Ons()
        found, lookups = areas.latest(ons)
        listed, codes = areas.lists(lookups, ons)
        packed, health, social, count = areas.postcodes(self.zip, listed, codes)
        keep.write_bytes(os.path.join(keep.DATA, "postcodes.bin"), packed)
        self.held = {"format": 1, "edition": "November 2026", "source": {"directory": "one", **lookups}, "postcodes": count, **listed, "health": health, "social": social}
        keep.write_json(os.path.join(keep.DATA, "areas.json"), self.held)
        self.before = self.both()

    def both(self):
        return self.data("areas.json"), self.data("postcodes.bin")

    def get(self, _item: str, to: str) -> None:
        with open(self.zip, "rb") as f, open(to, "wb") as t:
            t.write(f.read())

    def run_it(self, fetch, get=None) -> dict:
        with keep.Report("areas") as told:
            areas.bring(told, None, fetch, get or self.get)
        self.assertFalse(os.path.exists(keep.held("onspd.zip")), "the download is not left behind")
        return self.report("areas")

    def test_what_is_made(self):
        its = self.held
        self.assertEqual(its["bodies"], [OTHER, ICB, LHB])
        self.assertEqual(its["postcodes"], 1000)
        self.assertEqual(its["authorities"], ["Cardiff", "Hartlepool", "Surrey"])
        self.assertEqual(its["wards"], {"E07000001": [["Ashtead", [1]], ["Dorking", [0]]]})
        self.assertEqual(its["health"].split("\n")[0], "AA1 01201")
        self.assertIn("AB1 01201 0!00", its["health"])
        # One past the end for a postcode outside England and Wales.
        self.assertIn("NJ1 01203", its["health"])
        self.assertIn("NL1 01202", its["health"])

    def test_nothing_new(self):
        ons = Ons()
        ons.short = 2
        self.run_it(ons, get=self.fail)
        self.assertEqual(self.quiet("areas")["found"], "The list in use is November 2026, with 1,000 postcodes.")
        self.assertEqual(self.both(), self.before)

    def test_a_new_edition(self):
        new = Ons("ONS Postcode Directory (February 2027) for the UK", "two", crossing=False)
        directory(self.zip)
        # The district no longer crosses, and the board it was partly in has gone.
        with self.subTest("a postcode names what the lists do not have"):
            self.assertEqual(self.run_it(new)["problems"], [])
        told = self.report("areas")["changed"]
        self.assertEqual(told, [
            "MagsHelper now uses the February 2027 list of postcodes in place of the November 2026 one. It has 1,000 postcodes, where there were 1,000.",
            f"These health bodies no longer exist, and MagsHelper no longer has them: {OTHER}.",
        ])
        its = json.loads(self.data("areas.json"))
        self.assertEqual((its["edition"], its["source"]["directory"]), ("February 2027", "two"))
        self.run_it(new, get=self.fail)
        self.quiet("areas")

    def refused(self, why: str, fetch=None, get=None) -> None:
        told = self.run_it(fetch or Ons("ONS Postcode Directory (February 2027) for the UK", "two"), get)
        self.assertTrue(told["failed"])
        self.assertIn(why, told["problems"][0])
        self.assertEqual(self.both(), self.before)

    def test_bad_ones(self):
        directory(self.zip, unknown=True)
        self.refused("the postcodes name areas the ONS's lists do not have yet (E06999999)")
        directory(self.zip, drop=5)
        self.refused("the Directory has only 95 postcode areas in it")
        directory(self.zip)
        with open(self.zip, "rb") as f:
            whole = f.read()

        def half(_item, to):
            with open(to, "wb") as f:
                f.write(whole[: len(whole) // 2])
            if not zipfile.is_zipfile(to):
                raise keep.Refused("the Directory came only in part")

        self.refused("came only in part", get=half)
        self.refused("no connection", no_network)
        ons = Ons()
        ons.short = 99
        self.refused("the ONS answered with no results", ons)
        self.refused("the ONS lists no Postcode Directory", Ons("ONS Postcodes, a new name"))
