#!/usr/bin/env python3
"""Watches the law and the guidance the site rests on.

law.json lists every provision and every page of the Sentencing Council's that something on the site
depends on, and what that is. Each night each is read, and compared with two others: how it read the
night before, so that a change is told once, with the old words and the new; and how it read when the
site was last gone over against it (law_read.json, which comes with the site), so that one nobody has
seen to yet is not forgotten. Amendments made but not in force are watched as well, and told when they
are made and when they are given a date.

Nothing here changes the site. The few figures a program can safely take are taken by figures.py.

    python3 backend/law.py             # compare tonight
    python3 backend/law.py --accept    # the site has been gone over: this is now what it rests on
"""

import argparse
import datetime
import difflib
import os
import re
import sys
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit

from bs4 import BeautifulSoup

import keep
from keep import Refused, Report

LIST = os.path.join(keep.HERE, "law.json")
# How each read when the site was last gone over against it, and how it read last.
BASE = os.path.join(keep.HERE, "law_read.json")
NOW = "law_now.json"
# The amendments whose day has been told of, as it drew near and when it came.
TOLD = "law_told.json"

# How many days a website may be closed, as for maintenance, before it is a problem. What has changed in
# the meantime is found when it opens, as each is compared with how it was last read.
CLOSED_DAYS = 3

LEGISLATION = "https://www.legislation.gov.uk/"
COUNCIL = "https://www.sentencingcouncil.org.uk/"

# What a provision that is enacted but not in force begins each of its lines with.
LATER = "(not in force) "


# ---- What each is called -------------------------------------------------------------------------

_KINDS = {"section": "Section", "schedule": "Schedule", "part": "Part", "paragraph": "Paragraph", "rule": "Rule", "regulation": "Regulation"}


def called(provision: str, act: str) -> str:
    """"schedule/9/paragraph/2" -> "Paragraph 2 of Schedule 9 of the Sentencing Act 2020"."""
    parts = provision.split("/")
    if len(parts) % 2:  # an order with one schedule
        return f"the {_KINDS[parts[0]]} to the {act}"
    named = [f"{_KINDS[kind]} {n.replace('II', '2').replace('I', '1')}" for kind, n in zip(parts[::2], parts[1::2])]
    return " of ".join([*reversed(named), f"the {act}"])


def cited(short: str) -> str:
    """"Sch. 2 para. 6(7)(a)" -> "Paragraph 6(7)(a) of Schedule 2"."""
    parts = re.findall(r"(Sch|Pt|para|s|reg|art|r)s?\. ?([\w.]+(?:\(\w+\))*)", short)
    full = {"Sch": "Schedule", "Pt": "Part", "para": "Paragraph", "s": "Section", "reg": "Regulation", "art": "Article", "r": "Rule"}
    if not parts:
        return short
    if len({kind for kind, _ in parts}) < len(parts):
        parts = parts[:1]
    return " of ".join(f"{full[kind]} {n}" for kind, n in reversed(parts))


# ---- Reading -------------------------------------------------------------------------------------

_NOT_TEXT = {"Metadata", "Commentaries", "CommentaryRef", "Versions", "Resources", "Contents"}
_OWN_LINE = {"Number", "Reference", "P1group", "P1", "P2", "P3", "P4", "P5", "P6", "Title", "tr", "BlockAmendment", "TitleBlock", "Pblock", "Part", "Chapter"}
_WHOLE = {"P1", "Schedule", "Part", "Chapter", "Pblock"}


def _tag(e) -> str:
    return e.tag.rsplit("}", 1)[-1] if isinstance(e.tag, str) else ""


