#!/usr/bin/env python3
"""Writes the offences that bring sexual offences notification into the file the page reads.

notification.json, beside this, is kept by hand: every offence listed in Schedule 3 to the Sexual
Offences Act 2003, with the paragraph it falls in and the condition it is listed on. The page needs
only the codes and the conditions, so that is what frontend/src/notification.json holds, the codes
with the same conditions together.

    python3 backend/notification.py          # write it
    python3 backend/notification.py --check  # only say what is out of step

Either way it names any sexual offence in the Offence Index that is neither listed nor known not to
be, which is one that has been added to the index since the list was last read against the Schedule.
"""

import csv
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
LISTED = os.path.join(HERE, "notification.json")
PAGE = os.path.join(HERE, "..", "frontend", "src", "notification.json")
INDEX = os.path.join(HERE, "..", "CJS_Codes.csv")

# Looked at, and in no paragraph of the Schedule: failing to notify, breach of the orders, brothels,
# and sexual services for sale by those of 16 or 17 or over.
NOT_LISTED = set(
    """
    CJ08005 CJ08006 CJ08007 CJ08008 CJ08009 CJ08010 CJ08011 CJ08012 CJ08015 SX03110 SX03110A SX03111 SX03118
    SX03118C SX03119 SX03119C SX03180 SX03204 SX03205 SX03206 SX03207 SX03212 SX03213 SX03214 SX03215 SX03216
    SX03244 SX03244A SX03245 SX03245A SX03246 SX03247 SX03247A SX03249 SX03250 SX03250C SX03252 SX03253 SX03254
    SX03255 SX56057 SX56063 SX56064 SX56065 SX56067 SX56096 SX56096C SX56097 SX56123
    """.split()
)
# Listed only by what was encouraged or conspired at, which no code says. Left to the bench.
BY_ANOTHER_OFFENCE = "offence"


def grouped(listed: list[dict]) -> list[dict]:
    groups: dict[str, dict] = {}
    for entry in listed:
        if entry["condition"] and BY_ANOTHER_OFFENCE in entry["condition"]:
            continue
        group = {"when": entry["condition"], "young": entry.get("ifUnder18AtOffence")}
        groups.setdefault(json.dumps(group), group | {"codes": []})["codes"].append(entry["code"])
    return [g | {"codes": " ".join(g["codes"])} for g in groups.values()]


def unplaced(listed: list[dict], codes: set[str]) -> list[str]:
    known = {entry["code"] for entry in listed} | NOT_LISTED
    # A 5 after the year is an application, which nobody is convicted of.
    return sorted(c for c in codes - known if re.match(r"(SX|PK|CJ)\d\d[^5]", c) and re.match(r"(SX|PK78|CJ08)", c))


if __name__ == "__main__":
    with open(LISTED, encoding="utf-8") as f:
        listed = json.load(f)
    text = json.dumps(grouped(listed), separators=(",", ":")) + "\n"
    with open(INDEX, encoding="cp1252", newline="") as f:
        wrong = unplaced(listed, {(row["CJS Offence Code"] or "").strip() for row in csv.DictReader(f)})
    for code in wrong:
        print(f"{code} is not in notification.json: see which paragraph of Schedule 3 it falls in, if any")
    if "--check" in sys.argv:
        with open(PAGE, encoding="utf-8") as f:
            if f.read() != text:
                sys.exit("frontend/src/notification.json is out of step: run backend/notification.py")
        sys.exit(1 if wrong else 0)
    with open(PAGE, "w", encoding="utf-8") as f:
        f.write(text)
    print(f"{len(listed)} offences, {len(text):,} bytes")
