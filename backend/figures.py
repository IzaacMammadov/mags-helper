#!/usr/bin/env python3
"""Takes from the law and the Sentencing Council the figures a program can safely take, for the page to
use: the fine levels and bands, the incomes assumed, the surcharge, and the terms a Magistrates' Court
can pass.

The Council's own, the bands and the incomes, are used as soon as they change. Those the law fixes are
not: a new surcharge or fine level is only for offences committed from the day it starts, so for months
most cases still have the old one, and a new general limit is only for convictions from its day. The
email gives the new figure and its day, and the page goes on with the old one until a person has settled
how it is to tell which applies, and takes it with --take.

Each is looked for in the words the law or the Council gives it in, as law.py last read them. One whose
words have been altered is not guessed at, and one that is altogether out of the way is not believed:
the page goes on with the figure it had, and the morning's email says so. The page has every one of
them built in as well (frontend/src/figures.ts), for when this file cannot be had.

    python3 backend/figures.py
    python3 backend/figures.py --take    # use what the law now has
"""

import argparse
import os
import re

import keep
import law
from keep import Refused, Report

OUT = "figures.json"
# The new figures that have been told of and wait for a person.
WAITING = "figures_waiting.json"

FINES = "supplementary-information/approach-to-fines/"
SURCHARGE = "uksi/2012/1696/schedule"
CODE = "ukpga/2020/17/"
MCA = "ukpga/1980/43/"

_NUMBER = r"([\d,]+)"


def _table(text: str, start: str, end: str | None) -> str:
    """The part of a text from one heading to the next. There must be only one of each."""
    if text.count(f"\n{start}\n") != 1:
        raise Refused(f"“{start}” is not where it was")
    after = text.split(f"\n{start}\n")[1]
    return after.split(f"\n{end}\n")[0] if end else after


def surcharge(part: str):
    """Table 2 of the Schedule, which is for an adult."""

    def find(text: str) -> str:
        if re.findall(r"^Table (\d+)$", text, re.M) != ["1", "2", "3"]:
            raise Refused("there are not three tables")
        rows = re.findall(part, _table(text, "Table 2", "Table 3"), re.M)
        if len(set(rows)) != 1:
            raise Refused("the row is not there" if not rows else "there is more than one figure")
        return rows[0]

    return find


def words(pattern: str):
    """A figure in words which appear once in the text, or always with the same figure."""

    def find(text: str) -> str:
        found = set(re.findall(pattern, text, re.M))
        if len(found) != 1:
            raise Refused("the words it is in have changed" if not found else "there is more than one figure")
        return found.pop()

    return find