def _lines(root, later: bool) -> list[str]:
    """The text of a provision, a line to each of its parts."""
    out: list[str] = []
    line: list[str] = []

    def end(later: bool) -> None:
        said = re.sub(r"\s+", " ", "".join(line)).strip()
        line.clear()
        if said:
            out.append((LATER if later else "") + said)

    def go(e, later: bool) -> None:
        tag = _tag(e)
        if tag not in _NOT_TEXT and tag:
            its = later or e.get("Status") == "Prospective"
            own = tag in _OWN_LINE
            if own or its != later:
                end(later)
            if tag in ("td", "th"):
                line.append(" | ")
            line.append(e.text or "")
            for inner in e:
                go(inner, its)
            if tag == "Pnumber":
                line.append(" ")
            if own or its != later:
                end(its)
        line.append(e.tail or "")

    go(root, later)
    end(later)
    return out


def _coming(root, at: str) -> dict[str, dict]:
    """The amendments made to a provision which are not yet in its text: what makes each, and the day it
    takes effect where there is one."""
    out: dict[str, dict] = {}
    for effect in root.iter():
        if _tag(effect) != "UnappliedEffect" or effect.get("RequiresApplied") != "true":
            continue
        touched = [
            ref.get("URI", "").split("/id/")[-1]
            for its in effect if _tag(its) == "AffectedProvisions"
            for ref in its.iter() if ref.get("URI")
        ]  # fmt: skip
        # A paragraph of Schedule 1 has the Part it is in left out of its address, or put in.
        same = re.compile(rf"{re.escape(at)}(/|$)")
        if not any(same.match(t) for t in touched):
            continue
        by = next((e.text or "" for e in effect if _tag(e) == "AffectingTitle"), "").strip()
        made = next((ref.get("URI", "").split("/id/")[-1] for its in effect if _tag(its) == "AffectingProvisions" for ref in [*its.iter()][::-1] if ref.get("URI")), "")
        days = sorted(e.get("Date") for e in effect.iter() if _tag(e) == "InForce" and e.get("Date"))
        # The section that makes it, without which of its paragraphs: one section often makes several.
        what = f"{re.sub(r'(\(\w+\))+', '', cited(effect.get('AffectingProvisions', '')))} of {'' if by.startswith('The ') else 'the '}{by}"
        out[f"{effect.get('AffectingProvisions')} {by} -> {effect.get('AffectedProvisions')}"] = {"by": what, "on": days[-1] if days else None, "at": made}
    return dict(sorted(out.items()))


def read_provision(data: bytes, at: str) -> dict:
    """What legislation.gov.uk has for a provision: its text now, and the amendments to come."""
    try:
        root = ET.fromstring(data)
    except ET.ParseError as e:
        raise Refused(f"it is not whole ({e})") from e
    above = {inner: e for e in root.iter() for inner in e}
    found = next(
        (e for e in root.iter() if _tag(e) in _WHOLE and (e.get("IdURI") or "").endswith("/id/" + at)),
        None,
    )
    if found is None:
        # An order with one schedule has it without a number.
        found = next((e for e in root.iter() if _tag(e) == "Schedule"), None) if at.endswith("/schedule") else None
    if found is None:
        raise Refused("the provision is not in what came")
    if _tag(above.get(found)) == "P1group" if found in above else False:
        found = above[found]
    later, up = False, found
    while up in above:
        up = above[up]
        later = later or up.get("Status") == "Prospective"
    text = _lines(found, later)
    if sum(map(len, text)) < 15:
        raise Refused("there is no text in it")
    # The day it began to read as it does, which it or what it is in has.
    since = found
    while since in above and not since.get("RestrictStartDate"):
        since = above[since]
    return {"text": text, "coming": _coming(root, at), "since": since.get("RestrictStartDate")}


