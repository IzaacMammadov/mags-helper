#!/usr/bin/env python3
"""Writes the postcodes, and which health body and which social services authority answers for each,
from the Office for National Statistics' Postcode Directory and its lookups.

    postcodes.bin  where every postcode is, laid out as build_postcodes.py says
    areas.json     the health bodies, council areas, wards and authorities, and the two tables that
                   lead to them from a postcode

The Directory comes out four times a year, and the lookups each April, when boards merge and councils
are reorganised. Does nothing where what is held is the latest, so it can be run at any time. The two
files are made together, from the same editions, and nothing is taken where a good part of what was
held is missing, or where the postcodes name an area the lookups do not have yet.

    python3 backend/areas.py [--zip onspd.zip]    # with a Directory already downloaded

The Directory is 250 MB. It is read a postcode area at a time, in under 100 MB of memory.
"""

import argparse
import collections
import csv
import gzip
import io
import json
import os
import re
import urllib.parse
import urllib.request
import zipfile

import keep
from build_postcodes import either_way, half, number
from keep import Refused, Report, held, read_json

SEARCH = "https://www.arcgis.com/sharing/rest/search?"
ITEM = "https://www.arcgis.com/sharing/rest/content/items/{}/data"
SERVICES = "https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services"

# The lookups: what each is looked for as, and the pattern of its name, which carries the year.
LOOKUPS = {
    "boards": ("LSOA21_SICBL", r"LSOA21_SICBL(\d\d)_ICB\1_(?:\w+_)?LAD\1_EN_LU(?:_v\d+)?"),
    "wards": ("LSOA21_WD", r"LSOA21_WD(\d\d)_LAD\1_EW_LU(?:_v\d+)?"),
    "counties": ('"Local Authority District to County"', r"LAD(\d\d)_CTY\1_EN_LU(?:_v\d+)?"),
    "wales": ('"Unitary Authority to Local Health Board"', r"UA(\d\d)_LHB\1_WA_LU(?:_v\d+)?"),
}

DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz"


def asked(url: str, fetch, wanted: str) -> dict:
    """What the ONS's service has. It now and then answers with an empty list, and has the whole of it
    when asked again."""
    for _ in range(6):
        data = json.loads(fetch(url))
        if "error" in data:
            raise Refused(f"the ONS answered “{data['error'].get('message', 'error')}”")
        if data.get(wanted):
            return data
    raise Refused(f"the ONS answered with no {wanted}")


def published(sought: str, kind: str, fetch) -> list[dict]:
    """What the ONS has put out under a name, the newest first."""
    query = {"f": "json", "sortField": "created", "sortOrder": "desc", "num": "100"}
    query["q"] = f'{sought} AND orgid:ESMARspQHYMw9BZ9 AND type:"{kind}"'
    return asked(SEARCH + urllib.parse.urlencode(query), fetch, "results")["results"]


def latest(fetch=keep.fetch) -> tuple[dict, dict[str, str]]:
    """The newest Directory, and the newest of each lookup."""
    directories = [
        r for r in published('title:"ONS Postcode Directory"', "CSV Collection", fetch)
        if re.search(r"Postcode Directory \(\w+ \d{4}\)", r["title"]) and "User Guide" not in r["title"]
    ]  # fmt: skip
    if not directories:
        raise Refused("the ONS lists no Postcode Directory")
    found = {}
    for which, (sought, pattern) in LOOKUPS.items():
        names = [m[1] for r in published(sought, "Feature Service", fetch) if (m := re.search(r"/services/([^/]+)/", r["url"] or ""))]
        found[which] = dict(sorted((m[1], name) for name in names if (m := re.fullmatch(pattern, name))))
    # Those for England are of the same year as one another, or a new council would be put in no county.
    # They are not all published at once. The one for Wales changes on its own.
    years = set(found["boards"]) & set(found["wards"]) & set(found["counties"])
    if not years or not found["wales"]:
        raise Refused("the ONS does not list the lookups")
    lookups = {which: each[max(each if which == "wales" else years)] for which, each in found.items()}
    return directories[0], lookups


