"""Reads every guideline, and keeps the last good page of each.

The pages are kept as they came and not as main.py read them, so that when what reads them changes,
the ones kept are read again by the same hand as the new. A page that cannot be had, or in which less
is found than in the one kept, is left alone and the one kept is used in its place, and the morning's
email says so. One that has truly lost something stays kept until a person has looked:

    python3 backend/build_data.py --take breach-of-a-community-order

That is run where the site is worked on, and the server has pages of its own. So what was taken is
written down in guidelines_taken.json, which goes to the server with the rest of the code: there the
same reading of the same guideline is taken too.
"""

import gzip
import hashlib
import json
import os
import re
import threading
from concurrent.futures import ThreadPoolExecutor

import keep
import main
from keep import Refused, Report

# The readings a person has taken, by guideline: a digest of each.
TAKEN = os.path.join(keep.HERE, "guidelines_taken.json")

# What the parts of a reading are, to a person.
PARTS = {
    "sections": "the categories", "culpMatrix": "the categories", "selector": "the sentences", "grid": "the sentences",
    "tables": "the sentences", "variants": "the sentences", "outcome": "the sentences", "uplifts": "the uplifts", "aggravating": "the aggravating factors",
    "mitigating": "the mitigating factors", "maxima": "the maximum sentence", "endorsement": "the points", "steps": "the steps",
    "notes": "the explanations of factors",
    "stated": "the aggravating factors", "byOverload": "the sentences", "longerBan": "the sentences", "byImpact": "the categories",
    "byIntent": "the categories",
}  # fmt: skip

# A sentence, in any of the words the guidelines give one in.
_SENTENCE = re.compile(r"custody|community order|\bband [a-f]\b|\bfine\b|discharge|disqualif|\bpoints\b", re.I)


def slug(url: str) -> str:
    return url.rstrip("/").rsplit("/", 1)[-1]


def _kept_at(url: str) -> str:
    return os.path.join(keep.HELD, "pages", slug(url) + ".html.gz")


def _kept(url: str) -> str | None:
    try:
        with gzip.open(_kept_at(url), "rt", encoding="utf-8") as f:
            return f.read()
    except (OSError, EOFError, UnicodeDecodeError):
        return None


def _leaves(part) -> list[str]:
    """Every word and figure in part of a reading."""
    if isinstance(part, dict):
        return [leaf for its in part.values() for leaf in _leaves(its)]
    if isinstance(part, (list, tuple)):
        return [leaf for its in part for leaf in _leaves(its)]
    return [str(part)] if part not in (None, "", False) else []


def tables(data: dict) -> tuple[int, int]:
    """How many sentence tables a reading of a guideline has, and how many starting points in them."""
    stated = [t for t in [*(data.get("variants") or []), data] if any(t.get(k) for k in ("grid", "selector", "outcome"))]
    points = 0
    for table in stated:
        for row in (table.get("grid") or {}).get("cells", []):
            points += sum(bool(cell["startingPoint"]) for cell in row)
        for option in (table.get("selector") or {}).get("options", []):
            points += any(re.match("starting point", k, re.I) for k in option["fields"])
        points += bool((table.get("outcome") or {}).get("startingPoint"))
    return len(stated), points


def lost(before: dict, now: dict) -> str | None:
    """What a new reading has lost that the last one had, if it has: a whole part, one of its tables, its starting
    points, or half the sentences."""
    (had, points), (has, points_now) = tables(before), tables(now)
    if has < had:
        return f"{had - has} of its {had} tables"
    if points and not points_now:
        return "its starting points"
    # One table may be read as another kind once it is laid out anew, so the parts that say the same
    # thing are taken together.
    together: dict[str, list[list[str]]] = {}
    for part in {**before, **now}:
        its = together.setdefault(PARTS.get(part, part), [[], []])
        its[0] += _leaves(before.get(part))
        its[1] += _leaves(now.get(part))
    for said, (was, is_now) in together.items():
        if len(was) > 2 and not is_now:
            return said
        if said == "the sentences":
            count = [sum(1 for leaf in leaves if _SENTENCE.search(leaf)) for leaves in (was, is_now)]
            if count[1] < count[0] / 2:
                return f"{count[0] - count[1]} of its {count[0]} sentences"
    return None