def read_page(data: bytes, headings: dict[str, str] | None) -> dict:
    """The words of a page of the Council's. `headings` are the numbered ones the site links to, and a
    word each has to have in it."""
    soup = BeautifulSoup(data, "html.parser")
    main = soup.find("main") or soup.find("article")
    if main is None or not data.rstrip().lower().endswith(b"</html>"):
        raise Refused("it is not a whole page")
    # What the page has around its own text is left off when it is printed.
    for e in main.find_all(lambda e: e.name in ("script", "style", "nav", "form", "noscript", "button") or "print:hidden" in e.get("class", [])):
        if not e.decomposed:
            e.decompose()
    for e in main.find_all(["p", "li", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "div", "br"]):
        e.insert_before("\n")
        e.append("\n")
    text = [said for line in main.get_text(" ").split("\n") if (said := re.sub(r"\s+", " ", line).strip())]
    # When it was last updated says nothing of what was.
    text = [re.sub(r"\s*\(last updated on [^)]*\)", "", line) for line in text]
    if sum(map(len, text)) < 200:
        raise Refused("there is next to nothing on it")
    gone = {}
    for name, word in (headings or {}).items():
        at = soup.find(id=name)
        if at is None or word.lower() not in at.get_text(" ")[:200].lower():
            gone[name] = word
    return {"text": text, "coming": {}, "gone": gone}


# ---- Comparing -----------------------------------------------------------------------------------


def shortened(words: list[str], most: int = 45) -> str:
    return " ".join(words if len(words) <= most else [*words[: most - 12], "…", *words[-11:]])


def extract(before: list[str], after: list[str]) -> str:
    """The first place two readings differ, with a few words either side, and how many more there are."""
    a, b = " ".join(before).split(), " ".join(after).split()
    edits = [op for op in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes() if op[0] != "equal"]
    if not edits:
        return ""
    # Edits a word or two apart are one change.
    first, *others = edits
    runs = [[first[1], first[2], first[3], first[4]]]
    for _, i, j, k, m in others:
        if i - runs[-1][1] <= 6:
            runs[-1][1], runs[-1][3] = j, m
        else:
            runs.append([i, j, k, m])
    i, j, k, m = runs[0]
    part = lambda words, start, end: f"{'… ' if start > 8 else ''}{shortened(words[max(0, start - 8) : end + 6])}{' …' if end + 6 < len(words) else ''}"  # noqa: E731
    was, now = part(a, i, j), part(b, k, m)
    more = f"\nIt has also changed in {len(runs) - 1} other place{'s' if len(runs) > 2 else ''}." if len(runs) > 1 else ""
    return f"\nBefore: {was}\nNow: {now}{more}"


def address(made: str) -> str:
    """Where the section or paragraph that makes an amendment is read: "ukpga/2026/20/section/227/10" is in Section 227."""
    m = re.match(r"\w+/\d+/\d+/(?:schedule/\w+(?:/paragraph/\w+)?|\w+/\w+)", made)
    return LEGISLATION + m[0] if m else ""


def words_of(made: str, fetch=keep.fetch) -> str:
    """What an amendment says, in its own words. Nothing where it cannot be had, or is too long to be read in an email."""
    try:
        root = ET.fromstring(fetch(address(made) + "/data.xml"))
        found = next(e for e in root.iter() if (e.get("IdURI") or "").endswith("/id/" + made))
        first, *rest = [line.removeprefix(LATER) for line in _lines(found, False)]
    except Exception:  # the email goes without it
        return ""
    numbered = r"^(\d+[A-Z]*|[a-z]|[ivx]{2,}) "
    text = " ".join([re.sub(numbered, "", first), *(re.sub(numbered, r"(\1) ", line) for line in rest)])
    return text if len(text.split()) <= 90 else ""


def together(changes) -> list[dict]:
    """Amendments made by one section on one day are one piece of news."""
    out: dict[tuple, dict] = {}
    for c in changes:
        its = out.setdefault((c["by"], c["on"]), {"by": c["by"], "on": c["on"], "made": []})
        if c.get("at"):
            its["made"].append(c["at"])
    return list(out.values())