def rows(name: str, fetch, where: str = "1=1", order: str = "", **more) -> list[dict]:
    """Every row of a lookup, a thousand at a time."""
    out: list[dict] = []
    while True:
        query = {"where": where, "f": "json", "outFields": "*", "returnGeometry": "false"} | more
        if order:
            query |= {"orderByFields": order, "resultOffset": str(len(out)), "resultRecordCount": "1000"}
        got = asked(f"{SERVICES}/{name}/FeatureServer/0/query?{urllib.parse.urlencode(query)}", fetch, "features")
        out += [{re.sub(r"\d\d(CD|NM)$", r"\1", k): v for k, v in f["attributes"].items()} for f in got["features"]]
        if not got.get("exceededTransferLimit"):
            return out
        if not order:
            raise Refused(f"{name} has more rows than it did")


def tidy(name: str) -> str:
    """The area an authority is for, as it is said after "for"."""
    name = re.sub(r", (City|County) of$", "", name)
    return ("the " if name.startswith(("Isle", "Vale of", "City of")) else "") + name


def lists(lookups: dict[str, str], fetch=keep.fetch) -> tuple[dict, dict[str, int]]:
    """The bodies, council areas, wards and authorities; and the health body each of the ONS's codes is."""
    year = re.match(r"LSOA21_SICBL(\d\d)", lookups["boards"])[1]
    fields = f"LAD{year}CD,LAD{year}NM,ICB{year}CD,ICB{year}NM"
    counted = [{"statisticType": "count", "onStatisticField": "LSOA21CD", "outStatisticFieldName": "n"}]
    pairs = rows(lookups["boards"], fetch, groupByFieldsForStatistics=fields, outStatistics=json.dumps(counted))
    wales = rows(lookups["wales"], fetch)
    counties = rows(lookups["counties"], fetch)
    county = {r["LADCD"]: re.sub(r"^(Inner|Outer) London$", "London", r["CTYNM"].strip()) for r in counties}

    bodies = sorted({r["ICBNM"].strip() for r in pairs}) + sorted({r["LHBNM"].strip() for r in wales})
    at = {name: i for i, name in enumerate(bodies)}
    codes = {r["ICBCD"]: at[r["ICBNM"].strip()] for r in pairs} | {r["LHBCD"]: at[r["LHBNM"].strip()] for r in wales}

    its = collections.defaultdict(set)
    named = {}
    for r in pairs:
        its[r["LADCD"]].add(at[r["ICBNM"].strip()])
        named[r["LADCD"]] = r["LADNM"].strip()
    areas = [[code, named[code], county.get(code, ""), sorted(its[code])] for code in its]
    areas += [[r["UACD"], r["UANM"].strip(), "", [at[r["LHBNM"].strip()]]] for r in wales]
    areas.sort(key=lambda a: (a[1], a[0]))

    # The wards of the areas which cross from one board into another.
    crossing = sorted(code for code in its if len(its[code]) > 1)
    where = lambda lookup: f"LAD{re.search(r'LAD(\d\d)', lookups[lookup])[1]}CD IN ({','.join(repr(c) for c in crossing)})"  # noqa: E731
    small = {r["LSOACD"]: at[r["ICBNM"].strip()] for r in rows(lookups["boards"], fetch, where("boards"), "LSOA21CD")} if crossing else {}
    wards = collections.defaultdict(lambda: collections.defaultdict(set))
    for r in rows(lookups["wards"], fetch, where("wards"), "LSOA21CD") if crossing else []:
        wards[r["LADCD"]][r["WDNM"].strip()].add(small[r["LSOACD"]])
    for code in crossing:
        if set().union(*wards[code].values()) != its[code]:
            raise Refused(f"the wards of {named[code]} do not come to its boards")

    # A county council is the authority for every district in it; elsewhere it is the council itself.
    # Only a county whose code begins E10 has a council: the metropolitan counties and London have none.
    shire = {r["LADCD"] for r in counties if r["CTYCD"].startswith("E10")}
    authority = {code: tidy(county[code] if code in shire else name) for code, name, _, _ in areas}
    authorities = sorted(set(authority.values()), key=lambda name: name.replace("the ", ""))
    place = {name: i for i, name in enumerate(authorities)}
    return {
        "bodies": bodies,
        "areas": areas,
        "wards": {code: [[name, sorted(b)] for name, b in sorted(wards[code].items())] for code in crossing},
        "authorities": authorities,
        "authorityOf": {code: place[name] for code, name in sorted(authority.items())},
    }, codes


