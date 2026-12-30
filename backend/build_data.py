#!/usr/bin/env python3
"""Writes everything the page looks up into files it loads whole, so that nothing
looked up ever leaves the reader's device.

    offences.json    every CJS offence, and which guideline it has
    guidelines.json  every Sentencing Council guideline, read as main.py reads it
    notes.json       what the guidelines say of each aggravating and mitigating factor
    words.json       the words the Council files each guideline under, for the search
    limits.json      what the law fixes for each offence, checked and written by limits.py

Run from anywhere:

    python3 backend/build_data.py               # read everything afresh
    python3 backend/build_data.py --if-older 12 # only where the files are 12 hours old

The offences are from CJS_Codes.csv, the Ministry of Justice's CJS Offence Index. A new edition is
put out every few months, and takes the place of the last one here when it is.

A guideline that cannot be fetched, or that comes back with less in it than there was, is left as it
was (pages.py). So are the index, and the list of which guideline each offence has, where a good part
of either is missing. Each file is replaced in one go, so the page never finds half of one. What was
done, and what could not be, is told in two reports: offences and guidelines (keep.py).
"""

import argparse
import csv
import io
import json
import os
import shutil
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check_driving  # noqa: E402
import keep  # noqa: E402
import limits  # noqa: E402
import main  # noqa: E402
import notification  # noqa: E402
import pages  # noqa: E402
from keep import Refused, Report  # noqa: E402

OUT = keep.DATA
# The page the Offence Index is published on, as gov.uk gives it to programs, and the edition held.
INDEX_PAGE = "https://www.gov.uk/api/content/guidance/criminal-justice-system-data-standards-forum-guidance"
INDEX_HELD = keep.held("offence_index.json")
FILES = ("offences.json", "guidelines.json", "notes.json", "words.json", "limits.json")

ROW = (
    "code", "title", "legislation", "categoryCode", "custodial", "recordable",
    "dvlaCode", "startDate", "blocked", "xhb", "offenceClass",
)  # fmt: skip


def settle_in() -> None:
    """What is held between nights is kept apart from the code on the server. The first time, it is what
    came with the site."""
    if keep.HELD == keep.HERE:
        return
    os.makedirs(keep.HELD, exist_ok=True)
    for name, came in (
        ("CJS_Codes.csv", main.CSV_PATH),
        ("offence_index.json", keep.holding("offence_index.json")),
        ("guideline_map.json", main.GUIDELINE_MAP_PATH),
    ):
        if not os.path.exists(keep.held(name)):
            shutil.copyfile(came, keep.held(name))
    main.CSV_PATH = keep.held("CJS_Codes.csv")
    main.GUIDELINE_MAP_PATH = keep.held("guideline_map.json")


def write(path: str, data) -> None:
    keep.write_json(path, data)
    print(f"  {os.path.basename(path)}: {os.path.getsize(path):,} bytes")


def codes_in(text: str) -> set[str]:
    rows = csv.DictReader(io.StringIO(text))
    missing = [column for column in main.FIELDS if column not in (rows.fieldnames or [])]
    if missing:
        raise ValueError(f"it has no column called {missing[0]}")
    return {code for row in rows if (code := (row["CJS Offence Code"] or "").strip())}


def refresh_offences(told: Report) -> None:
    """Takes the latest Offence Index, where it is not the one held. One that does not look like the
    index, or that is missing a good many of the offences there were, is not taken."""
    held = keep.read_json(INDEX_HELD) or {}
    in_use = "The list in use is the {}."
    told.found = in_use.format(held["title"]) if held.get("title") else ""
    try:
        listed = json.loads(keep.fetch(INDEX_PAGE))["details"]["attachments"]
        latest = next(a for a in listed if a["title"].startswith("CJS Offence Index") and a["url"].endswith(".csv"))
    except (KeyError, StopIteration, ValueError) as e:
        raise Refused("the page it is published on is not laid out as it was") from e
    if held.get("url") == latest["url"]:
        return
    text = keep.fetch(latest["url"], timeout=120).decode("cp1252").replace("\r\n", "\n")
    with open(main.CSV_PATH, encoding="cp1252", newline="") as f:
        before = codes_in(f.read())
    after = codes_in(text)
    if len(before - after) > len(before) / 20:
        raise Refused(f"{len(before - after)} of the {len(before)} offences held are not in it")
    keep.write_bytes(main.CSV_PATH, text.encode("cp1252"))
    write(INDEX_HELD, {"title": latest["title"], "url": latest["url"]})
    told.found = in_use.format(latest["title"])
    new = len(after - before)
    told.change(f"A new list of offences has come out, and MagsHelper now uses it: {latest['title']}. Offences added: {new:,}. Offences taken out: {len(before - after):,}.")