def amended(change: dict, name: str, what: str, words=words_of, begun: bool = False) -> str:
    """What is told of an amendment which has a day, or has none yet, or, where it has `begun`, whose day has come."""
    by, on = change["by"], change["on"]
    if begun:
        line, do = f"A law that MagsHelper uses changed on {keep.said_date(on)}.", "Check whether MagsHelper needs changing."
    elif on:
        line, do = f"A law that MagsHelper uses is going to change on {keep.said_date(on)}.", "Check before that day whether MagsHelper needs changing."
    else:
        line, do = "A law that MagsHelper uses is going to change, but no date has been set.", "Nothing yet."
    line += f"\nThe law that changes: {name}\nMagsHelper uses it for: {what}\nThe new law that changes it: {by}"
    said = list(dict.fromkeys(text for made in change["made"] if (text := words(made))))
    line += "".join(f"\nWhat the new law says: “{text}”" for text in said[:3])
    line += f"\nWhat to do: {do}"
    link = next(filter(None, map(address, change["made"])), "")
    return line + (f"\nRead it: {link}" if link else "")


def compare(before: dict, after: dict, name: str, what: str, link: str = "", words=words_of) -> list[tuple[str, str]]:
    """What there is to tell of one provision or page, each with whether it is to "check" or yet to "come"."""
    out = []
    ending = f"\nMagsHelper uses it for: {what}." + (f"\nRead it: {link}" if link else "")
    if before["text"] != after["text"]:
        later = [line.startswith(LATER) for line in before["text"]]
        if later and all(later) and not all(line.startswith(LATER) for line in after["text"]):
            out.append(("check", f"{name} is now in force. Please check whether MagsHelper needs changing.{ending}"))
        else:
            out.append(("check", f"{name} has changed. Please check whether MagsHelper needs changing.{extract(before['text'], after['text'])}{ending}"))
    fresh = []
    for key, now in after["coming"].items():
        was = before["coming"].get(key)
        if was is None or (now["on"] and (was["by"], was["on"]) != (now["by"], now["on"])):
            fresh.append(now)
    out += [("come", amended(change, name, what, words)) for change in together(fresh)]
    for heading, word in after.get("gone", {}).items():
        if heading not in before.get("gone", {}):
            out.append(("check", f"MagsHelper links to the heading “{word}” in {name}, and that heading is no longer there. The link needs correcting.{ending}"))
    return out


def soon(read: dict[str, dict], told: list[str], today: datetime.date) -> list[tuple[str, dict, int]]:
    """The amendments with a day which is within a fortnight, or has come: told once each."""
    out = []
    for at, its in read.items():
        for change in together(its["coming"].values()):
            if not change["on"]:
                continue
            days = (datetime.date.fromisoformat(change["on"]) - today).days
            key = f"{at} {change['by']} {change['on']} {'soon' if days > 0 else 'now'}"
            if -30 <= days <= 14 and key not in told:
                told.append(key)
                out.append((at, change, days))
    return out


def watched() -> list[tuple[str, str, str, str, dict | None]]:
    """Everything on the list: its address, where to read it, what it is called, what depends on it."""
    listed = keep.read_json(LIST)
    out = []
    for act, its in listed["law"].items():
        for provision, what in its["provisions"].items():
            at = f"{its['at']}/{provision}"
            out.append((at, f"{LEGISLATION}{at}/data.xml", called(provision, act), what, None))
    for page, its in listed["council"].items():
        out.append((page, COUNCIL + page, its["name"], its["what"], its.get("headings")))
    return out


def read_all(fetch=keep.fetch) -> tuple[dict[str, dict], dict[str, Exception]]:
    """Every one as it reads tonight, and why any could not be read."""
    read: dict[str, dict] = {}
    why: dict[str, Exception] = {}

    def one(each) -> None:
        at, url, _name, _what, headings = each
        try:
            data = fetch(url, least=1000)
            read[at] = read_provision(data, at) if url.startswith(LEGISLATION) else read_page(data, headings)
            why.pop(at, None)
        except Exception as e:
            why[at] = e

    left = watched()
    for _ in range(3):
        with ThreadPoolExecutor(4) as pool:
            list(pool.map(one, left))
        left = [each for each in left if each[0] in why]
        if not left:
            break
    return read, why