def digest(reading: dict) -> str:
    """Of what is read in a page, and not of the page, which can differ a little each time it is asked for."""
    return hashlib.sha256(json.dumps(reading, sort_keys=True).encode()).hexdigest()


def different(before: dict, now: dict) -> list[str]:
    """Which parts of a guideline have changed."""
    plain = lambda part: json.loads(json.dumps(part))  # noqa: E731
    parts = [PARTS.get(part, part) for part in now if plain(before.get(part)) != plain(now[part])]
    return list(dict.fromkeys(parts))


def read_guidelines(urls: list[str], told: Report, take: list[str]) -> tuple[list[str], dict[str, list[str]]]:
    """Reads each guideline into main.py's own store. Returns those kept as they were, and what has
    changed in the rest."""
    came: dict[str, str] = {}
    why: dict[str, str] = {}
    changed: dict[str, list[str]] = {}
    using = threading.local()
    fetch = main._fetch
    taken = keep.read_json(TAKEN) or {}
    for name in sorted(set(take) - set(map(slug, urls))):
        told.problem(f"There is no guideline “{name}” to take")

    def at_hand(url: str) -> str:
        """In place of fetching: the page being read."""
        return using.page if getattr(using, "url", None) == url else fetch(url)

    def parse(url: str, page: str) -> dict:
        using.url, using.page = url, page
        main.GUIDELINE_FACTORS_CACHE.pop(url, None)
        try:
            return main.fetch_guideline_factors(url)
        finally:
            using.url = None

    def read(url: str) -> None:
        try:
            page = fetch(url)
            if "</html>" not in page[-2000:].lower():
                raise Refused("only part of the page came")
            now = parse(url, page)
        except Exception as e:
            why[url] = keep.reason(e)
            return
        held = _kept(url)
        if held is not None and held != page:
            before = parse(url, held)
            gone = None if slug(url) in take or taken.get(slug(url)) == digest(now) else lost(before, now)
            if gone:
                why[url] = f"{gone} could not be found in the new page"
                return
            changed[url] = different(before, now)
        main.GUIDELINE_FACTORS_CACHE[url] = now
        came[url] = page
        why.pop(url, None)

    main._fetch = at_hand
    try:
        # Four at a time. What fails is tried twice more, once all the rest have been read.
        left = urls
        for _ in range(3):
            with ThreadPoolExecutor(4) as pool:
                list(pool.map(read, left))
            left = list(why)
            if not left:
                break
        if len(left) > len(urls) / 4:
            raise Refused(f"{len(left)} of {len(urls)} guidelines could not be read ({why[left[0]]}). Nothing was changed")
        for url in left:
            held = _kept(url)
            if held is None:
                raise Refused(f"{slug(url)} could not be read ({why[url]}), and none is kept. Nothing was changed")
            main.GUIDELINE_FACTORS_CACHE[url] = parse(url, held)
    finally:
        main._fetch = fetch
    for url in left:
        told.problem(f"Could not update the guideline “{slug(url).replace('-', ' ')}”, so MagsHelper still shows the version it had. The reason: {why[url]}.")
    fresh = {slug(url): digest(main.GUIDELINE_FACTORS_CACHE[url]) for url in came if slug(url) in take}
    if fresh:
        keep.write_json(TAKEN, taken | fresh, lines=True)
    for url, page in came.items():
        if page != _kept(url):
            keep.write_bytes(_kept_at(url), gzip.compress(page.encode(), 6, mtime=0))
    return left, {url: parts for url, parts in changed.items() if parts}
