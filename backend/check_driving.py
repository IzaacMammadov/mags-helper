#!/usr/bin/env python3
"""Checks the list of what Schedule 2 to the Road Traffic Offenders Act 1988 says of each offence
(frontend/src/drivingRules.json), which is kept by hand, against the offences.

    python3 backend/check_driving.py    # says what is wrong, and ends with 1 where anything is

An offence that carries endorsement has a DVLA code, so one with a code that the list leaves out is a new
offence, or one that was missed. Those left out on purpose are named in the list, each with why.
"""

import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import keep  # noqa: E402

# The page has them built into it, so on the server, where only the code here goes, they are put beside this.
RULES = next(
    (p for p in (os.path.join(HERE, "driving_rules.json"),) if os.path.exists(p)),
    os.path.join(HERE, "..", "frontend", "src", "drivingRules.json"),
)
OFFENCES = os.path.join(keep.DATA, "offences.json")


def sense(rule: dict, name: str) -> list[str]:
    """What cannot be right about a rule, whatever the Schedule says."""
    points, least = rule["points"], rule.get("least")
    obligatory = rule["disqualification"] == "obligatory"
    wrong = [
        (rule["disqualification"] not in ("obligatory", "discretionary"), "neither obligatory nor discretionary"),
        (obligatory and (least or 0) < 12, "obligatory, with no least period"),
        (obligatory and points != [3, 11], "obligatory, and not 3 to 11 points"),
        (not obligatory and least is not None, "discretionary, with a least period"),
        (obligatory and bool(rule.get("aiding")), "aiding, and obligatory"),
        (points is None and "test" in rule, "a test, with no endorsement"),
        (points is not None and not 1 <= points[0] <= points[1] <= 11, "points out of order"),
        (points is not None and rule.get("test") not in ("extended", "ordinary"), "no test"),
        (obligatory and rule.get("test") != "extended", "obligatory, and not the extended test"),
    ]
    return [f"{name}: {why}" for bad, why in wrong if bad]


def faults(offences: dict[str, tuple[str, str]], listed: dict) -> list[str]:
    """Of the offences by code, each with its title and DVLA code."""
    found: list[str] = []
    rules: dict[str, str] = {}
    for rule in listed["rules"]:
        found += sense(rule, rule["provision"])
        for code, title in rule["codes"].items():
            if code in rules:
                found.append(f"The offence {code} is in the driving rules twice.")
            rules[code] = title
    for code, title in rules.items():
        if code not in offences:
            found.append(f"The offence {code} ({title}) is no longer in the CJS Offence Index, so its driving rule can be taken out.")
        elif offences[code][0] != title:
            found.append(f"The offence {code} is now called “{offences[code][0]}”. Its driving rule was written when it was called “{title}”. Please check that the rule is still right.")
    for code, (title, dvla) in offences.items():
        # An "NE" code marks an offence which is not endorsed.
        if dvla.strip() and not dvla.strip().upper().startswith("NE") and code not in rules and code not in listed["without"]:
            found.append(f"The offence {code} ({title}) carries points (DVLA code {dvla}), but MagsHelper has no rule for its points and disqualification. Please add one.")
    return found


def check() -> list[str]:
    with open(RULES, encoding="utf-8") as f:
        listed = json.load(f)
    with open(OFFENCES, encoding="utf-8") as f:
        rows = json.load(f)["offences"]
    return faults({row[0]: (row[1], row[6]) for row in rows}, listed)


if __name__ == "__main__":
    told = check()
    print("\n".join(told) or "The driving rules agree with the offences.")
    sys.exit(1 if told else 0)
