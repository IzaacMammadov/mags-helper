#!/usr/bin/env python3
"""Writes everything the page looks up into files it loads whole, so that nothing
looked up ever leaves the reader's device.

    offences.json    every CJS offence, and which guideline it has
    guidelines.json  every Sentencing Council guideline, read as main.py reads it
    notes.json       what the guidelines say of each aggravating and mitigating factor

Run from anywhere:

    python3 backend/build_data.py               # read everything afresh
    python3 backend/build_data.py --if-older 12 # only where the files are 12 hours old

The offences are from CJS_Codes.csv, the Ministry of Justice's CJS Offence Index. A new edition is
put out every few months, and takes the place of the last one here when it is.

A guideline that cannot be fetched, or that comes back with nothing in it where there was
something before, keeps what was last read of it. Each file is replaced in one go, so the
page never finds half of one.
"""

import argparse
import csv
import io
import json
import os
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import main  # noqa: E402

OUT = os.path.join(main.HERE, "..", "frontend", "public", "data")
# What was last read of each guideline, for when one cannot be read again.
LAST_READ = os.path.join(main.HERE, "guidelines_read.json")
# The page the Offence Index is published on, as gov.uk gives it to programs, and the edition held.
INDEX_PAGE = "https://www.gov.uk/api/content/guidance/criminal-justice-system-data-standards-forum-guidance"
INDEX_HELD = os.path.join(main.HERE, "offence_index.json")
FILES = ("offences.json", "guidelines.json", "notes.json")

ROW = (
    "code", "title", "legislation", "categoryCode", "custodial", "recordable",
    "dvlaCode", "startDate", "blocked", "xhb", "offenceClass",
)  # fmt: skip


def write(path: str, data) -> None:
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, path)
    print(f"  {os.path.basename(path)}: {os.path.getsize(path):,} bytes")


def codes_in(text: str) -> set[str]:
    rows = csv.DictReader(io.StringIO(text))
    missing = [column for column in main.FIELDS if column not in (rows.fieldnames or [])]
    if missing:
        raise ValueError(f"it has no column called {missing[0]}")
    return {code for row in rows if (code := (row["CJS Offence Code"] or "").strip())}


def refresh_offences() -> None:
    """Takes the latest Offence Index, where it is not the one held. One that does not look like the
    index, or that is missing a good many of the offences there were, is not taken."""
    try:
        listed = json.loads(main._fetch(INDEX_PAGE))["details"]["attachments"]
        latest = next(a for a in listed if a["title"].startswith("CJS Offence Index") and a["url"].endswith(".csv"))
        if main.load_json_cache(INDEX_HELD).get("url") == latest["url"]:
            print(f"{latest['title']} is the latest, and is held")
            return
        with urllib.request.urlopen(latest["url"], timeout=60) as sent:
            text = sent.read().decode("cp1252").replace("\r\n", "\n")
        with open(main.CSV_PATH, encoding="cp1252", newline="") as f:
            before = codes_in(f.read())
        after = codes_in(text)
        if len(before - after) > len(before) / 20:
            raise ValueError(f"{len(before - after)} of the {len(before)} offences held are not in it")
        with open(main.CSV_PATH + ".tmp", "w", encoding="cp1252", newline="") as f:
            f.write(text)
        os.replace(main.CSV_PATH + ".tmp", main.CSV_PATH)
        write(INDEX_HELD, {"title": latest["title"], "url": latest["url"]})
        print(f"{latest['title']} taken: {len(after - before)} offences new, {len(before - after)} gone")
    except Exception as e:
        print(f"The Offence Index was left as it is ({type(e).__name__}: {e})")


def says_something(data: dict) -> bool:
    return any(data[k] for k in ("sections", "grid", "selector", "tables", "outcome", "aggravating"))


