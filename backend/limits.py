#!/usr/bin/env python3
"""Writes limits.json: what the law fixes for each offence beyond what the Offence Index says of it.
The most a Magistrates' Court can impose, the offences with a minimum sentence, those an extended
sentence is open for, those it cannot conditionally discharge, and those the Index classes wrongly.

It is all kept by hand in limits/, by CJS code, and nothing in it is read out of the wording of a guideline. What cannot be right is refused
and the file is left as it was; what a person should look at is printed.

    maxima.json               offences with a guideline: read one by one
    maxima_no_guideline.json  offences without one: read one by one, or from the Ministry of Justice's
                              hmpps-manage-offences-api (its notice is in frontend/public/licences.txt)
    minimum.json              Sections 311 to 315 of the Sentencing Act 2020
    specified.json            Schedule 18 of that Act, so far as it is triable either way
    schedule14.json           Schedule 14 of it
    rules.json                the rest, each with its provision
    analogous.json            each guideline, by its address, as one for an analogous offence: what it is
                              called, and the longest term of the offence it is for, on indictment where
                              that is triable either way; for one with a table for each form of the offence,
                              of each table. null for one that is not for sentencing an offence

Everything held of a maximum is a figure or one of a few marks, never words: the page says it from those
(frontend/src/maximum.ts), so that what is read and what is applied cannot differ. Of each offence:

    months      the longest term here, in months, or days where the Act says days; 0 is none
    fine        the most here as the Act has it: {"level": 4} for a level of the standard scale, 2500 for a sum in
                pounds, "unlimited" where it says only a fine, or the statutory maximum. Level 5 has no limit either
    indictment  the longest term in the Crown Court, in months, or "life"; 0 is a fine only. It is left out of one
                either way that is held to what a Magistrates' Court can give
    repeat      the longest term on a second or later conviction, where that is longer
    orIfGreater what the fine gives way to where that comes to more: three times the value of the "goods" or the
                "vat", or five times the annual "duty"

    line        how far custody can be set, before any reduction for a guilty plea, where that is not 18 months for
                an either-way offence or the maximum for a summary one
    larger      the fine where the answer to `ask` is yes
    weeks51     its Act says 51 weeks: until Section 281(5) of the Criminal Justice Act 2003 is in force that is read
                as the shorter term held here, and the page says so

What is left out is not known, and is never taken for granted: the bench is asked, and nothing is said of it.
`like` is an offence whose guideline the Council's list leaves this one out of, or says to go by until
one of its own takes effect.

    python3 backend/limits.py    # checks and writes it from what is held, fetching nothing
"""

import json
import os
import re
import sys
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import keep  # noqa: E402

HELD = os.path.join(HERE, "limits")
DATA = keep.DATA

EITHER_WAY = "either_way"
CUSTODIAL = "summary_imprisonable"
FINE_ONLY = "summary_non_imprisonable"
# How far custody can be set on the page for an offence triable either way, in months.
LINE = 18
DAYS_IN_MONTH = 30.4375
# What the page can ask to settle a fine that has two limits.
ASKED = {"goods", "passengers", "previous"}


def held(name: str) -> dict:
    with open(os.path.join(HELD, name), encoding="utf-8") as f:
        return json.load(f)


def level_of(fine: object) -> int | None:
    """The level of the standard scale a fine is held as, where it is one."""
    return fine.get("level") if isinstance(fine, dict) else None


def unlimited(fine: object) -> bool:
    return fine == "unlimited" or level_of(fine) == 5


def wrong_with(code: str, kind: str, v: dict) -> str | None:
    """Why a maximum cannot be right, or None."""
    months = v.get("months")
    if "maximum" in v:
        return "it is held in words"
    if months is not None and not 0 <= months <= (12 if kind == EITHER_WAY else 6):
        return f"{months} months is more than a Magistrates' Court can impose for it"
    if months and "line" in v and v["line"] < months:
        return "its line ends before its maximum"
    for name in ("fine", "larger"):
        fine = v.get(name)
        if name in v and not (unlimited(fine) or level_of(fine) in (1, 2, 3, 4) or (type(fine) is int and fine > 0)):
            return f"its {name} is {fine!r}"
    if level_of(v.get("larger")) and level_of(v.get("fine")) and level_of(v["larger"]) <= level_of(v["fine"]):
        return "its larger fine is not the larger"
    if ("larger" in v) != ("ask" in v):
        return "it has a larger fine with nothing to ask, or the other way round"
    if v.get("orIfGreater") not in (None, "goods", "vat", "duty"):
        return f"its fine gives way to {v['orIfGreater']!r}"
    longest = v.get("indictment")
    if longest is not None and longest != "life" and (type(longest) is not int or longest < 0):
        return f"its longest term in the Crown Court is {longest!r}"
    if isinstance(longest, int) and longest and months and longest < months:
        return "it carries more here than in the Crown Court"
    return None


