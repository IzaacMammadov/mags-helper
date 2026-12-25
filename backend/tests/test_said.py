"""What a guideline says outside its boxes and lists: main.py and guideline_rules.py, on a line or two of each page."""

import unittest
from types import SimpleNamespace

from bs4 import BeautifulSoup

import guideline_rules as rules
import main


def soup(html: str) -> BeautifulSoup:
    return BeautifulSoup(html, "html.parser")


def box(title: str, within: str, after: str = "") -> BeautifulSoup:
    return soup(f'<div><div><h3 class="!text-white">{title}</h3></div><div>{within}</div></div>{after}')


class Said(unittest.TestCase):
    def factors(self, page: BeautifulSoup) -> list[list[str]]:
        return [level["factors"] for level in main.parse_factor_sections(page)[0]["levels"]]

    def test_the_first_line_of_a_cell_stands_before_its_paragraphs(self):
        cell = soup("<table><tr><td>Multiply basic fine by 2.5.<p></p><p>Discharge <b>only</b> .</p></td></tr></table>").td
        self.assertEqual(main._cell_points(cell), ["Multiply basic fine by 2.5.", "Discharge only."])

    def test_a_paragraph_over_a_list_is_a_factor(self):
        page = box("Harm", "<h4>Category 3</h4><p>Selling directly to users</p><p>OR</p><ul><li>Cannabis – 6kg</li></ul><p>A note.</p>")
        self.assertEqual(self.factors(page), [["Selling directly to users", "Cannabis – 6kg"]])

    def test_what_leads_in_to_a_list_is_kept_only_where_it_asks_for_more(self):
        page = box("Culpability", "<h4>A</h4><p>Factors in B present <b>AND</b> any of:</p><ul><li>One</li></ul><h4>B</h4><p>Any of:</p><ul><li>Two</li></ul>")
        self.assertEqual(self.factors(page), [["Factors in B present AND any of:", "One"], ["Two"]])

    def test_a_footnote_goes_with_the_line_it_marks_and_its_mark_goes_with_it(self):
        within = "<h4>Category 1</h4><ul><li>Cannabis – 20 plants**</li><li>Ecstasy –200 tablets*</li></ul>"
        noted = box("Harm", within, "<p>**with an assumed yield of 55g per plant</p>")
        self.assertEqual(self.factors(noted), [["Cannabis – 20 plants (assumed yield of 55g per plant)", "Ecstasy –200 tablets"]])

    def test_the_marks_on_factors_go_and_what_folds_out_of_each_is_still_its_own(self):
        fold = "<div><button>Positive character*</button><div><p>What it means.</p></div></div>"
        within = f"<ul><li>Spiked drinks *</li><li>Small quantity*</li><li>{fold}</li></ul>"
        page = box("Factors reducing seriousness", within, "<p>*even where not amounting to special reasons</p>")
        mitigating, notes = main.parse_step_factors(page)[1], main.parse_factor_notes(page, "https://example.org/")
        self.assertEqual(mitigating, ["Spiked drinks (even where not amounting to special reasons)", "Small quantity", "Positive character"])
        self.assertEqual(list(notes["mitigating"]), ["Positive character"])

    def test_a_ban_longer_than_the_table_says(self):
        fields = {"Points/disqualification": "Disqualify 7 – 56 days OR 6 points"}
        selector = {"options": [{"fields": fields}], "table": None}
        page = soup("<p>Where an offender is driving grossly in excess of the speed limit the court should consider a disqualification in excess of 56 days.</p>")
        self.assertTrue(main._longer_ban(page, selector))
        self.assertIn("56 days, or longer if grossly in excess of the speed limit, OR", selector["options"][0]["fields"]["Points/disqualification"])

    def test_the_damage_a_charge_names_settles_its_category(self):
        name, harms = "Aggravated vehicle taking – damage caused to vehicle or other property", ["Category 1", "Category 2", "Category 3"]
        rows = lambda title: rules.rows_for(name, harms, SimpleNamespace(title=title))  # noqa: E731
        self.assertEqual(rows("and vehicle damage under £5000"), [2])
        self.assertEqual(rows("and property damage of £5000 or over"), [0, 1])
        self.assertEqual(rows("and property damage over £5000"), [0, 1])
        self.assertIsNone(rows("and damage"))


if __name__ == "__main__":
    unittest.main()