def refresh_guideline_map(told: Report) -> None:
    """Which guideline each offence has, as the Council has it now. The one held is kept where that
    cannot be read, or where a good part of it is missing."""
    held = main.load_json_cache(main.GUIDELINE_MAP_PATH)
    main.GUIDELINE_MAP = held
    try:
        fresh = main.build_guideline_map()
        gone = [code for code in held if code not in fresh]
        if len(gone) > len(held) / 20:
            raise Refused(f"{len(gone)} of the {len(held)} offences with a guideline are not in the Council's list")
    except Exception as e:
        told.problem(f"Could not read which guideline goes with which offence, so that was left as it was. The reason: {keep.reason(e)}.")
        return
    main.GUIDELINE_MAP = fresh
    main.write_json_cache(main.GUIDELINE_MAP_PATH, fresh)
    if not held:
        return
    was, now = ({c["name"] for g in each.values() for c in g.get("choices") or [g]} for each in (held, fresh))
    for name in sorted(now - was):
        told.change(f"The guideline “{name}” is now used for at least one offence. Before, it was used for none.")
    for name in sorted(was - now):
        told.change(f"The guideline “{name}” is no longer used for any offence.")
    moved = [code for code in fresh if code in held and fresh[code]["url"] != held[code]["url"]]
    new = [code for code in fresh if code not in held]
    if (gone or new or moved) and now == was:
        told.change(f"The Sentencing Council has changed which guideline goes with which offence, and MagsHelper now follows it. Offences which now have a guideline: {len(new)}. Offences which no longer have one: {len(gone)}. Offences which now have a different one: {len(moved)}.")


def fine_levels() -> dict[str, str]:
    """What each level comes to, in words, from the figures the page itself goes by (figures.py)."""
    figures = keep.read_json(os.path.join(OUT, "figures.json")) or {}
    levels = {n: f"£{most:,}" for n, most in figures.get("fineLevels", {}).items()}
    return {**main.load_json_cache(main.FINE_LEVELS_PATH), **levels}