def limits(offences: list[tuple[str, str]], guided: set[str]) -> tuple[dict, list[str]]:
    """The file, from every offence there is as its code and kind, and those which have a guideline; with
    what a person should look at. Raises ValueError where something in it cannot be right."""
    kinds = dict(offences)
    told: list[str] = []
    out: dict[str, dict] = {}

    def at(code: str) -> dict:
        return out.setdefault(code, {})

    def known(name: str, table: dict, want: str | None = None) -> dict:
        """What a table says of the offences there still are, all of which are to be of one kind."""
        gone = [code for code in table if code not in kinds]
        if gone:
            told.append(f"These offences are no longer in the CJS Offence Index, and can be taken out of backend/limits/{name}: {', '.join(sorted(gone))}.")
        other = [code for code in table if want and kinds.get(code, want) != want]
        if other:
            raise ValueError(f"limits/{name}: not {want}: {', '.join(sorted(other))}")
        return {code: v for code, v in table.items() if code in kinds}

    maxima = known("maxima.json", held("maxima.json"))
    rest = known("maxima_no_guideline.json", held("maxima_no_guideline.json"))
    rules = held("rules.json")
    tried = {
        **kinds,
        **{code: EITHER_WAY for code in rules["eitherWay"] if code in kinds},
        **{code: CUSTODIAL for code in rules["summaryOnly"] if code in kinds},
        **{code: "indictable" for code in rules["indictableOnly"] if code in kinds},
    }
    for code, v in {**rest, **maxima}.items():
        why = wrong_with(code, tried[code], v)
        if why:
            raise ValueError(f"limits: {code}: {why}")
        said = ("months", "days", "repeat", "line", "fine", "orIfGreater", "indictment", "weeks51", "like")
        entry = {k: v[k] for k in said if k in v}
        if "days" in v:
            entry["months"] = round(v["days"] / DAYS_IN_MONTH, 2)
        if v.get("ask") in ASKED:
            entry |= {"larger": None if unlimited(v["larger"]) else v["larger"], "ask": v["ask"]}
        elif "larger" in v:
            # Which of the two it is cannot be asked, so it is held only to the larger.
            entry["fine"] = v["larger"]
        # No limit goes without saying, as a level or not.
        if unlimited(entry.get("fine")):
            del entry["fine"]
        # Classed as imprisonable, and not, or the other way about.
        if tried[code] == CUSTODIAL and v.get("months") == 0:
            entry["kind"] = FINE_ONLY
        elif tried[code] == FINE_ONLY and v.get("months"):
            entry["kind"] = CUSTODIAL
        # What is so of any offence of its kind goes without saying.
        if entry.get("months") == {EITHER_WAY: 12, CUSTODIAL: 6}.get(entry.get("kind", tried[code]), 0):
            del entry["months"]
        if tried[code] == EITHER_WAY:
            longest = v.get("indictment")
            if v.get("months") and longest and longest != "life" and longest <= LINE and code not in guided:
                entry["line"] = longest
        if entry:
            at(code).update(entry)
    for code, kind in tried.items():
        if code in guided or kind not in (EITHER_WAY, CUSTODIAL, FINE_ONLY):
            continue
        v = rest.get(code, {})
        unknown = [
            *(["custody"] if kind != FINE_ONLY and "months" not in v and "days" not in v else []),
            *(["fine"] if "fine" not in v else []),
            *(["indictment"] if kind == EITHER_WAY and "indictment" not in v else []),
        ]
        if unknown:
            at(code)["unknown"] = unknown
    unread = sorted(c for c in guided if c not in maxima and c not in rest and kinds.get(c) in (EITHER_WAY, CUSTODIAL, FINE_ONLY))
    for code in unread:
        at(code)["unread"] = True
    if unread:
        told.append(f"These offences have a guideline, but MagsHelper does not know their maximum sentence. Please add it to backend/limits/maxima.json: {', '.join(unread)}.")

    for code, v in known("minimum.json", held("minimum.json"), EITHER_WAY).items():
        at(code)["least"] = v["least"]
        if v.get("class"):
            at(code)["class"] = True
    for code, v in known("specified.json", held("specified.json"), EITHER_WAY).items():
        at(code)["specified"] = v["sort"]
    for code in known("schedule14.json", held("schedule14.json")):
        at(code)["schedule14"] = True
    for code in known("rules.json", rules["notConditional"]):
        at(code)["notConditional"] = True
    for code in known("rules.json", rules["shopTheft"], EITHER_WAY):
        at(code)["shopTheft"] = True
    for code in known("rules.json", rules["again"], CUSTODIAL):
        at(code)["again"] = True
    for code in known("rules.json", rules["indictableOnly"]):
        at(code)["kind"] = "indictable"
    for code in known("rules.json", rules["eitherWay"]):
        at(code)["kind"] = EITHER_WAY
    for code in known("rules.json", rules["summaryOnly"]):
        at(code)["kind"] = CUSTODIAL
    return dict(sorted(out.items())), told


