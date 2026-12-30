#!/usr/bin/env python3
"""The short lists the page has: bank holidays, police stations and Crown Courts.

    bank_holidays.json  from gov.uk, whose list has the days proclaimed for one year only, which the
                        page cannot work out
    stations.json       the opening times of the police stations. Only Police Scotland and Avon and
                        Somerset Police let a program read theirs; the rest are as they were last
                        taken by hand
    courts_read.json    which courts HM Courts & Tribunals Service gives a Crown Court code. The page's
                        own list (frontend/src/crownCourts.ts) says each as it is read aloud, so a
                        person changes it; this says when

    python3 backend/lists.py holidays
    python3 backend/lists.py stations courts
"""

import datetime
import json
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor

from bs4 import BeautifulSoup

import keep
import law
from keep import Refused, Report

HOLIDAYS = "https://www.gov.uk/bank-holidays.json"
SCOTLAND = "https://www.scotland.police.uk/contact-us/police-station-opening-times/"
AVON = "https://www.avonandsomerset.police.uk/contact/police-stations/"
COURTS = "https://www.find-court-tribunal.service.gov.uk"

DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


# ---- Bank holidays ---------------------------------------------------------------------------------


def holidays(told: Report, fetch=keep.fetch) -> None:
    """The years gov.uk has in full, with every day in them."""
    try:
        events = json.loads(fetch(HOLIDAYS))["england-and-wales"]["events"]
        by_year: dict[str, dict[str, str]] = {}
        for e in events:
            datetime.date.fromisoformat(e["date"])
            by_year.setdefault(e["date"][:4], {})[e["date"]] = e["title"]
    except (KeyError, TypeError, ValueError) as e:
        raise Refused("gov.uk's list is not laid out as it was") from e
    # Eight in every year, and never fewer.
    years = {year: days for year, days in by_year.items() if len(days) >= 8}
    this = str(datetime.date.today().year)
    if this not in years or any(len(days) > 12 for days in years.values()):
        raise Refused(f"gov.uk's list does not have the bank holidays of {this} in full")
    path = os.path.join(keep.DATA, "bank_holidays.json")
    before = keep.read_json(path) or {}
    # A year is kept after gov.uk stops listing it.
    now = {**before, **years}
    if now != before:
        was, are = ({d: t for days in each.values() for d, t in days.items()} for each in (before, now))
        usual = r"New Year|Good Friday|Easter Monday|Early May|Spring bank|Summer bank|Christmas|Boxing"
        for day in sorted(set(was) ^ set(are)):
            title = are.get(day) or was[day]
            # A year listed for the first time is no news, but a day of its own is.
            if day in was or day[:4] in before or not re.search(usual, title):
                told.change(f"{keep.said_date(day)} ({title}) {'is now' if day in are else 'is no longer'} a bank holiday. MagsHelper has been updated.")
        keep.write_json(path, now, lines=True)
    told.found = f"Known up to the end of {max(now)}."


# ---- Police stations -------------------------------------------------------------------------------


def clock(time: str) -> str:
    """"13:30" -> "1:30pm"."""
    hour, minute = map(int, time.split(":"))
    if (hour % 24, minute) == (0, 0):
        return "midnight"
    return f"{hour % 12 or 12}{f':{minute:02}' if minute else ''}{'am' if hour % 24 < 12 else 'pm'}"


def week(hours: list[str]) -> str:
    """Seven days' times in words, with days alike run together."""
    if len(set(hours)) == 1:
        return "Closed to the public" if hours[0] == "closed" else f"Monday to Sunday: {hours[0]}"
    out, i = [], 0
    while i < 7:
        j = i
        while j < 6 and hours[j + 1] == hours[i]:
            j += 1
        days = DAYS[i] if i == j else f"{DAYS[i]} {'and' if j == i + 1 else 'to'} {DAYS[j]}"
        out.append(f"{days}: {hours[i]}")
        i = j + 1
    return "; ".join(out)