# What each is, for the email; where it is; the words it is in; and the least and most it could sensibly be.
FIGURES = {
    **{
        f"fineLevels.{n}": (f"a level {n} fine", FINES, words(rf"^\|? ?Level {n}(?:\n| \| ?)£{_NUMBER}$"), low, high)
        for n, low, high in ((1, 100, 2000), (2, 250, 5000), (3, 500, 10000), (4, 1000, 25000))
    },
    **{
        f"bands.{band}.{side}": (
            f"Band {band}, {said}", FINES,
            words(rf"^\|? ?Fine Band {band}(?:\n| \| ?){pattern}"), 10, 1500,
        )
        for band in "ABCDEF"
        for side, said, pattern in (
            ("start", "its starting point", r"(\d+)% of relevant weekly income"),
            ("min", "the bottom of its range", r"\d+% of relevant weekly income(?:\n| \| ?)(\d+) – \d+% of"),
            ("max", "the top of its range", r"\d+% of relevant weekly income(?:\n| \| ?)\d+ – (\d+)% of"),
        )
    },
    "incomes.low": ("the weekly income taken for someone on benefits", FINES, words(rf"relevant weekly income is deemed to be £{_NUMBER}"), 60, 500),
    "incomes.unknown": ("the weekly income taken where there is no information", FINES, words(rf"assumed relevant weekly income of £{_NUMBER}"), 200, 1500),
    "surcharge.conditionalDischarge": ("the surcharge on a conditional discharge", SURCHARGE, surcharge(rf"^\| An order for conditional discharge .*\| £{_NUMBER}$"), 10, 200),
    "surcharge.community": ("the surcharge on a community order", SURCHARGE, surcharge(rf"^\| A community order .*\| £{_NUMBER}$"), 50, 500),
    "surcharge.custodyShort": ("the surcharge on custody of 6 months or less", SURCHARGE, surcharge(rf"^\| A (?:suspended )?sentence of imprisonment.* up to and including 6 months \| £{_NUMBER}$"), 60, 700),
    "surcharge.custodyLong": ("the surcharge on custody of more than 6 months", SURCHARGE, surcharge(rf"^\| A (?:suspended )?sentence of imprisonment.* of more than 6 months(?: and up to and including 24 months)? \| £{_NUMBER}$"), 70, 900),
    "surcharge.finePercent": ("the surcharge on a fine", SURCHARGE, surcharge(rf"^\| A fine \| {_NUMBER} per cent of the value of the fine"), 5, 60),
    "surcharge.fineMost": ("the most the surcharge on a fine can be", SURCHARGE, surcharge(rf"^\| A fine \| .*subject to a maximum of £{_NUMBER}\.$"), 100, 10000),
    "limitMonths.summary": ("the most custody for one summary offence", CODE + "section/224", words(r"^a (\d+) months in the case of a summary offence"), 6, 6),
    "limitMonths.eitherWay": ("the most custody for one either-way offence", CODE + "section/224", words(r"^b (\d+) months in the case of an offence triable either way"), 6, 12),
    "aggregateMonths": ("the most custody in all", MCA + "section/133", words(r"^2 If two or more .*shall not, subject to the following provisions of this section, exceed (\d+) months\.$"), 6, 12),
    "leastDays.adult": ("the least term of imprisonment", MCA + "section/132", words(r"shall not impose imprisonment for less than (\d+) days"), 1, 28),
    "leastDays.youngAdult": ("the least term of detention for under 21s", CODE + "section/263", words(r"^2 The minimum term .* is (\d+) days\.$"), 5, 60),
    "leastDays.suspended": ("the least term that can be suspended", CODE + "section/277", words(r"^a at least (\d+) days, but$"), 1, 60),
    "breachFine": ("the most the fine can be for an offence during a suspended sentence order", CODE + "schedule/16/paragraph/13", words(rf"^c the court may order the offender to pay a fine of an amount not exceeding £{_NUMBER};$"), 500, 25000),
}  # fmt: skip


# Those used as soon as they change. All the rest the law fixes.
COUNCILS = ("bands.", "incomes.")

# Which cases a new one is for.
#   the surcharge       article 3 of S.I. 2020/310 and regulation 3 of S.I. 2022/584, as in each before them
#   a fine level        Section 122(2) of the Sentencing Act 2020
#   the general limit   Paragraph 14A(2) of Schedule 23 to that Act
FOR = {
    "surcharge.": "but only where every offence was committed on or after",
    "fineLevels.": "but only for offences committed on or after",
    "limitMonths.eitherWay": "but only for convictions on or after",
}


def since(name: str, figure: int, texts: dict[str, dict]) -> str | None:
    """The day the law began to have a figure, where that is known. The fine levels are read from the
    Council's page, which gives no day, so theirs is Section 122's once it has the figure too."""
    if not name.startswith("fineLevels."):
        return texts[FIGURES[name][1]].get("since")
    scale = texts.get(CODE + "section/122", {})
    row = re.compile(rf"\| {name[-1]} \|.*\| £{figure:,}\.?")
    return scale.get("since") if any(map(row.fullmatch, scale.get("text", []))) else None


def who_for(name: str, day: str | None) -> str:
    """The end of the line about a new figure: which cases it is for."""
    said_day = keep.said_date(day) if day else "the day it changed"
    for start, cases in FOR.items():
        if name.startswith(start):
            return f"{cases} {said_day}"
    return f"from {said_day}. Please check which cases that is for"


def nested(flat: dict[str, int]) -> dict:
    """{"surcharge.community": 114} -> {"surcharge": {"community": 114}}."""
    out: dict = {}
    for name, figure in flat.items():
        *above, last = name.split(".")
        at = out
        for step in above:
            at = at.setdefault(step, {})
        at[last] = figure
    return out


