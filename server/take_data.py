"""Puts the code and data that came with a new version of the site where the server keeps its own.

    take_data.py READY LIVE HELD [--all]

READY is what build.sh made ready, LIVE is where the code that reads the data is and the data it
writes, and HELD is what that code holds between nights.

The code is always the new one. The data here is brought up to date each night, so it is newer than
what came, as a rule, and is left alone. But a file that was changed in the repository since the last
version was put there for a reason, a new layout or a list put right, and takes the place of the one
here. The exception is a later edition of the same layout, which is kept. Files made together are taken
together. And where new police stations come, those whose opening times are read here each night keep the
times they have here, which are later than any that came. With --all everything that came is taken.
"""

import datetime
import hashlib
import json
import os
import shutil
import sys

SETS = [
    ("offences.json", "guidelines.json", "notes.json", "words.json", "limits.json"),
    ("postcodes.bin", "areas.json"),
    ("figures.json",),
    ("bank_holidays.json",),
    ("stations.json",),
]
# What the jobs start from. The one held gives way where a new one comes.
STARTS = ("CJS_Codes.csv", "offence_index.json", "guideline_map.json", "courts_read.json")


def digest(path: str) -> str | None:
    try:
        with open(path, "rb") as f:
            return hashlib.file_digest(f, "sha256").hexdigest()
    except FileNotFoundError:
        return None


def edition(path: str) -> tuple[int, datetime.date] | None:
    """The layout of a file, and the edition it is of, where it says."""
    if not path.endswith(".json"):
        return None
    try:
        with open(path, encoding="utf-8") as f:
            its = json.load(f)
        if "taken" in its:
            return its["format"], datetime.date.fromisoformat(its["taken"])
        return its["format"], datetime.datetime.strptime(its["edition"], "%B %Y").date()
    except (OSError, ValueError, KeyError, TypeError):
        return None


def put(source: str, to: str, instead: bytes | None = None) -> None:
    """`instead` where something else is to be written there."""
    if instead is None:
        shutil.copyfile(source, to + ".tmp")
    else:
        with open(to + ".tmp", "wb") as f:
            f.write(instead)
    os.replace(to + ".tmp", to)


def with_own_times(came: str, here: str) -> bytes | None:
    """The police stations that came, with the opening times held here of those read here each night, which
    are the ones that say where they are read from. None where those here are laid out in another way."""
    try:
        with open(came, encoding="utf-8") as new, open(here, encoding="utf-8") as old:
            theirs, ours = json.load(new), json.load(old)
        if theirs["format"] != ours["format"]:
            return None
        own = {s["from"]: s for s in ours["stations"] if s.get("from")}
        for s in theirs["stations"]:
            if held := own.get(s.get("from")):
                # Whether it is shut, and times that have yet to stand long enough to be used, go with them.
                for part in ("hours", "shut", "new"):
                    s.pop(part, None)
                    if part in held:
                        s[part] = held[part]
                # How a person has read times which are not a plain week.
                if held["hours"] in ours["read"]:
                    theirs["read"].setdefault(held["hours"], ours["read"][held["hours"]])
    except (OSError, ValueError, KeyError, TypeError):
        return None
    return json.dumps(theirs, ensure_ascii=False, separators=(",", ":")).encode()


def take(ready: str, live: str, held: str, everything: bool = False) -> None:
    came, here = (os.path.join(top, "frontend/public/data") for top in (os.path.join(ready, "live"), live))
    os.makedirs(here, exist_ok=True)
    os.makedirs(held, exist_ok=True)
    record = os.path.join(held, "shipped.json")
    try:
        with open(record, encoding="utf-8") as f:
            shipped = json.load(f)
    except (FileNotFoundError, ValueError):
        shipped = {}

    # The code, and what it starts from.
    for old in ("backend.new", "backend.old"):
        shutil.rmtree(os.path.join(live, old), ignore_errors=True)
    shutil.copytree(os.path.join(ready, "live/backend"), os.path.join(live, "backend.new"))
    if os.path.exists(os.path.join(live, "backend")):
        os.rename(os.path.join(live, "backend"), os.path.join(live, "backend.old"))
    os.rename(os.path.join(live, "backend.new"), os.path.join(live, "backend"))
    shutil.rmtree(os.path.join(live, "backend.old"), ignore_errors=True)
    put(os.path.join(ready, "live/CJS_Codes.csv"), os.path.join(live, "CJS_Codes.csv"))
    now = {}
    for name in STARTS:
        now[name] = digest(os.path.join(ready, "live", name if name.endswith(".csv") else f"backend/{name}"))
        if (everything or now[name] != shipped.get(name)) and os.path.exists(os.path.join(held, name)):
            os.remove(os.path.join(held, name))

    for files in SETS:
        fresh = {name: digest(os.path.join(came, name)) for name in files}
        now |= fresh
        missing = any(not os.path.exists(os.path.join(here, name)) for name in files)
        changed = any(fresh[name] != shipped.get(name) for name in files)
        later = any(
            (ours := edition(os.path.join(here, name))) and (theirs := edition(os.path.join(came, name)))
            and ours[0] == theirs[0] and ours[1] > theirs[1]
            for name in files
        )  # fmt: skip
        if everything or missing or (changed and not later):
            own = with_own_times(os.path.join(came, "stations.json"), os.path.join(here, "stations.json")) if files == ("stations.json",) and not everything else None
            for name in files:
                put(os.path.join(came, name), os.path.join(here, name), own)
            print(f"Taken: {', '.join(files)}{', but for the opening times read here' if own else ''}")
        elif changed:
            print(f"Kept, being of a later edition: {', '.join(files)}")
    # A file of a kind this does not know of is taken where there is none.
    for name in sorted(set(os.listdir(came)) - {name for files in SETS for name in files}):
        now[name] = digest(os.path.join(came, name))
        if everything or now[name] != shipped.get(name) or not os.path.exists(os.path.join(here, name)):
            put(os.path.join(came, name), os.path.join(here, name))
            print(f"Taken: {name}")
    with open(record + ".tmp", "w", encoding="utf-8") as f:
        json.dump(now, f, indent=1)
    os.replace(record + ".tmp", record)


if __name__ == "__main__":
    take(*sys.argv[1:4], everything="--all" in sys.argv[4:])