def _longest(v: dict) -> float | str:
    """The longest term an offence can carry, in months: in the Crown Court, where it can go there."""
    return v.get("indictment", v.get("months", 0))


def analogous(entries: list[tuple[int, dict]], codes: dict[str, int]) -> tuple[list[list], list[str]]:
    """The guidelines an offence with none of its own can be sentenced by, from each as its place in the file
    and what it says, and the offences each is for: what it is called, its place, and the longest term it is for,
    or of each of its tables; with what a person should look at. One that gives no sentence is left out."""
    known, maxima = held("analogous.json"), held("maxima.json")
    out: list[list] = []
    told: list[str] = []
    for at, says in entries:
        if not any(says[k] for k in ("grid", "selector", "variants", "tables", "outcome")):
            continue
        name = says["url"].rstrip("/").split("/")[-1]
        entry = known.get(name, {})
        if entry is None:
            continue
        longest = entry.get("longest")
        if longest is None:
            # A new one: what most of its offences carry.
            each = Counter(_longest(maxima[c]) for c, place in codes.items() if place == at and c in maxima)
            longest = each.most_common(1)[0][0] if each else None
            told.append(f"The guideline “{says['name']}” is new. MagsHelper has taken the maximum sentence for it to be {longest if isinstance(longest, str) or longest is None else f'{longest} months'}. Please check that, and add it to backend/limits/analogous.json.")
        elif isinstance(longest, dict):
            tables = [v["title"] for v in says["variants"]] or [o["label"] for o in (says["selector"] or {"options": []})["options"]]
            found = {t: next((m for start, m in longest.items() if t.startswith(start)), None) for t in tables}
            if None in found.values():
                told.append(f"The headings of the sentencing tables in the guideline “{says['name']}” have changed, so these tables cannot be used until backend/limits/analogous.json is corrected: {', '.join(t for t, m in found.items() if m is None)}.")
            longest = {t: m for t, m in found.items() if m is not None}
        label = entry.get("label") or re.sub(r"\s*/\s+(?=[A-Z])", " / ", re.sub(r"\s*\(Revised \d{4}\)", "", says["name"])).strip()
        out.append([label, at, longest])
    return sorted(out, key=lambda e: e[0].lower()), told


def write(offences: list[tuple[str, str]], guided: set[str]) -> list[str]:
    """Writes the file where it can be right, and returns what a person should look at."""
    path = os.path.join(DATA, "limits.json")
    try:
        found, told = limits(offences, guided)
    except (OSError, ValueError, KeyError) as e:
        if not os.path.exists(path):
            raise
        return [f"The maximum sentences could not be worked out again, so they were left as they were. The reason: {type(e).__name__}: {e}."]
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(found, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(path + ".tmp", path)
    print(f"  limits.json: {os.path.getsize(path):,} bytes, {len(found)} offences")
    return told


if __name__ == "__main__":
    with open(os.path.join(DATA, "offences.json"), encoding="utf-8") as f:
        sent = json.load(f)
    with open(os.path.join(DATA, "guidelines.json"), encoding="utf-8") as f:
        guided = set(json.load(f)["offences"])
    for line in write([(row[0], sent["kinds"][row[-1]]["kind"]) for row in sent["offences"]], guided):
        print(line, file=sys.stderr)