def read_guidelines(urls: list[str], last: dict[str, dict]) -> list[str]:
    """Reads each guideline into main.py's own store. Returns those kept as last read."""
    why: dict[str, str] = {}

    def read(url: str) -> None:
        try:
            data = main.fetch_guideline_factors(url)
        except Exception as e:
            why[url] = f"{type(e).__name__}: {e}"
            return
        old = last.get(url)
        if old and says_something(old) and not says_something(data):
            main.GUIDELINE_FACTORS_CACHE.pop(url)
            why[url] = "nothing was found in it"
        else:
            why.pop(url, None)

    # Four at a time. What fails is tried twice more, once all the rest have been read.
    left = urls
    for _ in range(3):
        with ThreadPoolExecutor(4) as pool:
            list(pool.map(read, left))
        left = list(why)
        if not left:
            break
    for url in left:
        if url not in last:
            sys.exit(f"{url} could not be read ({why[url]}) and never has been. Nothing was changed.")
        main.GUIDELINE_FACTORS_CACHE[url] = last[url]
        print(f"  kept as last read: {url} ({why[url]})")
    return left


def build() -> None:
    refresh_offences()
    main.load_csv()
    main.GUIDELINE_MAP = main.load_json_cache(main.GUIDELINE_MAP_PATH)
    main.FINE_LEVELS = main.load_json_cache(main.FINE_LEVELS_PATH)
    main.refresh_guideline_map()
    main.refresh_fine_levels()

    codes = [c for c in main.OFFENCES if c in main.GUIDELINE_MAP]
    urls = list(dict.fromkeys([main.GENERAL_GUIDELINE] + [main.GUIDELINE_MAP[c]["url"] for c in codes]))
    print(f"Reading {len(urls)} guidelines")
    kept = read_guidelines(urls, main.load_json_cache(LAST_READ))
    if len(kept) > len(urls) / 4:
        sys.exit(f"{len(kept)} of {len(urls)} guidelines could not be read. Nothing was changed.")

    # Most offences share a guideline with others. What differs between them is the maximum
    # and the points, which turn on the offence as well.
    own = ("code", "pointsNote", "maximum")
    guidelines: list[dict] = []
    place: dict[str, int] = {}
    by_code: dict[str, list] = {}
    for code in codes:
        full = main.get_guideline(code).model_dump()
        shared = {k: v for k, v in full.items() if k not in own}
        key = json.dumps([shared["url"], shared["name"]])
        if key not in place:
            place[key] = len(guidelines)
            guidelines.append(shared)
        elif guidelines[place[key]] != shared:
            sys.exit(f"{code} does not have the same guideline as others at {shared['url']}")
        by_code[code] = [place[key], full["pointsNote"], full["maximum"]]

    # The same explanations stand in nearly every guideline, so each is kept once.
    blocks: list[list[dict]] = []
    held: dict[str, int] = {}

    def explained(code: str) -> list:
        sides = main.get_factor_notes(code).model_dump()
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

    first = {}
    for code, (at, _points, _maximum) in by_code.items():
        first.setdefault(at, code)
    notes = [explained(first[at]) for at in range(len(guidelines))]
    # An offence with no guideline of its own goes by the General one.
    general = explained(next(c for c in main.OFFENCES if c not in main.GUIDELINE_MAP))

    kinds: list[dict] = []
    rows = []
    for offence in main.OFFENCES.values():
        kind = offence.classification.model_dump()
        if kind not in kinds:
            kinds.append(kind)
        rows.append([getattr(offence, k) for k in ROW] + [kinds.index(kind)])

    os.makedirs(OUT, exist_ok=True)
    write(LAST_READ, main.GUIDELINE_FACTORS_CACHE)
    write(os.path.join(OUT, "notes.json"), {"blocks": blocks, "guidelines": notes, "general": general})
    write(os.path.join(OUT, "guidelines.json"), {"guidelines": guidelines, "offences": by_code})
    write(os.path.join(OUT, "offences.json"), {"kinds": kinds, "offences": rows})
    print(f"{len(rows)} offences, {len(guidelines)} guidelines, {len(blocks)} explanations; {len(kept)} kept as last read")


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--if-older", type=float, metavar="HOURS", help="do nothing where the files are newer than this")
    hours = args.parse_args().if_older
    if hours is not None and all(main._cache_age(os.path.join(OUT, f)) < hours * 3600 for f in FILES):
        print("The offences and guidelines were read recently.")
    else:
        build()