def plain(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def avon(data: bytes) -> str:
    """The opening times on one of Avon and Somerset's pages."""
    main = BeautifulSoup(data, "html.parser").find("main")
    text = plain(main.get_text(" ", strip=True)) if main else ""
    hours = []
    for day in DAYS:
        m = re.search(rf"Day {day} Times (Closed|24 hours|\d\d:\d\d - \d\d:\d\d(?:, \d\d:\d\d - \d\d:\d\d)*)", text)
        if m:
            said = m[1]
            hours.append("closed" if said == "Closed" else said if said == "24 hours" else " and ".join(" to ".join(map(clock, part.split(" - "))) for part in said.split(", ")))
    if len(hours) == 7:
        return week(hours)
    if not hours and main and re.search(r"\(closed\)", main.find("h1").get_text() if main.find("h1") else "", re.I) or "now closed" in text:
        return "Closed to the public"
    raise Refused("the opening times are not laid out as they were")


def scotland(data: bytes) -> dict[str, str]:
    """Police Scotland's one page of tables: the opening times by the name it gives each station."""
    out = {}
    for tr in BeautifulSoup(data, "html.parser").find_all("tr"):
        cells = [plain(c.get_text(" ", strip=True)) for c in tr.find_all(["td", "th"])]
        if len(cells) != 2 or cells[0] == "Station" or not cells[1]:
            continue
        names, hours = cells
        if not re.search("Temporar|pattern", hours):
            hours = re.sub(rf"\s+(?=(?:{'|'.join(DAYS)})(?:,| to| and|:))", "; ", hours).replace("to; ", "to ").replace("and; ", "and ")
        for name in names.split(", ") if hours == "Closed to the public" else [names]:
            out[name] = hours
    if len(out) < 80:
        raise Refused(f"Police Scotland's page has only {len(out)} stations on it")
    return out


SHUT = re.compile(
    r"closed to the public|no public|not open to the public|appointment only|enquiry office closed|temporarily closed|"
    r"temporary closure|no front (desk|counter)|^closed\b(?! (on|bank|sat|sun|mon))|station is closed|no longer be open|"
    r"closed from [^;]* until further notice", re.I,
)  # fmt: skip


def over(hours: str, held: dict, today: datetime.date) -> bool:
    """Whether opening times are only those of weeks that have gone by. The police give no year."""
    weeks = held["read"].get(hours, {}).get("weeks", [])
    taken = datetime.date.fromisoformat(held["taken"])
    ends = []
    for w in weeks:
        m = re.fullmatch(r"Week commencing (\d+ \w+)", w.get("title", ""))
        if not m:
            return False
        begins = [datetime.datetime.strptime(f"{m[1]} {taken.year + n}", "%d %B %Y").date() for n in (-1, 0, 1)]
        ends.append(min(begins, key=lambda day: abs(day - taken)) + datetime.timedelta(days=6))
    return bool(ends) and max(ends) < today


# How long new opening times must have stood before they are used. The police put the hours of the week they
# are in, Christmas's say, in the place of the usual ones and do not say so.
STOOD = 14


def new_times(name: str, was: str, now: str, was_shut: bool, shut: bool) -> str:
    """What is told of a police station whose opening times are changed on the site."""
    if shut and was_shut:
        line = f"{name} is still closed to the public, but the police have changed what they say about it. MagsHelper now shows the new wording."
    elif shut:
        line = f"{name} is now closed to the public. MagsHelper now shows it as closed."
    elif was_shut:
        line = f"{name} is open to the public again. MagsHelper now shows its opening times."
    else:
        line = f"{name} has new opening times. MagsHelper now shows them."
    return line + (law.extract([was], [now]) if was else f"\nNow: {law.shortened(now.split())}")


def stations(told: Report, fetch=keep.fetch, today: datetime.date | None = None) -> None:
    today = today or datetime.date.today()
    path = os.path.join(keep.DATA, "stations.json")
    held = keep.read_json(path)
    if not held:
        raise Refused("the police stations held cannot be read")
    read = {}
    try:
        for name, hours in scotland(fetch(SCOTLAND)).items():
            read[f"scotland {name}"] = hours
    except Exception as e:
        told.problem(f"Could not read Police Scotland's opening times, so they were left as they were. The reason: {keep.reason(e)}.")
    for s in held["stations"]:
        if s.get("from", "").startswith(AVON):
            try:
                read[s["from"]] = avon(fetch(s["from"]))
            except Exception as e:
                told.problem(f"Could not read the opening times of {s['name']}, so they were left as they were. The reason: {keep.reason(e)}.")
    before = json.dumps(held)
    changed, standing = [], 0
    for s in held["stations"]:
        hours = read.get(s.get("from"))
        if not hours:
            continue
        if hours == s["hours"]:
            s.pop("new", None)
            continue
        # One that has shut is taken at once, and so are times where there were none.
        shut = bool(SHUT.search(hours))
        if s["hours"] and not shut:
            if s.get("new", [""])[0] != hours:
                s["new"] = [hours, today.isoformat()]
            if (today - datetime.date.fromisoformat(s["new"][1])).days < STOOD:
                standing += 1
                continue
        changed.append(new_times(s["name"], s["hours"], hours, bool(s.get("shut")), shut))
        s["hours"] = hours
        for said in ("new", "shut"):
            s.pop(said, None)
        if shut:
            s["shut"] = True
    for line in changed:
        told.change(line)
    known = {s.get("from") for s in held["stations"]}
    new = [name.removeprefix("scotland ") for name in read if name not in known and name not in held["unlisted"]]
    past = [s for s in held["stations"] if over(s["hours"], held, today)]
    for s in past:
        s["hours"] = ""
    if past:
        told.change(f"These police stations had only given opening times for weeks which are now over, so MagsHelper no longer shows any for them: {', '.join(s['name'] for s in past)}.")
    if json.dumps(held) != before:
        keep.write_json(path, held)
    if new:
        told.wait(f"Police Scotland lists police stations which MagsHelper does not have: {', '.join(new)}. Should they be added?")
    told.found = f"{len(held['stations'])} are listed."
    if standing:
        one = standing == 1
        told.found += (
            f" {standing} of them {'has' if one else 'have'} different opening times on the police website, which may only be for a holiday. "
            f"MagsHelper will show the new times if they are still there after {STOOD} days."
        )
    age = (today - datetime.date.fromisoformat(held["taken"])).days
    if age > 60:
        told.wait(f"Most police stations' opening times have to be collected by hand. That was last done on {keep.said_date(held['taken'])}, so it is time to do it again.")


# ---- Crown Courts ----------------------------------------------------------------------------------


def courts(told: Report, fetch=keep.fetch) -> None:
    listed: dict[str, str] = {}
    for word in ("court", "centre", "house", "trial", "crown", "hall", "building"):
        for a in BeautifulSoup(fetch(f"{COURTS}/search-by-name?search={word}"), "html.parser").find_all("a", href=True):
            if m := re.match(r"(?:https://[^/]+)?/courts/([\w-]+)$", a["href"]):
                listed[m[1]] = plain(a.get_text(" ", strip=True))
    if len(listed) < 200:
        raise Refused(f"Find a Court or Tribunal lists only {len(listed)} courts")

    def crown(slug: str) -> bool:
        text = plain(BeautifulSoup(fetch(f"{COURTS}/courts/{slug}"), "html.parser").get_text(" ", strip=True))
        return bool(re.search(r"Crown Court$", listed[slug]) or re.search(r"Crown court code (?!0\b)\d+", text, re.I))

    with ThreadPoolExecutor(3) as pool:
        now = {slug: listed[slug] for slug, yes in zip(listed, pool.map(crown, listed)) if yes}
    before = keep.read_json(keep.holding("courts_read.json")) or {}
    if before and len(now) < len(before) * 0.8:
        raise Refused(f"only {len(now)} Crown Courts were found where there were {len(before)}")
    if before:
        for slug in sorted(set(now) - set(before)):
            told.check(f"HMCTS now lists a Crown Court at {now[slug]}. Should MagsHelper have it?")
        for slug in sorted(set(before) - set(now)):
            told.check(f"HMCTS no longer lists a Crown Court at {before[slug]}. Should MagsHelper still have it?")
    if now != before:
        keep.write_json(keep.held("courts_read.json"), dict(sorted(now.items())), lines=True)
    told.found = f"HMCTS lists {len(now)}."


JOBS = {"holidays": holidays, "stations": stations, "courts": courts}


def main() -> None:
    asked = sys.argv[1:]
    if not asked or not set(asked) <= set(JOBS):
        sys.exit(__doc__)
    for job in asked:
        with Report(job) as told:
            JOBS[job](told)


if __name__ == "__main__":
    main()