def watch(told: Report, fetch=keep.fetch) -> None:
    base = keep.read_json(BASE, {})
    last = {**base, **keep.read_json(keep.held(NOW), {})}
    read, why = read_all(fetch)
    everything = watched()
    named = {at: (name, what) for at, _, name, what, _ in everything}
    links = {at: url.removesuffix("/data.xml") for at, url, *_ in everything}
    words = lambda made: words_of(made, fetch)  # noqa: E731
    closed = [at for at in why if keep.closed(why[at])]
    since = keep.last_good("law")
    passing = bool(closed) and since < CLOSED_DAYS + 0.5
    if len(why) - len(closed) > len(everything) / 2 or not read and not passing:
        raise Refused(f"{len(why)} of {len(everything)} provisions and pages could not be read ({keep.reason(next(iter(why.values())))})")

    waiting = []
    fresh = {}
    for at, now in read.items():
        name, what = named[at]
        new = compare(last[at], now, name, what, links[at], words) if at in last else []
        for kind, line in new:
            (told.check if kind == "check" else told.come)(line)
            fresh[at] = True
        # An amendment to come is told of again as its day draws near.
        if not new and at in base and any(kind == "check" for kind, _ in compare(base[at], now, name, what, words=lambda _: "")):
            waiting.append(name)
    if waiting:
        told.wait(f"{'This has' if len(waiting) == 1 else 'These have'} changed, and nobody has marked MagsHelper as checked against {'it' if len(waiting) == 1 else 'them'} yet: {'; '.join(waiting)}.\nOnce checked, run: python3 backend/law.py --accept")
    said = keep.read_json(keep.held(TOLD), [])
    for at, change, days in soon(read, said, datetime.date.today()):
        if at not in fresh:
            name, what = named[at]
            (told.come if days > 0 else told.check)(amended(change, name, what, words, begun=days <= 0))
    keep.write_json(keep.held(TOLD), said, lines=True)
    by_reason: dict[str, list[str]] = {}
    for at, e in why.items():
        if not (passing and at in closed):
            by_reason.setdefault(keep.reason(e), []).append(named[at][0])
    for reason, names in by_reason.items():
        listed = "; ".join(names[:4]) + (f"; and {len(names) - 4} more" if len(names) > 4 else "")
        told.problem(f"Could not read {listed}. The reason: {reason}. It will be tried again tonight.")
    keep.write_json(keep.held(NOW), {at: read.get(at) or last[at] for at in named if at in read or at in last})
    told.found = f"{len(read)} sections of Acts and pages of guidance were read, and compared with the night before."
    if passing:
        told.partly = True
        sites = sorted({urlsplit(links[at]).netloc.removeprefix("www.") for at in closed})
        last_day = keep.said_date(datetime.date.today() - datetime.timedelta(round(since)))
        told.found += f" {len(closed)} could not be read, because {' and '.join(sites)} {'was' if len(sites) == 1 else 'were'} not available. Everything was last read on {last_day}, and it will be tried again tonight."


def accept() -> None:
    read, why = read_all()
    if why:
        sys.exit("\n".join(f"{at}: {keep.reason(e)}" for at, e in why.items()))
    keep.write_json(BASE, dict(sorted(read.items())), lines=True)
    if os.path.exists(keep.held(NOW)):
        os.remove(keep.held(NOW))
    print(f"{len(read)} provisions and pages: {os.path.getsize(BASE):,} bytes")


def main() -> None:
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--accept", action="store_true", help="hold what is read now as what the site rests on")
    if args.parse_args().accept:
        accept()
        return
    with Report("law") as told:
        watch(told)


if __name__ == "__main__":
    main()