def flattened(tree: dict, before: str = "") -> dict[str, int]:
    out = {}
    for name, its in tree.items():
        out.update(flattened(its, f"{before}{name}.") if isinstance(its, dict) else {before + name: its})
    return out


def in_order(now: dict[str, int]) -> str | None:
    """Whether the figures make sense beside one another; if not, which do not."""
    rising = [
        [f"fineLevels.{n}" for n in range(1, 5)],
        ["surcharge.conditionalDischarge", "surcharge.community", "surcharge.custodyShort", "surcharge.custodyLong"],
        [f"bands.{b}.start" for b in "ABCDEF"],
        *([f"bands.{b}.min", f"bands.{b}.start", f"bands.{b}.max"] for b in "ABCDEF"),
        ["incomes.low", "incomes.unknown"],
    ]
    for names in rising:
        figures = [now[name] for name in names]
        if figures != sorted(set(figures)):
            return names[0].split(".")[0]
    if not now["limitMonths.eitherWay"] <= now["aggregateMonths"] or now["limitMonths.eitherWay"] not in (6, 12):
        return "limitMonths"
    return None


def said(name: str, figure: int) -> str:
    if name.startswith(("bands", "surcharge.finePercent")):
        return f"{figure}%"
    if "onths" in name:
        return f"{figure} months"
    return f"{figure} days" if name.startswith("leastDays") else f"£{figure:,}"


def take(told: Report, everything: bool = False) -> None:
    """`everything` where a person has said that what the law now has is to be used."""
    path = os.path.join(keep.DATA, OUT)
    held = flattened(keep.read_json(path) or {})
    if not held:
        raise Refused("the figures the page has cannot be read")
    held.pop("read", None)
    texts = {**(keep.read_json(law.BASE) or {}), **(keep.read_json(keep.held(law.NOW)) or {})}
    now = dict(held)
    for name, (what, at, find, low, high) in FIGURES.items():
        try:
            text = "\n" + "\n".join(line for line in texts[at]["text"] if not line.startswith(law.LATER)) + "\n"
            figure = int(find(text).replace(",", ""))
            if not low <= figure <= high:
                raise Refused(f"it says {said(name, figure)}")
            now[name] = figure
        except (KeyError, Refused) as e:
            why = "it has not been read" if isinstance(e, KeyError) else e
            still = said(name, held[name]) if name in held else "what is built in"
            told.problem(f"Could not read {what} from the law or guidance. The reason: {why}. MagsHelper still uses {still}.")
    changed = [name for name in FIGURES if now.get(name) != held.get(name)]
    wrong = in_order(now) if set(FIGURES) <= set(now) else "a figure missing"
    if changed and wrong:
        told.problem(f"Some amounts seem to have changed, but the new ones contradict each other, so none has been used: {', '.join(FIGURES[n][0] for n in changed)}.")
        return
    known = keep.read_json(keep.held(WAITING)) or {}
    waiting = {}
    for name in changed:
        what = FIGURES[name][0]
        line = f"{what[0].upper()}{what[1:]} is now {said(name, now[name])}"
        if everything or name not in held or name.startswith(COUNCILS):
            told.change(f"{line}.{f' It was {said(name, held[name])}.' if name in held else ''} MagsHelper now uses the new figure.")
            continue
        waiting[name] = now[name]
        line += f", {who_for(name, since(name, now[name], texts))}. MagsHelper still uses {said(name, held[name])}, and needs changing by hand."
        (told.wait if known.get(name) == now[name] else told.check)(line)
        now[name] = held[name]
    if waiting != known:
        keep.write_json(keep.held(WAITING), waiting, lines=True)
    if now != held:
        keep.write_json(path, nested(now), lines=True)
    told.found = f"{len(FIGURES)} figures, such as fine levels and the surcharge, were compared with the law and the guidance."


def main() -> None:
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--take", action="store_true", help="use the figures the law now has, which wait for a person")
    everything = args.parse_args().take
    with Report("figures") as told:
        take(told, everything)


if __name__ == "__main__":
    main()
