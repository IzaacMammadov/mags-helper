#!/usr/bin/env python3
"""Checks that every table on every guideline's page that states sentences is in what was read of it.

    python3 backend/check_guidelines.py          # what is not accounted for, and a count of the rest
    python3 backend/check_guidelines.py --all    # every table, and where it is

It goes through the tables afresh, knowing nothing of how main.py reads them: each is one of the few that
stand on many pages and state no sentence for the offence, or every sentence in it is looked for in the reading.
It ends with an error where a table is neither, or where offences are left with a guideline that gives them no
sentence and is not known to give none."""

import argparse
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import main  # noqa: E402
from bs4 import BeautifulSoup  # noqa: E402

rules = main.rules

# What a table that is no sentence table is, by the words that begin or head it.
OTHERS = (
    ("the levels of fine", r"^level 1\b"),
    ("the bands of fine", r"\bfine band a\b"),
    ("the levels of community order", r"offences only just cross the community order threshold"),
    ("when custody may be suspended", r"factors indicating that it may be appropriate to suspend"),
    ("an uplift", r"sentence uplift|\bconsider a (significantly )?more onerous penalty\b"),
    ("an ancillary order", r"^(may be made by|relevant legislation|nature of the order|offence\b.*mode of trial|content of the order|length of (the )?order|"
     r"notice|requirement or provision|ancillary order|the order|offences\b|relevant offences|test to be applied|vehicles used|availability)"),
    ("what each category is", r"starting point based on|seriousness of harm risked"),
    ("the maximum for each offence", r"effective dates|statutory maxim|^offence \(sexual offences act"),
)
# Words that a table which states sentences has to have.
SENTENCE = re.compile(r"\bcustody\b|community order|\bband [a-f]\b|\bdischarge\b|disqualif|\bpoints\b|activat", re.I)
# Guidelines which give no sentence themselves, but send the court to another.
GIVES_NONE = (
    "Breach offences (other)",
    "Environmental offences (other)",
    "Committing offence with intent to commit a human trafficking offence",
    "Committing an offence with intent to commit a sexual offence",
    "Breach of a Slavery and Trafficking Prevention Order/ Breach of a Slavery and Trafficking Risk Order",
)


def plain(text: str) -> str:
    """Words alone, whatever the spacing, the dashes, the marks and the letters in capitals."""
    # Left out in the reading, put in other words, or put there from under the table.
    text = re.sub(r"\((crown court|plus any additional[^)]*)\)|, plus what is left of the existing disqualification|see note above|, or longer if grossly in excess of the speed limit,", "", text, flags=re.I)
    return re.sub(r"[^a-z0-9£%]+", "", text.lower())


def said(data) -> str:
    if isinstance(data, dict):
        return " ".join(said(k) + " " + said(v) for k, v in data.items())
    if isinstance(data, list):
        return " ".join(said(v) for v in data)
    return f"|{plain(str(data))}|" if data is not None else ""


def sentences(matrix: list[list[str]]) -> list[str]:
    """Each sentence a table states, as it is written: cell by cell, a starting point apart from a range."""
    found = []
    for row in matrix:
        for cell in dict.fromkeys(row):
            for part in re.split(r"starting point\s*:?|category range\s*:?", cell, flags=re.I):
                # Who it is for, or a second thing said in the same breath.
                part = re.sub(r"^\s*(driver|owner-driver|owner-company)\W*:", "", part.strip(), flags=re.I)
                for bit in re.split(r"\band (?:consider )?(?=disqualification)", part):
                    if re.fullmatch(r"(penalty )?(points|disqualification)\W*(points|disqualification)?", bit.strip(), re.I):
                        continue  # the heading of a column
                    if SENTENCE.search(bit) and not re.search(r"offence committed in the course of|owner-company", cell, re.I):
                        found.append(bit)
    return found


def check(url: str, reading: dict, every: bool) -> tuple[int, list[str]]:
    soup = BeautifulSoup(main._fetch(url), "html.parser")
    held = said({k: v for k, v in reading.items() if k in ("grid", "selector", "tables", "outcome", "variants")})
    counted, wrong = 0, []
    for n, table in enumerate(soup.find_all("table"), 1):
        matrix = main._expand_table(table)
        text = " ".join(c for row in matrix for c in row).strip()
        first = " ".join(c for c in (matrix[0] if matrix else []) if c)
        what = next((name for name, words in OTHERS if re.search(words, text if words.startswith("^") else f"{first} {text}", re.I)), "")
        if table.find_parent("li"):
            what = "part of what is said of a factor"
        stated = sentences(matrix)
        if not stated or what:
            if every:
                print(f"    table {n}: {what or 'states no sentence'}: {text[:60]}")
            continue
        counted += 1
        missing = [s for s in stated if plain(s) not in held]
        if missing:
            wrong.append(f"table {n} ({text[:60]}…): {len(missing)} of {len(stated)} sentences not read, as “{missing[0].strip()}”")
        elif every:
            print(f"    table {n}: all {len(stated)} sentences read: {text[:60]}")
    return counted, wrong


def run(every: bool) -> int:
    main.load_csv()
    main.GUIDELINE_MAP = main.build_guideline_map()
    used: dict[str, list[str]] = {}
    for code, own in main.GUIDELINE_MAP.items():
        for g in own.get("choices") or [own]:
            used.setdefault(g["url"], []).append(code)
    names = {g["url"]: g["name"] for own in main.GUIDELINE_MAP.values() for g in own.get("choices") or [own]}

    tables = faults = 0
    for url, codes in sorted(used.items(), key=lambda x: names[x[0]]):
        reading = main.fetch_guideline_factors(url)
        if every:
            print(f"{names[url]} ({len(codes)} offences)")
        counted, wrong = check(url, reading, every)
        tables += counted
        # Which of its tables offences come to.
        reached = set()
        for code in codes:
            own = main.get_guideline(code, url)
            for kind in ("grid", "selector", "outcome"):
                reached.add(json.dumps(getattr(own, kind) and getattr(own, kind).model_dump(), sort_keys=True)) if getattr(own, kind) else None
            reached |= {v.title for v in own.variants}
        if not reached and names[url] not in GIVES_NONE:
            wrong.append(f"gives no sentence for any of its {len(codes)} offences, as {codes[0]}")
        for fault in wrong:
            print(f"{'  ' if every else ''}! {names[url]}: {fault}")
        faults += len(wrong)
    for fault in rules.problems:
        print(f"! {fault}")
    faults += len(rules.problems)
    print(f"{len(used)} guidelines, {tables} tables which state sentences, {faults} not accounted for")
    return 1 if faults else 0


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--all", action="store_true", help="say where every table is")
    sys.exit(run(args.parse_args().all))