def coded(sectors: dict[tuple[str, str], dict[str, int]]) -> dict[str, str]:
    """A line for each first half of a postcode. After it, the digits which can begin the second half,
    each run followed by two characters for the answer: its place in the list in base 36, or one past the
    end for a postcode outside England and Wales. Then the exceptions: the digit, "!", the answer, and
    the pairs of letters it has."""
    two = lambda n: DIGITS[n // 36] + DIGITS[n % 36]  # noqa: E731
    by = collections.defaultdict(dict)
    for (outward, digit), units in sectors.items():
        usual = collections.Counter(units.values()).most_common(1)[0][0]
        others = collections.defaultdict(list)
        for letters, answer in units.items():
            if answer != usual:
                others[answer].append(letters)
        by[outward][digit] = (usual, others)
    out = {}
    for outward, digits in by.items():
        runs = collections.defaultdict(str)
        for digit in sorted(digits):
            runs[digits[digit][0]] += digit
        parts = [outward, *(run + two(answer) for answer, run in runs.items())]
        for digit in sorted(digits):
            parts += [f"{digit}!{two(answer)}{''.join(sorted(letters))}" for answer, letters in digits[digit][1].items()]
        out[outward] = " ".join(parts)
    return out


def packed(units: list[tuple[int, int, int]]) -> tuple[int, int, bytes]:
    """The postcodes of one first half, as build_postcodes.py says."""
    south, west = min(u[1] for u in units), min(u[2] for u in units)
    runs = [bytearray(), bytearray(), bytearray()]
    was = (-1, 0, 0)
    for u in sorted((a, b - south, c - west) for a, b, c in units):
        runs[0] += number(u[0] - was[0] - 1)
        runs[1] += either_way(u[1] - was[1])
        runs[2] += either_way(u[2] - was[2])
        was = u
    return south, west, b"".join(runs)


def postcodes(path: str, listed: dict, codes: dict[str, int]) -> tuple[bytes, str, str, int]:
    """Goes through the Directory. Returns postcodes.bin, the two tables and how many postcodes there are."""
    health: dict[str, str] = {}
    social: dict[str, str] = {}
    at: dict[str, tuple[str, bytes]] = {}
    count = 0
    unknown: collections.Counter = collections.Counter()
    with zipfile.ZipFile(path) as z:
        each = sorted(n for n in z.namelist() if "/multi_csv/" in n and n.endswith(".csv"))
        if len(each) < 100:
            raise Refused(f"the Directory has only {len(each)} postcode areas in it")
        for name in each:
            with z.open(name) as opened:
                lines = csv.reader(io.TextIOWrapper(opened, "utf-8-sig"))
                heads = next(lines)
                # The names of the columns carry the year.
                column = {}
                for wanted in ("pcds", "lad", "ctry", "icb", "sicbl", "lat", "long"):
                    column[wanted] = next((i for i, h in enumerate(heads) if re.fullmatch(rf"{wanted}(\d\dcd)?", h.lower())), None)
                    if column[wanted] is None:
                        raise Refused(f"the Directory has no column called {wanted}")
                P, LAD, CTRY, ICB, SICBL, LAT, LONG = column.values()
                bodies = collections.defaultdict(dict)
                authorities = collections.defaultdict(dict)
                places = collections.defaultdict(list)
                for x in lines:
                    outward, inward = x[P].split(" ")
                    north, east = float(x[LAT]), float(x[LONG])
                    if 49 <= north <= 61.5:
                        places[outward].append((half(inward), round(north * 1e4), round(east * 1e4)))
                    country = x[CTRY][:1]
                    if not country:
                        continue
                    if country in "EW":
                        body = codes.get(x[ICB] if country == "E" else x[SICBL])
                        authority = listed["authorityOf"].get(x[LAD])
                    else:
                        body, authority = len(listed["bodies"]), len(listed["authorities"])
                    if body is None:
                        unknown[x[ICB] if country == "E" else x[SICBL]] += 1
                    else:
                        bodies[outward, inward[0]][inward[1:]] = body
                    # NPT was given up long ago, and its postcodes are in no council's area.
                    if outward == "NPT":
                        continue
                    if authority is None:
                        unknown[x[LAD]] += 1
                    else:
                        authorities[outward, inward[0]][inward[1:]] = authority
            health |= coded(bodies)
            social |= coded(authorities)
            for outward, units in places.items():
                south, west, runs = packed(units)
                at[outward] = (f"{outward} {south} {west} {len(units)} {len(runs)}", runs)
                count += len(units)
    # Some, long ended, were never put in any area.
    none = unknown.pop("", 0)
    if none > count / 100:
        raise Refused(f"{none:,} postcodes are in no area")
    if sum(unknown.values()) > 50:
        raise Refused(f"the postcodes name areas the ONS's lists do not have yet ({', '.join(c for c, _ in unknown.most_common(3))})")
    heads = "\n".join(line for line, _ in at.values()).encode()
    body = b"".join(runs for _, runs in at.values())
    table = lambda lines: "\n".join(lines[o] for o in sorted(lines))  # noqa: E731
    return gzip.compress(len(heads).to_bytes(4, "little") + heads + body, 9, mtime=0), table(health), table(social), count


def believable(now: dict, before: dict) -> None:
    """Boards merge and councils are reorganised, a few at a time. More than that is a bad reading."""
    for which, said, most in (("bodies", "health bodies", 12), ("areas", "council areas", 40), ("authorities", "authorities", 30)):
        if len(before[which]) - len(now[which]) > most or len(now[which]) - len(before[which]) > most:
            raise Refused(f"there are {len(now[which])} {said} where there were {len(before[which])}")
    if now["postcodes"] < before["postcodes"] * 0.99:
        raise Refused(f"there are {now['postcodes']:,} postcodes where there were {before['postcodes']:,}")
    for which in ("health", "social"):
        if now[which].count("\n") < before[which].count("\n") * 0.99:
            raise Refused("a good many postcodes have no area")


def download(item: str, to: str) -> None:
    with urllib.request.urlopen(urllib.request.Request(ITEM.format(item), headers={"User-Agent": keep.ASKING["User-Agent"]}), timeout=120) as sent:
        with open(to, "wb") as f:
            while data := sent.read(1 << 20):
                f.write(data)
    if not zipfile.is_zipfile(to):
        raise Refused("the Directory came only in part")


def differences(before: dict, now: dict) -> list[str]:
    """What is new or gone, for the email."""
    out = []
    for which, said in (("bodies", "health bodies"), ("authorities", "social services areas")):
        gone, new = ([n for n in a[which] if n not in b[which]] for a, b in ((before, now), (now, before)))
        if new:
            out.append(f"MagsHelper now has these new {said}: {'; '.join(new)}.")
        if gone:
            out.append(f"These {said} no longer exist, and MagsHelper no longer has them: {'; '.join(gone)}.")
    was, now_in = ({a[0]: a[1] for a in x["areas"]} for x in (before, now))
    gone, new = [n for c, n in was.items() if n not in now_in.values()], [n for c, n in now_in.items() if n not in was.values()]
    if gone or new:
        out.append(f"The council areas have changed. New: {'; '.join(new) or 'none'}. No longer there: {'; '.join(gone) or 'none'}.")
    return out


def bring(told: Report, have: str | None = None, fetch=keep.fetch, get=download) -> None:
    path = os.path.join(keep.DATA, "areas.json")
    before = read_json(path)
    if not before:
        raise Refused("the areas held cannot be read")
    directory, lookups = latest(fetch)
    edition = re.search(r"\((\w+ \d{4})\)", directory["title"])[1]
    source = {"directory": directory["id"], **lookups}
    told.found = f"The list in use is {edition}, with {before['postcodes']:,} postcodes."
    if before["source"] == source:
        return
    zipped = have or held("onspd.zip")
    try:
        if not have:
            get(directory["id"], zipped)
        listed, codes = lists(lookups, fetch)
        packed_all, health, social, count = postcodes(zipped, listed, codes)
    except zipfile.BadZipFile as e:
        raise Refused(f"the Directory is not whole ({e})") from e
    finally:
        if not have and os.path.exists(zipped):
            os.remove(zipped)
    now = {"format": 1, "edition": edition, "source": source, "postcodes": count, **listed, "health": health, "social": social}
    believable(now, before)
    keep.write_bytes(os.path.join(keep.DATA, "postcodes.bin"), packed_all)
    keep.write_json(path, now)
    if edition != before["edition"]:
        told.change(f"MagsHelper now uses the {edition} list of postcodes in place of the {before['edition']} one. It has {count:,} postcodes, where there were {before['postcodes']:,}.")
    for line in differences(before, now):
        told.change(line)
    told.found = f"The list in use is {edition}, with {count:,} postcodes."


def main() -> None:
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--zip", help="a Postcode Directory already downloaded")
    with Report("areas") as told:
        bring(told, args.parse_args().zip)


if __name__ == "__main__":
    main()