def build(told: Report, take: list[str]) -> None:
    main.load_csv()
    main.FINE_LEVELS = fine_levels()
    refresh_guideline_map(told)

    codes = [c for c in main.OFFENCES if c in main.GUIDELINE_MAP]
    # Where the facts and not the charge decide which guideline an offence has, every one it could be.
    each = {c: main.GUIDELINE_MAP[c].get("choices") or [main.GUIDELINE_MAP[c]] for c in codes}
    names = {g["url"]: g["name"] for c in codes for g in each[c]}
    urls = list(dict.fromkeys([main.GENERAL_GUIDELINE, *names]))
    print(f"Reading {len(urls)} guidelines")
    kept, changed = pages.read_guidelines(urls, told, take)

    # One which has yet to take effect gives way, until it does, to any other the offence could have. Where
    # there is no other it is kept, with the day, and the page has nothing to do with it before then.
    for code, could in each.items():
        in_force = [g for g in could if not main.is_to_come(main.fetch_guideline_factors(g["url"]))]
        each[code] = in_force or could

    # Most offences share a guideline with others. What differs between them is the maximum
    # and the points, which turn on the offence as well. Where a guideline has a table of
    # sentences for each form of an offence, it is kept once for each of them.
    own = ("code", "pointsNote", "maximum")
    guidelines: list[dict] = []
    place: dict[str, int] = {}
    by_code: dict[str, list] = {}
    # Where the bench is to say which guideline applies: what each is called, then the same of each.
    choices: dict[str, list[list]] = {}
    read_for: list[tuple[str, str]] = []

    def kept_once(full: dict, code: str, url: str) -> int:
        shared = {k: v for k, v in full.items() if k not in own}
        key = json.dumps(shared)
        if key not in place:
            place[key] = len(guidelines)
            guidelines.append(shared)
            read_for.append((code, url))
        return place[key]

    def placed(code: str, url: str) -> list:
        full = main.get_guideline(code, url).model_dump()
        return [kept_once(full, code, url), full["pointsNote"], full["maximum"]]

    for code in codes:
        found = [[g.get("label", ""), *placed(code, g["url"])] for g in each[code]]
        # The first stands for them all until that is settled.
        by_code[code] = found[0][1:]
        if len(found) > 1:
            choices[code] = found

    # An offence with no guideline of its own goes by the General one, and can be sentenced by one for an
    # analogous offence: each there is, with every table it has, and what the maximum sentence is that it is for.
    general_for = next(c for c in main.OFFENCES if c not in main.GUIDELINE_MAP)
    general_at = kept_once(main.whole_guideline(main.GENERAL_GUIDELINE, "General guideline").model_dump(), general_for, main.GENERAL_GUIDELINE)
    read_by = {url: code for code, could in each.items() for url in (g["url"] for g in could)}
    whole = {url: main.whole_guideline(url, name).model_dump() for url, name in names.items() if url in read_by}
    analogous, unsure = limits.analogous(
        [(kept_once(says, read_by[url], url), says) for url, says in whole.items()],
        {code: at for code, (at, *_) in by_code.items()},
    )

    # The same explanations stand in nearly every guideline, so each is kept once.
    blocks: list[list[dict]] = []
    held: dict[str, int] = {}

    def explained(code: str, url: str | None = None) -> list:
        sides = main.get_factor_notes(code, url).model_dump()
        out = []
        for side in ("aggravating", "mitigating"):
            listed = {}
            for note in sides[side]:
                key = json.dumps(note["blocks"])
                if key not in held:
                    held[key] = len(blocks)
                    blocks.append(note["blocks"])
                listed[note["factor"]] = held[key]
            out.append(listed)
        return out

    notes = [explained(code, url) for code, url in read_for]
    general = explained(general_for)

    kinds: list[dict] = []
    rows = []
    for offence in main.OFFENCES.values():
        kind = offence.classification.model_dump()
        if kind not in kinds:
            kinds.append(kind)
        rows.append([getattr(offence, k) for k in ROW] + [kinds.index(kind)])

    os.makedirs(OUT, exist_ok=True)
    write(os.path.join(OUT, "notes.json"), {"blocks": blocks, "guidelines": notes, "general": general})
    write(os.path.join(OUT, "guidelines.json"), {
        "guidelines": guidelines, "offences": by_code, "choices": choices, "general": general_at, "analogous": analogous,
    })
    write(os.path.join(OUT, "offences.json"), {"kinds": kinds, "offences": rows})
    # Where the Council's index could not be fetched, the words last read are kept.
    if main.GUIDELINE_WORDS:
        write(os.path.join(OUT, "words.json"), main.GUIDELINE_WORDS)
    named = {g["url"]: g["name"] for g in guidelines}
    for url, parts in changed.items():
        told.change(f"The guideline “{named.get(url, 'General guideline')}” has changed, and MagsHelper now shows the new version.\nWhat changed: {', '.join(parts)}.\nRead it: {url}")
    # A rule that no longer fits the page it is for is not applied, and the bench is asked instead.
    for said in main.rules.problems:
        told.problem(said)
    # What is kept by hand, and has yet to say anything of an offence that is new.
    for said in unsure + limits.write([(o.code, o.classification.kind) for o in main.OFFENCES.values()], set(by_code)):
        told.wait(said)
    for said in check_driving.check():
        told.wait(said)
    for code in notification.unplaced(keep.read_json(notification.LISTED) or [], set(main.OFFENCES)):
        told.wait(f"The offence {code} ({main.OFFENCES[code].title}) is not in MagsHelper's list for sexual offences notification. Please check whether it is in Schedule 3 to the Sexual Offences Act 2003, and add it to backend/notification.json.")
    told.found = f"{len(guidelines)} are in use." + (f" {len(kept)} could not be updated, and {'was left as it was' if len(kept) == 1 else 'were left as they were'}." if kept else "")
    print(f"{len(rows)} offences, {len(guidelines)} guidelines, {len(blocks)} explanations; {len(kept)} not taken anew")


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--if-older", type=float, metavar="HOURS", help="do nothing where the files are newer than this")
    args.add_argument("--take", nargs="+", default=[], metavar="GUIDELINE", help="take these as they are now, whatever they have lost")
    given = args.parse_args()
    hours = given.if_older
    if hours is not None and all(main._cache_age(os.path.join(OUT, f)) < hours * 3600 for f in FILES):
        print("The offences and guidelines were read recently.")
    else:
        settle_in()
        with Report("offences") as told:
            refresh_offences(told)
        with Report("guidelines") as told:
            build(told, given.take)
