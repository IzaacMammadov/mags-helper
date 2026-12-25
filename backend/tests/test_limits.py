"""What is held of each offence's maximum: that it is all in figures, and can be right."""

import json
import os
import unittest

import limits


class Maxima(unittest.TestCase):
    def wrong(self, kind="either_way", **v):
        return limits.wrong_with("TH68010", kind, v)

    def test_what_can_be_right(self):
        self.assertIsNone(self.wrong(months=12, fine="unlimited", indictment=84))
        self.assertIsNone(self.wrong("summary_imprisonable", months=3, fine={"level": 4}, weeks51=True))
        self.assertIsNone(self.wrong("summary_imprisonable", months=1, fine=2500))
        self.assertIsNone(self.wrong("summary_non_imprisonable", months=0, fine={"level": 3}, larger={"level": 5}, ask="goods"))
        self.assertIsNone(self.wrong("indictable", indictment="life"))

    def test_words_are_refused(self):
        self.assertIn("words", self.wrong(months=12, fine="unlimited", maximum="7 years’ custody"))
        self.assertIn("fine", self.wrong(months=12, fine="Level 4 fine (£2,500)"))
        self.assertIn("gives way", self.wrong(months=12, fine=20000, orIfGreater="three times the value of the goods"))

    def test_what_cannot_be_right(self):
        self.assertIn("more than", self.wrong("summary_imprisonable", months=12, fine={"level": 5}))
        self.assertIn("Crown Court", self.wrong(months=12, fine="unlimited", indictment=6))
        self.assertIn("fine", self.wrong(months=12, fine={"level": 6}))
        self.assertIn("larger", self.wrong(months=0, fine={"level": 4}, larger={"level": 3}, ask="goods"))

    def test_nothing_held_is_in_words(self):
        for name in ("maxima.json", "maxima_no_guideline.json"):
            with open(os.path.join(limits.HELD, name), encoding="utf-8") as f:
                for code, v in json.load(f).items():
                    self.assertNotIn("maximum", v, code)


if __name__ == "__main__":
    unittest.main()
