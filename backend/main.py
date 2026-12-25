"""MagsHelper — FastAPI backend.

Loads CJS_Codes.csv into memory and exposes a lookup/search API.
Fuzzy title search is powered by rapidfuzz so near-misses still match.

Run (from the backend/ directory):
    ./.venv/bin/uvicorn main:app --reload --port 8000

Interactive API docs are then at http://localhost:8000/docs
"""

import csv
import json
import os
import re
import threading
import time
import urllib.request
from contextlib import asynccontextmanager
from datetime import datetime
from urllib.parse import urljoin
from zoneinfo import ZoneInfo

from bs4 import BeautifulSoup, NavigableString
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from rapidfuzz import fuzz, process

import guideline_rules as rules

HERE = os.path.dirname(os.path.abspath(__file__))
CSV_PATH = os.path.join(HERE, "..", "CJS_Codes.csv")
# CJS code -> {"url", "name"} for the matching Sentencing Council guideline.
# Built at startup from the Council's own search index (with this file as cache).
GUIDELINE_MAP_PATH = os.path.join(HERE, "guideline_map.json")
GUIDELINE_SOURCES = (
    "https://www.sentencingcouncil.org.uk/guidelines/magistrates/",
    "https://www.sentencingcouncil.org.uk/guidelines/crown-court/",
)
GUIDELINE_ORIGIN = "https://www.sentencingcouncil.org.uk"
# Skip the live refresh if the cache was written within this window (seconds);
# keeps dev auto-reloads and frequent restarts from re-fetching every time.
GUIDELINE_MAX_AGE = int(os.environ.get("GUIDELINE_MAX_AGE", str(12 * 3600)))

# Fine level -> maximum amount ("3" -> "£1,000"), scraped from the Council's
# own fines page so the figures follow any future change rather than being
# hardcoded here. This file is the offline cache/fallback.
FINE_LEVELS_PATH = os.path.join(HERE, "fine_levels.json")
FINE_LEVELS_SOURCE = (
    "https://www.sentencingcouncil.org.uk/supplementary-information/approach-to-fines/"
)

# Raw CSV column -> API field name.
FIELDS = {
    "CJS Offence Code": "code",
    "Offence Title": "title",
    "Legislation": "legislation",
    "Offence Category Code": "categoryCode",
    "Custodial Indicator": "custodial",
    "Recordable On PNC Indicator": "recordable",
    "DVLA Code": "dvlaCode",
    "Offence Start Date": "startDate",
    "Blocked for use": "blocked",
    "XHB Indicator": "xhb",
    "Offence Class": "offenceClass",
}


# Official meanings of the Offence Category codes, per the CJS Exchange Data
# Standards Catalogue. "kind" is a stable key the frontend maps to an
# icon/colour. Summary categories (CS/CM) are handled separately because they
# split into imprisonable / non-imprisonable via the Custodial Indicator.
OFFENCE_CATEGORY = {
    "CE": ("either_way", "Either way", "Either Way Offence"),
    "CI": ("indictable", "Indictable only", "Indictable Only Offence"),
    "CB": ("breach", "Non-offence breach", "Non-Offence Breach"),
    "CR": ("civil", "Civil (criminal-related)", "Civil Matter (Criminal-Related)"),
    "EF": ("enforcement", "Enforcement — fines", "Fine Enforcement"),
    "EM": ("enforcement", "Maintenance enforcement", "Maintenance Enforcement (Home Account)"),
    "EX": ("enforcement", "Maintenance enforcement", "Maintenance Enforcement (Foreign Account)"),
    "VA": ("civil", "Civil application", "Civil Application"),
    "VP": ("civil", "Civil proceedings", "Civil Proceedings"),
}

# CS/CM are summary; CM carries the extra "Motoring" qualifier.
SUMMARY_CATEGORY = {
    "CS": "",
    "CM": "Motoring ",
}


class Classification(BaseModel):
    kind: str  # summary_imprisonable | summary_non_imprisonable | either_way |
    # indictable | breach | civil | enforcement | unknown
    label: str
    detail: str


def classify(category_code: str, custodial: str = "") -> Classification:
    code = (category_code or "").strip().upper()
    cust = (custodial or "").strip().upper()

    # Summary offences split by whether custody is available.
    if code in SUMMARY_CATEGORY:
        motoring = SUMMARY_CATEGORY[code]
        if cust == "Y":
            return Classification(
                kind="summary_imprisonable",
                label="Summary — imprisonable",
                detail=f"Summary Imprisonable {motoring}Offence",
            )
        return Classification(
            kind="summary_non_imprisonable",
            label="Summary — non-imprisonable",
            detail=f"Summary Non-Imprisonable {motoring}Offence",
        )

    if code in OFFENCE_CATEGORY:
        kind, label, detail = OFFENCE_CATEGORY[code]
        return Classification(kind=kind, label=label, detail=detail)

    return Classification(
        kind="unknown",
        label="Not classified",
        detail="Not Classified",
    )


class Offence(BaseModel):
    code: str
    title: str
    legislation: str = ""
    categoryCode: str = ""
    custodial: str = ""
    recordable: str = ""
    dvlaCode: str = ""
    startDate: str = ""
    blocked: str = ""
    xhb: str = ""
    offenceClass: str = ""
    classification: Classification | None = None
    guidelineUrl: str = ""
    guidelineName: str = ""


class SearchResult(BaseModel):
    code: str
    title: str
    score: float
    hasGuideline: bool = False


class SearchResponse(BaseModel):
    results: list[SearchResult]


class GuidelineLevel(BaseModel):
    label: str
    factors: list[str]


class GuidelineSection(BaseModel):
    title: str  # the grey box's own title, e.g. "Culpability – Type of weapon"
    levels: list[GuidelineLevel]
    # Which side of the sentence table it settles, where its title does not say.
    axis: str | None = None  # "culpability" | "harm"


class GridCell(BaseModel):
    startingPoint: str
    categoryRange: str
    # Points or disqualification, where the guideline gives them by the same categories.
    endorsement: str = ""


class SentenceGrid(BaseModel):
    culpabilities: list[str]  # column labels, e.g. ["A", "B", "C"]
    harms: list[str]  # row labels, e.g. ["Category 1", "Category 2"]
    cells: list[list[GridCell]]  # cells[harm][culpability]


class FlatTable(BaseModel):
    rows: list[list[str]]  # first row is the header


class TextOutcome(BaseModel):
    startingPoint: str
    range: str


class CulpMatrix(BaseModel):
    """Two-stage culpability combination table (e.g. firearms): row level ×
    column level -> final culpability category letter."""

    rowAxis: str  # e.g. "Other culpability factors"
    colAxis: str  # e.g. "Type of weapon"
    rows: list[str]  # e.g. ["High", "Medium", "Lower"]
    cols: list[str]  # e.g. ["1", "2", "3"]
    values: list[list[str]]  # values[row][col] -> "A" | "B" | "C"


class SentenceTable(BaseModel):
    """One of several sentence tables on a guideline's page, where each is for a different form of the
    offence: what it is headed, and what it is picked from."""

    title: str
    # The groups to pick from, where they are not the guideline's own as a whole.
    sections: list[GuidelineSection] | None = None
    grid: SentenceGrid | None = None
    selector: "Selector | None" = None
    outcome: TextOutcome | None = None


class SelectorOption(BaseModel):
    label: str
    factors: list[str] = []  # e.g. the category definition text
    fields: dict[str, str]  # e.g. {"Starting point": "...", "Range": "..."}
    # (culpability, harm) combinations that select this option, parsed from its
    # definition ("Higher culpability and greater harm" -> [["high","greater"]]).
    # None on a side = that side unconstrained. Lets the frontend derive the
    # category from the culpability/harm selections instead of asking again.
    pairs: list[list[str | None]] = []
    # Column-oriented selectors only: this option's column in `Selector.table`,
    # so the table itself can be the thing you click.
    column: int | None = None


class Selector(BaseModel):
    """A choose-one lookup derived from a guideline's sentence table: pick a
    row (or column) and its fields become the outcome."""

    title: str
    showTable: bool = False  # keep the source table visible (e.g. speed lookup)
    options: list[SelectorOption]
    # Column-oriented selectors only: the lookup table the options came from
    # (e.g. speed limit × recorded speed) and the indices of its outcome rows.
    table: FlatTable | None = None
    outcomeRows: list[int] = []


class FactorGroup(BaseModel):
    """One list of step-two factors as the guideline heads it, e.g. "Statutory
    aggravating factors" / "Other aggravating factors"."""

    title: str
    factors: list[str]


class NoteRun(BaseModel):
    text: str
    bold: bool = False
    href: str = ""


class NoteBlock(BaseModel):
    """One paragraph, heading or point of an explanation."""

    kind: str  # "text" | "heading" | "point"
    runs: list[NoteRun]
    # What stands before a point: "•", or its number.
    marker: str = ""
    # Quoted, or set apart as a warning is.
    quote: bool = False
    # How far in it is set, by the lists it is inside.
    depth: int = 0


class FactorNote(BaseModel):
    factor: str
    blocks: list[NoteBlock]


class FactorNotes(BaseModel):
    aggravating: list[FactorNote] = []
    mitigating: list[FactorNote] = []


class UpliftLevel(BaseModel):
    label: str  # e.g. "High level of racial or religious aggravation" / "Category A1"
    factors: list[str] = []  # what puts a case at this level, where the guideline says
    uplift: str  # what the guideline says to do to the sentence at this level


class Uplift(BaseModel):
    """An aggravated form of the offence that the guideline sentences by uplift:
    the basic offence is sentenced first, then increased."""

    kind: str  # "hostility" (racial or religious) | "emergency" | "other"
    title: str
    maximum: str = ""  # the aggravated offence's own maximum, as the guideline states it
    levels: list[UpliftLevel]


class GuidelineStep(BaseModel):
    """One step of the guideline, by its heading: enough to know which steps this
    guideline has, in what order, and where each is on the Council's page."""

    number: int | None = None
    title: str
    anchor: str = ""  # the heading's id on the guideline page, e.g. "header_5"


class GuidelineFactors(BaseModel):
    code: str
    url: str
    name: str
    sections: list[GuidelineSection]
    # Step two: the factors that move the sentence from the starting point.
    aggravating: list[FactorGroup] = []
    mitigating: list[str] = []
    # Aggravated forms of the offence sentenced by uplift, where the guideline has any.
    uplifts: list[Uplift] = []
    steps: list[GuidelineStep] = []
    grid: SentenceGrid | None = None
    tables: list[FlatTable] = []
    outcome: TextOutcome | None = None
    # Motoring offences only: the endorsement/points position, or "Non-endorsable".
    pointsNote: str | None = None
    culpMatrix: CulpMatrix | None = None
    selector: Selector | None = None
    # The sentence tables, where there is more than one and the offence does not settle which. Where it
    # does, that one stands in `sections`, `grid`, `selector` and `outcome` above.
    variants: list[SentenceTable] = []
    # What to ask to settle it.
    question: str = ""
    # The day it takes effect, where that is still to come.
    effectiveFrom: str | None = None
    # An excise penalty, which is not a fine: what the guideline says is payable with it.
    excise: str | None = None
    # The starting point goes up with how far over its weight a vehicle was, which is to be asked.
    byOverload: bool = False
    # A high impact on the victim raises the category of harm by one, which is to be asked.
    byImpact: bool = False
    # Harm goes by what was intended where there was no child, as in most attempts at the offence.
    byIntent: bool = False
    # Standardised maximum penalty, e.g. "7 Years Custody" / "Level 3 Fine
    # (£1,000)" — fine levels carry the current amount from the Council's site.
    maximum: str | None = None


# In-memory stores, populated at startup.
OFFENCES: dict[str, Offence] = {}
# code -> title, used as the rapidfuzz choice set for title search.
TITLE_CHOICES: dict[str, str] = {}
# code -> {"url", "name"} Sentencing Council guideline.
GUIDELINE_MAP: dict[str, dict] = {}
# Fine level digit -> maximum amount, e.g. {"1": "£200", "5": "unlimited"}.
FINE_LEVELS: dict[str, str] = {}


def load_csv() -> None:
    # UK CJS exports are Windows-1252 encoded, not UTF-8.
    with open(CSV_PATH, newline="", encoding="cp1252") as f:
        reader = csv.DictReader(f)
        for row in reader:
            code = (row.get("CJS Offence Code") or "").strip()
            if not code:
                continue
            data = {key: rules.spaced(row.get(raw) or "") for raw, key in FIELDS.items()}
            offence = Offence(
                **data,
                classification=classify(data["categoryCode"], data["custodial"]),
            )
            OFFENCES[code.upper()] = offence
            TITLE_CHOICES[code.upper()] = offence.title
    print(f"Loaded {len(OFFENCES)} offences")
    warn_non_endorsable_summary()


def warn_non_endorsable_summary() -> None:
    """Flag any non-imprisonable summary offence carrying an "NE" DVLA code.

    The committal advice (frontend `summaryReach`) decides whether a
    non-imprisonable summary offence is "punishable with driving
    disqualification" for s.20(4)(a) of the Sentencing Act 2020 by whether it is
    endorsable, i.e. has a DVLA endorsement code. "NE" codes mark the opposite:
    a non-endorsable offence for which disqualification is still recorded (NE99
    sits on taking a vehicle without consent and the like). Every such offence
    is imprisonable today, so the question never arises — the frontend treats an
    NE code as not endorsable and nothing depends on it.

    A non-imprisonable summary offence with an NE code would break that: it may
    be disqualifiable without being endorsable, which the tool cannot tell from
    the data and so would wrongly treat as unable to go to the Crown Court. It
    needs checking against Schedule 2 of the Road Traffic Offenders Act 1988 by
    hand, so say so loudly rather than let it pass unnoticed.
    """
    flagged = [
        o
        for o in OFFENCES.values()
        if o.classification
        and o.classification.kind == "summary_non_imprisonable"
        and o.dvlaCode.upper().startswith("NE")
    ]
    if not flagged:
        return
    print(
        f"WARNING: {len(flagged)} non-imprisonable summary offence(s) carry a "
        'non-endorsable ("NE") DVLA code. The committal advice treats them as '
        "not punishable with driving disqualification under s.20(4)(a) of the "
        "Sentencing Act 2020, which may be wrong - check each against Schedule 2 "
        "of the Road Traffic Offenders Act 1988:"
    )
    for o in flagged:
        print(f"  {o.code} [{o.dvlaCode}] {o.title}")


# ---- Sentencing Council guideline map ----------------------------------------


def _extract_json_array(text: str, marker: str) -> list:
    """Pull the JS array literal that follows `marker` out of an HTML page."""
    start = text.index(marker)
    start = text.index("[", start)
    depth, in_str, esc = 0, False, False
    for i in range(start, len(text)):
        ch = text[i]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
        elif ch == '"':
            in_str = True
        elif ch == "[":
            depth += 1
        elif ch == "]":
            depth -= 1
            if depth == 0:
                return json.loads(text[start : i + 1])
    raise ValueError("unbalanced array")


def _fetch(url: str) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": (
                "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
                "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"
            ),
            "Accept": "text/html,application/xhtml+xml",
            "Accept-Language": "en-GB,en;q=0.9",
        },
    )
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read().decode("utf-8", "replace")


# The words the Council files each guideline under ("shoplifting", "drink driving"), by its address, as last fetched.
GUIDELINE_WORDS: dict[str, list[str]] = {}
# One that only names a section. The offence's own legislation says that, and says it exactly.
_SECTION_WORD = re.compile(r"\b(?:ss?|sch|sections?|schedule|regulation)\.?\s*\(?\d|^\W*\d+\W*$|^section$", re.I)


def guideline_words(name: str, tags: list) -> list[str]:
    """What is worth searching by among a guideline's tags: not a CJS code, a bare section, or its name again."""
    words: dict[str, None] = {}
    for tag in tags:
        word = " ".join(str(tag).lower().split())
        if word and word != name.lower() and word.upper() not in OFFENCES and not _SECTION_WORD.search(word):
            words[word] = None
    return list(words)


def build_guideline_map() -> dict:
    """Fetch the Council's guideline index and map CJS code -> {url, name}.

    A code can be tagged on several guidelines, on none or on the wrong one: which
    it has is settled by guideline_rules.py. Where the facts and not the charge
    decide, all of those it could be are its `choices`, the first standing for
    them. Raises on network/parse failure.
    """
    entries, seen = [], set()
    for src in GUIDELINE_SOURCES:
        for g in _extract_json_array(_fetch(src), "guidelineData"):
            gid = g.get("id")
            if gid is not None and gid not in seen:
                seen.add(gid)
                entries.append(g)

    candidates: dict[str, list] = {}
    known = []
    for g in entries:
        url, tags = g.get("url"), g.get("tags")
        if not url or not isinstance(tags, list):
            continue
        clean_url = GUIDELINE_ORIGIN + str(url).split("?")[0]
        GUIDELINE_WORDS[clean_url] = guideline_words(g.get("name", ""), tags)
        is_mags = isinstance(g.get("courtType"), list) and "Magistrates" in g["courtType"]
        entry = {"url": clean_url, "name": g.get("name", "").strip(), "magistrates": is_mags}
        known.append(entry)
        for tag in tags:
            code = str(tag).strip().upper()
            if code in OFFENCES:
                candidates.setdefault(code, []).append(entry)

    result = {}
    for code, found in rules.choose(OFFENCES, candidates, known).items():
        result[code] = {"url": found[0]["url"], "name": found[0]["name"]}
        if len(found) > 1:
            names = [e["name"] for e in found]
            result[code]["choices"] = [
                {"url": e["url"], "name": e["name"], "label": rules.label_of(e["name"], names)} for e in found
            ]
    return result


def load_json_cache(path: str) -> dict:
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return {}


def write_json_cache(path: str, data: dict) -> None:
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f)
    os.replace(tmp, path)


def _cache_age(path: str) -> float:
    try:
        return time.time() - os.path.getmtime(path)
    except OSError:
        return float("inf")


def refresh_guideline_map() -> None:
    """Rebuild the map from the web; on success swap it in and update the cache.
    Runs in a background thread so it never blocks startup or requests."""
    global GUIDELINE_MAP
    try:
        fresh = build_guideline_map()
        if fresh:
            GUIDELINE_MAP = fresh
            write_json_cache(GUIDELINE_MAP_PATH, fresh)
            print(f"Refreshed guideline map from web: {len(fresh)} codes")
    except Exception as e:  # network/parse issues — keep the cached map
        print(f"Guideline refresh failed ({type(e).__name__}: {e}); using cache")


# ---- Fine levels -------------------------------------------------------------

# A "Level N" label in the first column of the fines page's level table.
_FINE_LEVEL_ROW = re.compile(r"^level\s*(\d+)$", re.I)
# Footnote markers the Council appends to a level's amount.
_FOOTNOTE = "*†‡¹²³"


def _clean_fine_amount(raw: str) -> str:
    """"£1,000" -> "£1,000"; "Unlimited (for offences committed after 13 March
    2015)*" -> "unlimited" (the caveat is too long for an inline parenthetical)."""
    value = re.split(r"\s*\(", raw)[0].strip().strip(_FOOTNOTE).strip()
    return value if "£" in value else value.lower()


def build_fine_levels() -> dict[str, str]:
    """Scrape "Level N -> maximum amount" from the Council's fines page.
    Raises on network failure; returns {} if the page no longer has the table."""
    soup = BeautifulSoup(_fetch(FINE_LEVELS_SOURCE), "html.parser")
    levels: dict[str, str] = {}
    for table in soup.find_all("table"):
        for tr in table.find_all("tr"):
            cells = [c.get_text(" ", strip=True) for c in tr.find_all(["th", "td"])]
            if len(cells) != 2:
                continue
            m = _FINE_LEVEL_ROW.match(cells[0])
            amount = _clean_fine_amount(cells[1]) if m else ""
            if m and amount:
                levels.setdefault(m.group(1), amount)
    return levels


def refresh_fine_levels() -> None:
    """Re-scrape the fine levels; on success swap them in and update the cache."""
    global FINE_LEVELS
    try:
        fresh = build_fine_levels()
        if fresh:
            FINE_LEVELS = fresh
            write_json_cache(FINE_LEVELS_PATH, fresh)
            print(f"Refreshed fine levels from web: {fresh}")
        else:
            print("Fine levels not found on the page; using cache")
    except Exception as e:  # network/parse issues — keep the cached values
        print(f"Fine level refresh failed ({type(e).__name__}: {e}); using cache")


# A fine level named in a maximum statement. "fine" is optional so a level named
# inside a guideline's caveat is caught too, e.g. "(level 4 if motorway)".
_LEVEL_FINE = re.compile(r"\blevel\s*(\d+)(\s+fine)?\b", re.I)


def annotate_fine_levels(maximum: str | None) -> str | None:
    """Capitalise each fine level named and spell out what it is worth: "level 3
    fine (level 4 if motorway)" -> "Level 3 fine (£1,000) (Level 4 (£2,500) if
    motorway)". A level with no scraped figure keeps its label but gains no
    figure."""
    if not maximum:
        return maximum
    # A bare "level N" only means a fine where the statement is about fines;
    # otherwise it could be any other kind of level the caveat mentions.
    if "fine" not in maximum.lower():
        return maximum

    def annotate(m: re.Match) -> str:
        label = f"Level {m.group(1)}" + (" fine" if m.group(2) else "")
        amount = FINE_LEVELS.get(m.group(1))
        return f"{label} ({amount})" if amount else label

    return _LEVEL_FINE.sub(annotate, maximum)


# A cash figure landing next to a guideline caveat, e.g. "level 3 fine (£1,000)
# (level 4 if motorway)".
_ADJACENT_PARENS = re.compile(r"\)\s*\(")


def merge_parentheticals(maximum: str | None) -> str | None:
    """Fold back-to-back brackets into one: "level 3 fine (£1,000) (level 4 if
    motorway)" -> "level 3 fine (£1,000; level 4 if motorway)"."""
    if not maximum:
        return maximum
    return _ADJACENT_PARENS.sub("; ", maximum)


# ---- Guideline factor boxes (culpability / harm) -----------------------------

# url -> {"sections": [...], "grid": ..., "tables": [...]}, parsed on demand
# and cached.
GUIDELINE_FACTORS_CACHE: dict[str, dict] = {}


# A table cell that labels a category, e.g. "Category 1", "Type 2", "A – High
# culpability". Deliberately does NOT match "Category range" / "Starting point"
# cells from Step 2 sentence tables.
_CATEGORY_LABEL = re.compile(r"^(category\s*(\d|[A-Z]\b)|type\s*\d|[A-Z]\s*[–-]|[A-Z]$)", re.I)
# Factor-box titles we surface as selectable sections (vs. aggravating/mitigating
# factor lists, which are also grey boxes but not category selectors). "Factors"
# alone is the sexual-offences pattern (raised harm/culpability lists).
_SECTION_TITLE = re.compile(r"culpab|harm|^factors$", re.I)
# The white-on-grey title style the Council uses for factor-box headers.
_BOX_TITLE_CLASS = "!text-white"


def _list_factors(container) -> list[str]:
    """Collect factor bullets from `container` (a <ul> itself, or an element
    holding <ul>s).

    Only outermost <ul>s are walked and only their direct <li> children become
    factors; a nested list's text stays merged into its parent bullet (e.g.
    "All other cases ... because: X and/or Y") instead of duplicating.
    """
    if getattr(container, "name", None) == "ul":
        uls = [container]
    else:
        uls = [ul for ul in container.find_all("ul") if not ul.find_parent("ul")]
    factors = []
    for ul in uls:
        for li in ul.find_all("li", recursive=False):
            # Without the explanation that folds out of it, where one does.
            text = _factor_text(li) if li.find(_is_dropdown) else li.get_text(" ", strip=True)
            if text:
                factors.append(text)
    return factors


def _levels_from_table(table) -> list[dict]:
    """Parse a category table: each row's first cell is the label, the rest are
    the factor(s). Returns [] if the rows don't look like category rows."""
    levels = []
    heads: list[str] = []
    for tr in table.find_all("tr"):
        cells = tr.find_all(["th", "td"])
        if len(cells) < 2:
            continue
        label = cells[0].get_text(" ", strip=True)
        if not label or not _CATEGORY_LABEL.match(label):
            heads = heads or [_clean(c.get_text(" ", strip=True)) for c in cells]
            continue
        factors = []
        for i, c in enumerate(cells[1:], 1):
            lis = _list_factors(c)
            if lis:
                factors += lis
            else:
                text = c.get_text(" ", strip=True)
                # A sum by itself is what its column is headed.
                if i < len(heads) and re.fullmatch(r"starting point based on", heads[i], re.I) and text.startswith("£"):
                    text = f"{heads[i]} {text}"
                if text:
                    factors.append(text)
        levels.append({"label": label, "factors": factors})
    return levels


def _levels_from_headings(box) -> list[dict]:
    """Parse level headings inside a box, each followed by factor bullets.

    Levels are usually <h4>s ("A – High culpability"), but the sexual-offences
    "Factors" boxes use inner <h3>s — sometimes mixing both levels in one box
    ("Factors indicating raised harm" as <h3>, "…raised culpability" as <h4>) —
    so both tags are treated uniformly. A level's factors may span several
    <ul>s (and intervening <p>s), so collect everything up to the next heading.
    """
    heads = [
        h
        for h in box.find_all(["h3", "h4"])
        # never treat the box's own white-styled title as a level
        if _BOX_TITLE_CLASS not in (h.get("class") or [])
    ]
    levels = []
    for head in heads:
        label = head.get_text(" ", strip=True).rstrip(":")
        if not label:
            continue
        factors = []
        paras = []
        over: list[str] = []
        # Walk forward in document order (lists are not always direct siblings
        # of the heading), stopping at the next heading or the end of the box.
        for el in head.find_all_next(["ul", "p", "h3", "h4"]):
            if el.name in ("h3", "h4"):
                break
            if box not in el.parents:
                break
            if el.name == "p":
                text = el.get_text(" ", strip=True)
                if text:
                    paras.append(text)
                continue
            if el.find_parent("ul"):
                continue  # nested list — merged into its parent bullet already
            if not factors:
                over = paras[:]
            factors += _list_factors(el)
        # Some boxes describe levels in paragraphs rather than bullet lists
        # (e.g. food safety culpability) — use those when no bullets exist.
        # A paragraph over the list is a factor of its own, unless it only leads in to it. One that says what
        # has to be present as well as something in the list is kept.
        alone = [p for p in over if p.upper() != "OR" and (not p.endswith(":") or re.search(r"\bAND\b", p))]
        levels.append({"label": label, "factors": alone + factors or paras})
    return levels


def _find_factor_boxes(soup: BeautifulSoup) -> list[tuple[str, object]]:
    """Locate every grey factor box: a box header <h3> plus its enclosing div.

    Primary heuristic is the Council's white-on-grey title style; if the site's
    styling changes, fall back to any <h3> whose text mentions culpability/harm.
    Returns [(title, box_div), ...] in page order.
    """
    heads = [
        h3
        for h3 in soup.find_all("h3")
        if _BOX_TITLE_CLASS in (h3.get("class") or [])
    ]
    if not heads:  # site restyle fallback
        heads = [
            h3
            for h3 in soup.find_all("h3")
            if _SECTION_TITLE.search(h3.get_text(" ", strip=True))
        ]
    boxes = []
    for h3 in heads:
        box = h3.find_parent("div")
        if box is not None:
            box = box.find_parent("div") or box
        if box is not None:
            boxes.append((h3.get_text(" ", strip=True), box))
    return boxes


def parse_factor_sections(soup: BeautifulSoup) -> list[dict]:
    """Extract each culpability/harm factor box as a section of selectable levels.

    Guidelines vary: one Culpability box or several (e.g. firearms' "Type of
    weapon" + "Other culpability factors"), levels as <h4>+<ul> or as category
    tables inside or just after the box (e.g. theft's value bands).
    """
    boxes = _find_factor_boxes(soup)
    sections = []
    # Merged bucket for heading-less boxes that are themselves a single level
    # (e.g. Voyeurism's separate "Factors indicating raised harm" /
    # "…raised culpability" boxes) — grouped like Exposure's single-box form.
    factors_section = None
    for i, (title, box) in enumerate(boxes):
        if not _SECTION_TITLE.search(title):
            continue
        # Layout 1: heading levels (h3/h4) inside the box.
        levels = _levels_from_headings(box)
        # Layout 2: a category table inside the box.
        if not levels:
            for table in box.find_all("table"):
                levels = _levels_from_table(table)
                if levels:
                    break
        # Layout 3: the first category table after the box, stopping at the
        # next factor box or the next step heading (<h2>) so a section can't
        # swallow another box's table or a Step 2 sentence table.
        if not levels:
            next_box = boxes[i + 1][1] if i + 1 < len(boxes) else None
            for el in box.find_all_next(["table", "div", "h2"]):
                if el.name == "h2" or (next_box is not None and el is next_box):
                    break
                if el.name == "table":
                    levels = _levels_from_table(el)
                    if levels:
                        break
        # Layout 1c: no headings or tables, bullets sit directly in the box —
        # the box itself is one level; merge such boxes into one section.
        if not levels:
            direct = _list_factors(box)
            if direct:
                if factors_section is None:
                    factors_section = {"title": "Factors", "levels": []}
                    sections.append(factors_section)
                factors_section["levels"].append({"label": title, "factors": direct})
            continue
        # Drop factor-less levels unless the label itself is a category (a bare
        # "Category 3" is selectable; a lone descriptive heading is not), then
        # keep the section only if something selectable remains.
        levels = [
            lvl
            for lvl in levels
            if lvl["factors"] or _CATEGORY_LABEL.match(lvl["label"])
        ]
        if levels:
            sections.append({"title": title, "levels": levels})
    if not sections:
        sections = _sections_from_headings(soup)
    notes = _footnotes(soup)
    least = _LEAST_HARM.search(_clean(soup.get_text(" ", strip=True)))
    for section in sections:
        # One guideline heads its box with a sentence, which the levels under it say again.
        if section["title"].lower().startswith("within this guideline culpability"):
            section["title"] = "Culpability"
        for level in section["levels"]:
            level["label"] = mend(level["label"])
            level["factors"] = [_with_note(f, notes) for f in level["factors"]]
            if least and re.search("harm", section["title"], re.I) and level["label"].lower() == f"category {least.group(1)}":
                level["factors"].append("Purchasers or end users put at risk of death or serious physical harm, whatever the value")
    return sections


# Footnotes by which a level is told from the next, or which say when a factor counts: the factor marked, the
# note, and what of it is put in brackets after the factor.
_NOTED: tuple[tuple[str, str, str], ...] = (
    (
        r"use of weapon or weapon equivalent\s*\*",
        r"^\*\s*Examples of a weapon equivalent can include .*a shod foot, use of acid, use of animal",
        "such as a shod foot, acid or an animal",
    ),
    (
        r"^Use of a highly dangerous weapon or weapon equivalent\s*\*",
        r"^\*\s*A highly dangerous weapon can include weapons such as knives and firearms\..*corrosive substances \(such as acid\)",
        "such as a knife, a firearm or acid",
    ),
    (
        r"^Ecstasy\b.*tablets\s*(\*|\(see note below\))",
        r"^\*\s*Ecstasy tablet quantities based on a typical quantity of (\w+) MDMA per tablet",
        r"typically \1 MDMA per tablet",
    ),
    (r"^Cannabis\b.*plants\s*\*", r"^\*+\s*with an (assumed yield of \w+ per plant)", r"\1"),
    (
        r"^(Genuine emergency established|Spiked drinks|Very short distance driven)\s*\*",
        r"^\*\s*(even where not amounting to special reasons)$",
        r"\1",
    ),
)


def _footnotes(soup: BeautifulSoup) -> list[tuple[str, str]]:
    """Which factors a footnote on this page is put with, and in what words."""
    lines = [_clean(el.get_text(" ", strip=True)) for el in soup.find_all(["p", "div", "li"]) if "*" in el.get_text()]
    notes = []
    for factor, note, words in _NOTED:
        found = next((m for line in lines if (m := re.search(note, line))), None)
        if found:
            notes.append((factor, found.expand(words)))
    return notes


def _with_note(factor: str, notes: list[tuple[str, str]]) -> str:
    """A factor with what its footnote says in brackets. A mark left over points at nothing here."""
    words = next((words for marked, words in notes if re.search(marked, factor)), "")
    plain = re.sub(r"^[·•]\s*|\s*(\*+|\(see note below\))$", "", factor)
    return f"{re.sub(r' –(?=\d)', ' – ', plain)} ({words})" if words else plain


# The category that dangerous goods are at least in, whatever they are worth.
_LEAST_HARM = re.compile(
    r"end users are put at risk of death or serious physical harm from counterfeit goods, harm should be at least category (\d)"
)


def _sections_from_headings(soup: BeautifulSoup) -> list[dict]:
    """The culpability and harm groups of a guideline which sets them under plain headings, with no box:
    each heading, and the levels headed under it as far as the next."""
    sections = []
    for h3 in soup.find_all("h3"):
        title = h3.get_text(" ", strip=True).rstrip(":")
        if not re.fullmatch(r"(culpability|harm)( demonstrated by .*)?", title, re.I):
            continue
        levels: list[dict] = []
        for el in h3.find_all_next(["h2", "h3", "h4", "ul"]):
            if el.name in ("h2", "h3"):
                break
            if el.name == "h4":
                levels.append({"label": el.get_text(" ", strip=True).rstrip(":"), "factors": []})
            elif levels and not el.find_parent("ul"):
                levels[-1]["factors"] += _list_factors(el)
        if len(levels) > 1 and all(_CATEGORY_LABEL.match(lvl["label"]) for lvl in levels):
            sections.append({"title": title, "levels": levels})
    return sections


# ---- Step 2: starting point and category range --------------------------------


def _expand_table(table) -> list[list[str]]:
    """Normalize a <table> into a full text matrix, expanding rowspan/colspan
    so every logical cell holds its text (rowspan'd labels repeat downwards)."""
    matrix: list[list[str]] = []
    pending: dict[int, tuple[str, int]] = {}  # col -> (text, rows left)
    for tr in table.find_all("tr"):
        row: list[str] = []
        col = 0

        def fill_pending():
            nonlocal col
            while col in pending:
                text, left = pending[col]
                row.append(text)
                if left <= 1:
                    del pending[col]
                else:
                    pending[col] = (text, left - 1)
                col += 1

        fill_pending()
        for cell in tr.find_all(["th", "td"]):
            fill_pending()
            text = re.sub(r"[\xa0\s]+", " ", cell.get_text(" ", strip=True)).strip()
            rowspan = int(cell.get("rowspan") or 1)
            colspan = int(cell.get("colspan") or 1)
            for _ in range(colspan):
                row.append(text)
                if rowspan > 1:
                    pending[col] = (text, rowspan - 1)
                col += 1
        fill_pending()
        matrix.append(row)
    return matrix


_SP = re.compile(r"^\s*starting point\s*:?\s*", re.I)
_CR = re.compile(r"^\s*category range\s*:?\s*", re.I)

# The Council's wording as it is to be shown away from its page: marks and words that point at a note
# which is not shown with them, a word its markup has split, and an abbreviation.
_MENDS = (
    (re.compile(r"[*†‡¹²³]+"), ""),
    (re.compile(r"\s*[–—-]\s*see note above", re.I), ""),
    (re.compile(r"\s*\(crown court\)", re.I), ""),
    # What is set out below, on the Council's page, is only this.
    (re.compile(r"\s*\(plus any additional periods as set out below\)", re.I), ", plus what is left of the existing disqualification"),
    (re.compile(r"(existing disqualification) OR "), r"\1, OR "),
    (re.compile(r"\bfa ctors\b", re.I), "Factors"),
    (re.compile(r"^disqual\.?\s+2\s*nd offence", re.I), "Disqualification, second offence"),
    (re.compile(r"\bor Risk of\b"), "or risk of"),
)


def mend(text: str) -> str:
    for wrong, right in _MENDS:
        text = wrong.sub(right, text)
    text = re.sub(r"[\xa0\s]+", " ", text).strip()
    return text + ")" if text.count("(") > text.count(")") else text


def _parse_grouped_grid(matrix: list[list[str]]) -> dict | None:
    """Parse a grouped sentence table (e.g. food safety): culpability bands as
    full-width group-header rows, harm rows with SP/Range columns beneath."""
    header = matrix[0]
    if len(header) < 3:
        return None
    if not (
        any("starting point" in c.lower() for c in header)
        and any(re.fullmatch(r"(category\s+)?range", c.strip(), re.I) for c in header)
    ):
        return None
    groups: list[str] = []
    rows_by_group: list[list[tuple[str, list[str]]]] = []
    for row in matrix[1:]:
        cells = [c.strip() for c in row]
        if not any(cells):
            continue
        # Group header: a colspan'd label (every cell identical) or lone first cell.
        if len(set(c for c in cells if c)) == 1 and cells[0]:
            groups.append(cells[0])
            rows_by_group.append([])
            continue
        if not groups or not cells[0]:
            return None  # data before any group header — not this format
        rows_by_group[-1].append((cells[0], cells[1:]))
    if len(groups) < 2 or not all(rows_by_group):
        return None
    harm_labels = [label for label, _ in rows_by_group[0]]
    if any([label for label, _ in g] != harm_labels for g in rows_by_group):
        return None  # inconsistent harm rows across groups
    sp_i = next(i for i, c in enumerate(header) if "starting point" in c.lower()) - 1
    rg_i = next(i for i, c in enumerate(header) if re.fullmatch(r"(category\s+)?range", c.strip(), re.I)) - 1
    cells = []
    for hi in range(len(harm_labels)):
        row = []
        for g in rows_by_group:
            vals = g[hi][1]
            if sp_i >= len(vals) or rg_i >= len(vals):
                return None
            row.append({"startingPoint": mend(vals[sp_i]), "categoryRange": mend(vals[rg_i])})
        cells.append(row)
    return {"culpabilities": groups, "harms": harm_labels, "cells": cells}


# Some guidelines give a starting point which is the whole of the range, and say so.
_POINT_IS_RANGE = re.compile(r"fine band given as the starting point also represents the range", re.I)
# The category a row is for, and what of the row's label goes on to say what puts a case in it.
_ROW_CATEGORY = re.compile(r"^((?:category|harm)\s*\d+)\s*[:–-]?\s*(.*)$", re.I)


def _one_grid(rows: list[list[str]], culps: list[str], labels: int) -> dict | None:
    """The harm × culpability grid of a run of rows, each its label and then a cell to each level of
    culpability, the starting point and the range in one row, in one cell or in two rows."""
    harms: list[str] = []
    details: list[str] = []
    cells: list[list[dict]] = []
    i = 0
    while i < len(rows):
        row = rows[i]
        if not any(_SP.match(c) for c in row):
            i += 1
            continue
        data = row[labels:]
        label, detail = (row[0] if labels else ""), ""
        # Some label cells go on to say what the category is, or append footnotes.
        m = _ROW_CATEGORY.match(label)
        if m:
            label, detail = m.group(1), m.group(2)
        starts = [_SP.sub("", c) for c in data if _SP.match(c)]
        # "Category range" values: same row (single-row layout) or the next.
        ranges = [_CR.sub("", c) for c in data if _CR.match(c)]
        if not ranges and i + 1 < len(rows):
            ranges = [_CR.sub("", c) for c in rows[i + 1][labels:] if _CR.match(c)]
            if ranges:
                i += 1
        # Single-cell layout: "Starting point X Category range Y" together.
        if not ranges and starts and "Category range" in starts[0]:
            split = [s.split("Category range") for s in starts]
            starts = [s[0].strip() for s in split]
            ranges = [s[1].strip(" :") if len(s) > 1 else "" for s in split]
        if len(starts) != len(culps):
            # Malformed row — bail out rather than misreport a sentence.
            return None
        ranges += [""] * (len(starts) - len(ranges))
        harms.append(label or "All cases")
        details.append(detail)
        cells.append([{"startingPoint": mend(s), "categoryRange": mend(r)} for s, r in zip(starts, ranges)])
        i += 1
    if not harms:
        return None
    # One column can be for two levels ("A/B"), which are picked apart.
    for c in range(len(culps) - 1, -1, -1):
        if re.fullmatch(r"[A-Z]/[A-Z]", culps[c]):
            culps = [*culps[:c], *culps[c].split("/"), *culps[c + 1 :]]
            cells = [[*row[: c + 1], dict(row[c]), *row[c + 1 :]] for row in cells]
    # A heading that spans several columns is one level of culpability, not several.
    kept = [
        c
        for c in range(len(culps))
        if c == 0 or culps[c] != culps[c - 1] or any(row[c] != row[c - 1] for row in cells)
    ]
    grid = {
        "culpabilities": [culps[c] for c in kept],
        "harms": harms,
        "cells": [[row[c] for c in kept] for row in cells],
    }
    if any(details):
        grid["details"] = details
    return grid


def read_grids(matrix: list[list[str]], point_is_range: bool = False) -> list[tuple[str, dict]]:
    """The harm × culpability grids of a sentence table, each with what of the table it is for.

    The grid is the table whose cells carry "Starting point …" / "Category range …" pairs, one column
    to each level of culpability. Where its rows are labelled twice over, by the category and by the age
    of the victim, say, it is as many grids as there are ages. Grouped tables (culpability bands as
    header rows) are normalised to the same shape."""
    if not matrix or not matrix[0]:
        return []
    grouped = _parse_grouped_grid(matrix)
    if grouped:
        return [("", grouped)]
    text = " ".join(c for row in matrix for c in row)
    if not re.search(r"starting point", text, re.I) or not (point_is_range or "Category range" in text):
        return []
    first = next((i for i, row in enumerate(matrix) if any(_SP.match(c) for c in row)), None)
    if not first:
        return []
    # Culpability-only grids (e.g. death-by-driving offences, where harm is inherent) have no harm-label
    # column: data starts in column 0.
    labels = next(i for i, c in enumerate(matrix[first]) if _SP.match(c))
    header = [c for c in matrix[first - 1][labels:] if c and c.lower() != "culpability"]
    if not header:
        return []
    rows = matrix[first:]
    parts: list[tuple[str, list[list[str]]]] = [("", rows)]
    if labels == 2:
        seconds = list(dict.fromkeys(r[1] for r in rows))
        if any(r[1] != r[0] for r in rows):
            parts = [(s, [r for r in rows if r[1] == s]) for s in seconds]
    grids = [(part, _one_grid(own, header, labels)) for part, own in parts]
    return [] if any(g is None for _, g in grids) else grids


def parse_sentence_grid(soup: BeautifulSoup) -> dict | None:
    """The first harm × culpability sentence grid on the page."""
    for table in soup.find_all("table"):
        grids = read_grids(_expand_table(table))
        if grids:
            return grids[0][1]
    return None


def parse_flat_tables(soup: BeautifulSoup) -> list[dict]:
    """For guidelines without a harm × culpability grid: collect the offence's
    own sentence table(s) (e.g. speed bands, alcohol readings, a simple
    starting point/range pair), skipping generic reference tables."""
    tables = []
    for table in soup.find_all("table"):
        matrix = _expand_table(table)
        if not matrix or len(matrix[0]) < 2:
            continue
        text = " ".join(c for row in matrix for c in row)
        if not re.search(r"starting point|range|band", text, re.I):
            continue
        # Boilerplate detection on the label column, not the flattened text
        # (cross-cell concatenation produces false matches otherwise):
        first_col = [row[0].strip().lower() for row in matrix if row and row[0]]
        # ...the generic fine-band reference table,
        if any(c.startswith("fine band") for c in first_col):
            continue
        # ...and ancillary-order boilerplate tables.
        if any(c.startswith(("may be made by", "relevant legislation")) for c in first_col):
            continue
        tables.append({"rows": matrix})
        if len(tables) >= 2:
            break
    return tables


# Column headers that carry outcome values in a row-oriented sentence table.
_OUTCOME_COL = re.compile(r"starting point|range|penalty|disqual", re.I)
# Row labels that carry outcome values in a column-oriented table (speeding).
_OUTCOME_ROW = re.compile(r"^(sentencing range|starting point|range|points?\s*/?\s*disqual|disqual)", re.I)


# Normalisation for culpability/harm level words in category definitions.
_PAIR_WORD = {
    "higher": "high",
    "high": "high",
    "medium": "medium",
    "lower": "lesser",
    "lesser": "lesser",
    "low": "lesser",
    "greater": "greater",
    "raised": "raised",
}


def _definition_pairs(definition: str) -> list[list[str | None]]:
    """Parse a category definition into (culpability, harm) key pairs.

    "Higher culpability and greater harm"          -> [["high", "greater"]]
    "Higher culpability and lesser harm OR lower
     culpability and greater harm"                 -> [["high","lesser"], ["lesser","greater"]]
    "Raised harm or raised culpability"            -> [[None,"raised"], ["raised",None]]
    """
    pairs: list[list[str | None]] = []
    for alt in re.split(r"\bor\b", definition, flags=re.I):
        # Negated alternatives ("without raised harm") define the default
        # category — contribute no pair, so the option matches as fallback.
        if re.search(r"\b(without|no|not)\b", alt, re.I):
            continue
        cm = re.search(r"(\w+)\s+culpability", alt, re.I)
        hm = re.search(r"(\w+)\s+harm", alt, re.I)
        ck = _PAIR_WORD.get(cm.group(1).lower()) if cm else None
        hk = _PAIR_WORD.get(hm.group(1).lower()) if hm else None
        if ck or hk:
            pairs.append([ck, hk])
    return pairs


def _definition_map(soup: BeautifulSoup) -> dict[str, str]:
    """Collect 'Category N -> definition' rows from simple two-column tables
    (e.g. 'Category 1 | Raised harm and raised culpability')."""
    defs: dict[str, str] = {}
    for table in soup.find_all("table"):
        m = _expand_table(table)
        if not m or len(m[0]) != 2:
            continue
        rows = [r for r in m if len(r) == 2 and r[0] and r[1]]
        if not rows:
            continue
        if len(rows) > 1 and not re.match(r"^(category|level)\s*\d", rows[0][0].strip(), re.I):
            rows = rows[1:]  # a row of headings
        if all(re.match(r"^(category|level)\s*\d", r[0].strip(), re.I) for r in rows):
            for label, definition in rows:
                defs.setdefault(label.strip(), definition.strip())
    # Or set out as a heading to each with its definition under it.
    for head in soup.find_all("h4"):
        label = head.get_text(" ", strip=True).rstrip(":")
        if re.fullmatch(r"category\s*\d", label, re.I):
            under = head.find_next(["li", "p", "h2", "h3", "h4"])
            said = under.get_text(" ", strip=True) if under and under.name in ("li", "p") else ""
            if re.search(r"culpability\s+and\s+\w+\s+harm", said, re.I):
                defs.setdefault(label, said)
    return defs


# A column which is the sentence itself, and not only the points that go with one.
_SENTENCE_COLUMN = re.compile(r"starting point|\brange\b|^penalty\b|\bpenalty$", re.I)


def read_selector(matrix: list[list[str]], defs: dict[str, str]) -> dict | None:
    """A choose-one selector from a guideline's sentence table.

    Row-oriented tables ("Offence category | Starting point | Range", alcohol
    reading bands, breach compliance levels) become one option per row.
    Column-oriented tables (speeding: bands as columns, 'Sentencing range' /
    'Points/disqualification' as rows) become one option per column, keeping
    the lookup table visible.
    """
    if not matrix or len(matrix[0]) < 2:
        return None

    header = matrix[0]
    # ---- Row-oriented: outcome columns in the header ----
    outcome_cols = [i for i, h in enumerate(header) if _OUTCOME_COL.search(h)]
    # Every column is an outcome (e.g. a bare "Starting Point | Range"
    # pair): the whole table is a single fixed outcome.
    if outcome_cols and len(outcome_cols) == len([h for h in header if h.strip()]) and len(matrix) == 2:
        fields = {
            header[i].strip(): matrix[1][i].strip()
            for i in outcome_cols
            if i < len(matrix[1]) and matrix[1][i].strip()
        }
        if fields:
            return {
                "title": "Sentence",
                "showTable": False,
                "options": [{"label": "All cases", "factors": [], "fields": fields}],
            }
    if outcome_cols and len(matrix) >= 2:
        label_cols = [i for i in range(len(header)) if i not in outcome_cols]
        data_start = 1
        # Sub-header row (e.g. Breath/Blood/Urine under "Level of alcohol")
        sub = None
        if len(matrix) > 2 and all(
            not matrix[1][i].strip() for i in outcome_cols if i < len(matrix[1])
        ) and any(matrix[1][i].strip() for i in label_cols if i < len(matrix[1])):
            sub = matrix[1]
            data_start = 2
        options = []
        for row in matrix[data_start:]:
            if len(row) < len(header):
                continue
            parts = []
            for i in label_cols:
                val = row[i].strip()
                if not val:
                    continue
                name = (sub[i].strip() if sub and i < len(sub) else "") or ""
                parts.append(f"{name} {val}".strip())
            label = " / ".join(parts)
            fields = {
                header[i].strip(): row[i].strip()
                for i in outcome_cols
                if row[i].strip()
            }
            if not label or not fields:
                continue
            options.append(
                {
                    "label": label,
                    "factors": [defs[label]] if label in defs else [],
                    "fields": fields,
                    # Pairs from the definition, or from the label itself
                    # when the label carries the description.
                    "pairs": _definition_pairs(defs.get(label, "") or label),
                }
            )
        if options:
            title = header[label_cols[0]].strip() if label_cols else ""
            if not title and sub:
                title = " / ".join(sub[i].strip() for i in label_cols if sub[i].strip())
            if not title:
                title = "Category"
            return {"title": title, "showTable": False, "options": options}

    # ---- Column-oriented: outcome rows keyed by their first cell ----
    # (never row 0 — that is a row-oriented table's header)
    outcome_rows = [
        i for i, r in enumerate(matrix) if i > 0 and r and _OUTCOME_ROW.match(r[0].strip())
    ]
    if outcome_rows:
        ncols = len(matrix[0])
        options = []
        for j in range(1, ncols):
            fields = {}
            for i in outcome_rows:
                if j < len(matrix[i]) and matrix[i][j].strip():
                    fields[matrix[i][0].strip()] = matrix[i][j].strip()
            if not fields:
                continue
            label = next(iter(fields.values()))
            # `column` lets the frontend make this option's own column of the
            # lookup table clickable, rather than asking for the band twice.
            options.append(
                {"label": label, "factors": [], "fields": fields, "column": j}
            )
        if options:
            return {
                "title": matrix[outcome_rows[0]][0].strip(),
                "showTable": True,
                "options": options,
                "table": {"rows": matrix},
                "outcomeRows": outcome_rows,
            }
    return None


def parse_selector(soup: BeautifulSoup) -> dict | None:
    """The first choose-one sentence table on the page."""
    defs = _definition_map(soup)
    for table in soup.find_all("table"):
        matrix = _expand_table(table)
        found = read_selector(matrix, defs) if _states_sentences(matrix) else None
        if found:
            return found
    return None


# Inline statements on older, table-less guideline pages, e.g.
# "Starting point: Band A fine" / "Offence range: Discharge to Band A fine".
_TEXT_SP = re.compile(r"^starting point\s*:\s*(.+)$", re.I)
_TEXT_RANGE = re.compile(r"^(?:offence\s+)?range\s*:\s*(.+)$", re.I)


def parse_text_outcome(soup: BeautifulSoup) -> dict | None:
    """Last-resort parse for guidelines that state the starting point and range
    as plain paragraphs rather than in any table."""
    sp = rng = None
    for p in soup.find_all(["p", "li"]):
        text = p.get_text(" ", strip=True)
        if sp is None:
            m = _TEXT_SP.match(text)
            if m:
                sp = m.group(1).strip()
        if rng is None:
            m = _TEXT_RANGE.match(text)
            if m:
                rng = m.group(1).strip()
        if sp and rng:
            break
    if sp or rng:
        return {"startingPoint": mend(sp or ""), "range": mend(rng or "")}
    return None


_DRIVER = re.compile(r"^(driver|owner-driver)\s*[*]*\s*:\s*(.+)$", re.I)


def parse_driver_points(soup: BeautifulSoup) -> dict[str, str]:
    """The starting points some motoring guidelines list by who committed the offence: the driver's, and
    the driver's or owner-driver's where it was in the course of a business. A company's is left out:
    nobody sentenced here is one."""
    points: dict[str, str] = {}
    for table in soup.find_all("table"):
        rows = [r[0] for r in _expand_table(table) if r and r[0]]
        if not rows or not re.match(r"starting point\s*:?$", rows[0], re.I):
            continue
        business = False
        for row in rows[1:]:
            if re.search(r"in the course of a business", row, re.I):
                business = True
            m = _DRIVER.match(row)
            if m:
                points.setdefault("business" if business or m.group(1).lower() != "driver" else "driver", mend(m.group(2)))
        if points:
            return points
    return {}


# Cells of a two-stage culpability combination table, e.g. "Culpability category A".
_MATRIX_VAL = re.compile(r"culpability category\s*([A-Z])", re.I)


def parse_culp_matrix(soup: BeautifulSoup) -> dict | None:
    """Parse the culpability combination matrix used by two-stage guidelines
    (e.g. firearms: weapon type × other factors -> final category A/B/C)."""
    for table in soup.find_all("table"):
        if not _MATRIX_VAL.search(table.get_text(" ", strip=True)):
            continue
        m = _expand_table(table)
        first_data = next(
            (i for i, row in enumerate(m) if any(_MATRIX_VAL.search(c) for c in row)),
            None,
        )
        if first_data is None or first_data == 0:
            continue
        header = m[first_data - 1]
        cols = [c for c in header[1:] if c]
        row_axis = header[0]
        col_axis = ""
        if first_data >= 2 and len(m[first_data - 2]) > 1:
            col_axis = m[first_data - 2][1]
        rows: list[str] = []
        values: list[list[str]] = []
        for row in m[first_data:]:
            hits = [_MATRIX_VAL.search(c) for c in row[1:]]
            if not any(hits):
                continue
            if len([h for h in hits if h]) != len(cols):
                return None  # malformed — never guess a sentence
            rows.append(row[0])
            values.append([h.group(1).upper() for h in hits if h])
        if rows and cols:
            return {
                "rowAxis": row_axis,
                "colAxis": col_axis,
                "rows": rows,
                "cols": cols,
                "values": values,
            }
    return None


def parse_maxima(soup: BeautifulSoup) -> list[tuple[str, str]]:
    """Collect the guideline's "Maximum: …" statements in page order, each
    paired with the mode from the nearest preceding "Triable …" statement
    (some guidelines carry different maxima per offence variant)."""
    text = re.sub(r"\s+", " ", soup.get_text(" ", strip=True))
    triables = [(m.start(), m.group(1).lower()) for m in re.finditer(r"Triable\s+([a-z ]{1,40}?)(?:[.,]|Maximum)", text, re.I)]
    terminators = ("Offence range", "Triable", "Maximum", "Step 1", "Step 2", "User guide", "Racially or religiously")
    maxima = []
    for m in re.finditer(r"Maximum\s*:\s*", text):
        # Wide enough for a statement carrying a caveat (theft from a shop runs
        # to ~200 chars); the terminators decide where it actually ends.
        window = text[m.end() : m.end() + 700]
        cut = min((window.find(t) for t in terminators if window.find(t) != -1), default=-1)
        # No recognised terminator — fall back to a conservative slice rather
        # than swallowing whatever follows on the page.
        value = window[: cut if cut != -1 else 150].strip()
        # skip footnote-style sentences ("maximum sentence that applies…")
        if not value or value.lower().startswith("sentence"):
            continue
        mode = ""
        for pos, t in triables:
            if pos < m.start():
                mode = t
            else:
                break
        maxima.append((mode, value))
    return maxima


def normalize_maximum(raw: str) -> str:
    """Standardise a maximum statement: "level X fine", "unlimited fine",
    "X years' Y months' custody" (joined with and/or where combined), phrased as
    the Council writes it.

    Any caveat the guideline attaches is kept verbatim: the low-value
    shoplifting proviso on theft from a shop puts the maximum at 6 months'
    custody in the magistrates' court, so dropping it would misstate the
    position."""
    head, sep, rest = raw.partition("(")
    # Keep the caveat only when it arrived complete — half a proviso misleads.
    caveat = f"({rest.strip()}" if sep and rest.rstrip().endswith(")") else ""
    v = re.split(r",\s*or\b", head)[0]  # "5 years' custody, or 7 years where…" -> first
    v = v.strip(" .;,–-")
    vl = v.lower()
    parts = []
    if re.search(r"\blife\b", vl):
        parts.append("life imprisonment")
    else:
        y = re.search(r"(\d+)\s*years?", vl)
        mo = re.search(r"(\d+)\s*months?", vl)
        w = re.search(r"(\d+)\s*weeks?", vl)
        dur = []
        if y:
            dur.append(f"{y.group(1)} year" + ("s" if y.group(1) != "1" else ""))
        if mo:
            dur.append(f"{mo.group(1)} month" + ("s" if mo.group(1) != "1" else ""))
        if w and not (y or mo):
            dur.append(f"{w.group(1)} week" + ("s" if w.group(1) != "1" else ""))
        if dur and re.search(r"custody|imprisonment|month|year|week", vl):
            # Possessive on the last unit only: "2 years 6 months’ custody".
            dur[-1] += "’" if dur[-1].endswith("s") else "’s"
            parts.append(" ".join(dur) + " custody")
    lvl = re.search(r"level\s*(\d)\s*fine", vl)
    if lvl:
        # "Level" is a designation, like Category or Class elsewhere.
        parts.append(f"Level {lvl.group(1)} fine")
    if "unlimited fine" in vl:
        parts.append("unlimited fine")
    value = " and/or ".join(parts) if parts else v
    return f"{value} {caveat}".strip()


def pick_maximum(maxima: list[tuple[str, str]], category_code: str) -> str | None:
    """Choose the maximum matching the offence's mode of trial; fall back to
    the guideline's headline (first) maximum."""
    if not maxima:
        return None
    cat = (category_code or "").strip().upper()
    want = {"CS": "summar", "CM": "summar", "CE": "either", "CI": "indict"}.get(cat)
    if want:
        for mode, value in maxima:
            if want in mode:
                return normalize_maximum(value)
    return normalize_maximum(maxima[0][1])


# The endorsement position statement on motoring guidelines, e.g.
# "Must endorse and impose 3 – 6 points".
_ENDORSE = re.compile(r"^must\s+(endorse|disqualify|impose\s+\d+\s+penalty points)\b", re.I)


def parse_endorsement(soup: BeautifulSoup) -> str:
    """Find the guideline's endorsement/points statement, if it has one."""
    for el in soup.find_all(["p", "li"]):
        text = el.get_text(" ", strip=True)
        # What it goes on to say of a company, which is nobody sentenced here.
        text = re.sub(r"\s*\(\s*(?:note:\s*)?for limited companies.*$", "", text, flags=re.I | re.S)
        if len(text) < 200 and _ENDORSE.match(text):
            return text
    return ""


def concise_points(statement: str) -> str:
    """Reduce an endorsement statement to just the points/disqualification.

    "Must endorse and impose 3 – 6 points"                  -> "3 – 6 points"
    "Must endorse and may disqualify. If no
     disqualification impose 3 – 6 points"                  -> "May disqualify, or 3 – 6 points"
    "Must endorse and disqualify for at least 12 months"    -> "Disqualify for at least 12 months"
    """
    t = statement.strip()
    t = re.sub(r"^must\s+endorse\s+and\s+", "", t, flags=re.I)
    t = re.sub(r"^must\s+", "", t, flags=re.I)
    t = re.sub(r"\s*\.?\s*if no disqualification\s+impose\s+", ", or ", t, flags=re.I)
    t = re.sub(r"^impose\s+", "", t, flags=re.I)
    # The points, without what follows only on an earlier conviction for the same offence.
    t = re.sub(r"^(\d+)\s+penalty points\b.*$", r"\1 points", t, flags=re.I | re.S)
    t = re.sub(r"(\d)\s*[-–]\s*(\d)", r"\1 – \2", t)
    t = re.sub(r"\s+([.,])", r"\1", t).strip(" .")
    return t[:1].upper() + t[1:] if t else t


def _split_raised_factors(sections: list[dict]) -> list[dict]:
    """Turn a merged "Factors" section (raised harm / raised culpability lists)
    into one present-or-not choice per dimension, so the offence category can
    be derived instead of asked for."""
    out = []
    for s in sections:
        levels = s["levels"]
        if (
            s["title"].strip().lower() == "factors"
            and levels
            and all(re.search(r"raised (harm|culpability)", l["label"], re.I) for l in levels)
        ):
            for l in levels:
                dim = re.search(r"raised (harm|culpability)", l["label"], re.I).group(1).lower()
                out.append(
                    {
                        "title": l["label"],
                        "levels": [
                            {"label": f"Raised {dim}", "factors": l["factors"]},
                            {"label": f"No raised {dim}", "factors": []},
                        ],
                    }
                )
        else:
            out.append(s)
    return out


# ---- Which sentence tables a page has, and what each is for ----------------------

_BLOCKS = ("p", "li", "h1", "h2", "h3", "h4", "h5", "h6", "div", "td", "th", "blockquote", "section")
# A line of the page's running text, which heads nothing.
_RUNNING_TEXT = re.compile(r"^(an adjustment|having determined|the starting points?\b|where [^.]{60}|for offences|note\b|see )", re.I)


def _lines_before(table, most: int = 3) -> list[str]:
    """The lines of text that stand over a table, the nearest first, as far back as the table before it."""
    lines: list[tuple[int, list[str]]] = []
    for el in table.previous_elements:
        if getattr(el, "name", None) == "table":
            break
        if not isinstance(el, NavigableString) or not el.strip() or el.find_parent("table"):
            continue
        over = el.find_parent(_BLOCKS)
        if over.name == "li" or over.find_parent("li"):
            break  # the end of a list heads nothing
        block = id(over)
        if lines and lines[-1][0] == block:
            lines[-1][1].append(str(el))
        elif len(lines) == most:
            break
        else:
            lines.append((block, [str(el)]))
    return [_clean(" ".join(reversed(words))) for _, words in lines]


def _table_heading(table, matrix: list[list[str]]) -> tuple[str, str]:
    """What a sentence table is headed: in its own corner cell ("CLASS A"), or by the line over it, which is
    empty where that is only the text of the page. And all that stands over it, by which what the table is
    for can be told."""
    corner = matrix[0][0].strip()
    if re.match(r"class\s+[A-C]$", corner, re.I):
        return f"Class {corner[-1].upper()}", corner
    lines = _lines_before(table)
    for line in lines:
        line = re.sub(r"\s*Maximum\s*:.*$", "", line, flags=re.I).rstrip(":").strip()
        if line:
            return ("" if len(line) > 330 or _RUNNING_TEXT.match(line) else line), " | ".join(lines)
    return "", ""


# Tables which stand on many pages and state no sentence for the offence itself.
_NOT_THE_SENTENCE = re.compile(
    r"^(fine band|may be made by|relevant legislation|level 1$|racially|high level of rac|category a1$)", re.I
)


def _states_sentences(matrix: list[list[str]]) -> bool:
    if not matrix or not matrix[0]:
        return False
    first_col = [r[0].strip() for r in matrix if r and r[0]]
    if any(_NOT_THE_SENTENCE.match(c) for c in first_col):
        return False
    return not any(re.search(r"sentence uplift|starting point based on", c, re.I) for r in matrix[:1] for c in r)


# One heading of points or disqualification to each level of culpability, apart from the sentences.
def _endorsements(matrix: list[list[str]]) -> dict[str, str] | None:
    head = matrix[0]
    if len(head) != 2 or not re.search(r"culpability", head[0], re.I) or not re.search(r"disqual|points", head[1], re.I):
        return None
    return {row[0].strip().upper(): mend(row[1]) for row in matrix[1:] if len(row) == 2 and row[0].strip()}


_SEVERAL_RANGE = re.compile(r"^(.*?)\s+and\s+(consider\s+)?disqualification\s+(.+)$", re.I)


def _mend_fields(selector: dict) -> dict:
    """What each option leads to, in words that stand by themselves: a disqualification written into
    the range is a field of its own."""
    for option in selector["options"]:
        fields: dict[str, str] = {}
        for name, value in option["fields"].items():
            name, value = mend(name), mend(value)
            also = _SEVERAL_RANGE.match(value) if re.search(r"range", name, re.I) else None
            if also:
                fields[name] = also.group(1)
                fields["Disqualification"] = f"{'Consider disqualification' if also.group(2) else 'Disqualification'} {also.group(3)}"
            else:
                fields[name] = value
        option["fields"] = fields
    return selector


def _letter(label: str) -> str:
    """What identifies a level: "A", "HIGH", "1"."""
    m = re.match(r"^(?:culpability\s+|category\s+|harm\s+)?([A-F]|\d+)\b(?!\w)", label.strip(), re.I)
    if m:
        return m.group(1).upper()
    word = re.search(r"\b(very high|high|medium|low|less|great|deliberate|reckless|negligent)", label, re.I)
    return re.sub("^LOW$", "LESS", word.group(1).upper()) if word else ""


def _alike(labels: list[str], levels: list[dict]) -> list[int] | None:
    """Which of a group's levels each label is, where every one is just one of them."""
    keys = [_letter(lvl["label"]) for lvl in levels]
    words = [re.sub(r"^[A-F]\s*[–—-]\s*", "", lvl["label"]) for lvl in levels]
    found = []
    for label in labels:
        k = _letter(label)
        hits = [i for i, key in enumerate(keys) if k and (key == k or _letter(words[i]) == k)]
        if len(hits) != 1:
            return None
        found.append(hits[0])
    return found if len(set(found)) == len(found) == len(levels) else None


def _culpability(sections: list[dict]) -> dict | None:
    found = [s for s in sections if re.search("culpab", s["title"], re.I)]
    return found[0] if len(found) == 1 else None


def _as_grid(selector: dict, sections: list[dict]) -> dict | None:
    """A table which goes by culpability alone, as a grid of one row, so that what is picked for
    culpability settles it and it is not asked twice."""
    culpability = _culpability(sections)
    if not culpability or selector.get("table") or any(re.search("harm", s["title"], re.I) for s in sections):
        return None
    options = selector["options"]
    if not all({k.lower() for k in o["fields"]} <= {"starting point", "category range", "range"} for o in options):
        return None
    if not _alike([o["label"] for o in options], culpability["levels"]):
        return None
    lower = [{k.lower(): v for k, v in o["fields"].items()} for o in options]
    return {
        "culpabilities": [o["label"] for o in options],
        "harms": ["All cases"],
        "cells": [
            [
                {"startingPoint": f.get("starting point", ""), "categoryRange": f.get("category range") or f.get("range", "")}
                for f in lower
            ]
        ],
    }


def _one_grid_of_several(titled: list[tuple[str, dict]], sections: list[dict]) -> dict | None:
    """Several tables, one to each level of culpability (Deliberate, Reckless …), as the one grid they
    are."""
    culpability = _culpability(sections)
    if not culpability or len(titled) != len(culpability["levels"]):
        return None
    if not _alike([title for title, _ in titled], culpability["levels"]):
        return None
    rows = [[o["label"] for o in sel["options"]] for _, sel in titled]
    if any(r != rows[0] for r in rows):
        return None

    def cell(option: dict) -> dict:
        f = {k.lower(): v for k, v in option["fields"].items()}
        return {"startingPoint": f.get("starting point", ""), "categoryRange": f.get("category range") or f.get("range", "")}

    return {
        "culpabilities": [title for title, _ in titled],
        "harms": rows[0],
        "cells": [[cell(sel["options"][i]) for _, sel in titled] for i in range(len(rows[0]))],
    }


def _harm_defined(soup: BeautifulSoup) -> tuple[str, dict[str, list[str]]]:
    """What each category of harm is, where that is set out in a table and not in one of the grey boxes:
    by value ("Category 1 | £500,000 or more | Starting point based on £1 million"), or by how serious
    and how likely the harm risked was. With what the table is headed."""
    for table in soup.find_all("table"):
        m = _expand_table(table)
        if not m or not m[0]:
            continue
        rows = [r for r in m if len(r) >= 3 and re.match(r"category\s*\d+$", r[0], re.I)]
        if len(rows) > 1 and any("£" in r[1] for r in rows) and not any(_SP.sub("", c) != c and "based on" not in c for r in rows for c in r):
            own = m[0][0] if not re.match(r"category\s*\d", m[0][0], re.I) else ""
            title = own or next(iter(_lines_before(table, 1)), "")
            if not re.search("harm", title, re.I) or len(title) > 120:
                title = "Harm"
            return title, {r[0].lower(): [c for c in r[1:] if c] for r in rows}
        if re.search(r"seriousness of harm", " ".join(m[0]), re.I) and len(m) > 2:
            kinds = [""]
            for cell in table.find_all("tr")[1].find_all(["th", "td"]):
                parts = [_clean(s) for s in cell.find_all(string=True) if s.strip()]
                if parts and parts[0].lower().startswith("level"):
                    kinds.append(f"{parts[0]}: {'; '.join(parts[1:])}")
            if len(kinds) != len(m[0]):
                continue
            defined: dict[str, list[str]] = {}
            for row in m[2:]:
                for kind, cell in zip(kinds[1:], row[1:]):
                    cat = re.match(r"harm category\s*\d+", cell, re.I)
                    if cat:
                        defined.setdefault(cat.group(0).lower(), []).append(f"{row[0]} – {kind}")
            return "Harm", defined
    return "", {}


def _with_harm(sections: list[dict], grid: dict, title: str, defined: dict[str, list[str]]) -> list[dict]:
    """The groups to pick from, with one for harm where the guideline has no box for it but says in a
    table, or in the sentence table itself, what each category is."""
    if len(grid["harms"]) < 2 or any(s.get("axis") == "harm" or re.search("harm", s["title"], re.I) for s in sections):
        return sections
    details = grid.get("details") or [""] * len(grid["harms"])
    levels = []
    for label, detail in zip(grid["harms"], details):
        factors = defined.get(label.lower())
        if not factors and detail:
            factors = [p.strip() for p in re.split(r"\s*(?=Starting point based)", detail) if p.strip()]
        levels.append({"label": label, "factors": [mend(f) for f in factors or []]})
    if not all(lvl["factors"] for lvl in levels):
        return sections
    return [*sections, {"title": title or "Harm", "levels": levels}]


_REFERS = re.compile(r"corresponding category in Table (\d) subject to the maximum sentence of (\d+) years", re.I)
_YEARS = re.compile(r"^(\d+)(?:\s*[–—-]\s*(\d+))? years[’'] custody$", re.I)


def _within(sentence: str, most: int) -> str:
    """A sentence held to a maximum number of years: "10 – 17 years’ custody" is "10 years’ custody"
    where the maximum is 10."""
    m = _YEARS.match(sentence)
    if not m:
        return sentence
    low, high = (min(int(n), most) for n in (m.group(1), m.group(2) or m.group(1)))
    return f"{low} years’ custody" if low == high else f"{low} – {high} years’ custody"


def _borrow_rows(variants: list[dict]) -> None:
    """A table can leave its gravest categories to another of the guideline's: "refer to the corresponding
    category in Table 3 subject to the maximum sentence of 10 years". Those are put in it."""
    for variant in variants:
        m = _REFERS.search(variant["over"])
        other = next((v for v in variants if m and re.match(rf"table {m.group(1)}\b", v["title"], re.I)), None)
        if not other or other is variant or other["grid"]["culpabilities"] != variant["grid"]["culpabilities"]:
            continue
        grid, more, most = variant["grid"], other["grid"], int(m.group(2))
        new = [i for i, harm in enumerate(more["harms"]) if harm not in grid["harms"]]
        details = [g.get("details") or [""] * len(g["harms"]) for g in (more, grid)]
        grid["details"] = [details[0][i] for i in new] + details[1]
        grid["harms"] = [more["harms"][i] for i in new] + grid["harms"]
        grid["cells"] = [
            [{k: _within(v, most) for k, v in cell.items()} for cell in more["cells"][i]] for i in new
        ] + grid["cells"]
        variant["again"] = True


def _with_images(soup: BeautifulSoup, sections: list[dict], grid: dict) -> list[dict]:
    """Indecent images go by what was done with them and by what they show, which one table sets out
    together. Each is a group of its own here, as the sentence table has them."""
    if sections or [c.lower() for c in grid["culpabilities"]] != ["possession", "distribution", "production"]:
        return sections
    defs = next(
        (
            m
            for t in soup.find_all("table")
            if (m := _expand_table(t)) and len(m) == 4 and len(m[0]) == 4 and "Starting point" not in str(m)
        ),
        None,
    )
    if not defs or [r[0] for r in defs[1:]] != grid["harms"]:
        return sections
    notes = {}
    for p in soup.find_all("p"):
        for m in re.finditer(r"\*+\s*((Distribution|Production) includes [^*]+)", _clean(p.get_text(" ", strip=True))):
            notes.setdefault(m.group(2).lower(), m.group(1).strip())
    return [
        {
            "title": "Offence",
            "axis": "culpability",
            "levels": [{"label": c, "factors": [notes[c.lower()]] if c.lower() in notes else []} for c in grid["culpabilities"]],
        },
        {
            "title": "Offence category",
            "axis": "harm",
            "levels": [
                {
                    "label": row[0],
                    "factors": [
                        s[:1].upper() + s[1:]
                        for s in re.split(r"(?<=\.)\s+", re.sub(r"\bPossession of (\w)", r"\1", row[1]))
                        if s
                    ],
                }
                for row in defs[1:]
            ],
        },
    ]


def parse_sentence_tables(soup: BeautifulSoup, sections: list[dict]) -> dict:
    """Every sentence table on the page. Where there is one, or several which are one between them, it is
    the guideline's `grid` or `selector`. Where there are several, each for a different form of the
    offence, they are its `variants`, each under its own heading."""
    defs = _definition_map(soup)
    point_is_range = bool(_POINT_IS_RANGE.search(soup.get_text(" ", strip=True)))
    # Each with its heading, and with all that stands over it.
    grids: list[tuple[str, str, dict]] = []
    selectors: list[tuple[str, str, dict]] = []
    endorsed: dict[str, str] | None = None
    for table in soup.find_all("table"):
        # Inside a list it is part of what is said of a factor.
        if table.find_parent(["table", "li"]):
            continue
        matrix = _expand_table(table)
        if not _states_sentences(matrix):
            continue
        heading, over = _table_heading(table, matrix)
        found = read_grids(matrix, point_is_range)
        if found:
            grids += [(part or heading, part or over, grid) for part, grid in found]
            continue
        endorsed = endorsed or _endorsements(matrix)
        selector = read_selector(matrix, defs)
        if selector and (not selectors or _SENTENCE_COLUMN.search(" ".join(matrix[0]))):
            selectors.append((heading, over, _mend_fields(selector)))

    title, defined = _harm_defined(soup)
    if grids:
        if endorsed:
            for *_, grid in grids:
                for row in grid["cells"]:
                    for level, cell in zip(grid["culpabilities"], row):
                        cell["endorsement"] = endorsed.get(level.upper(), "")
        variants = []
        for heading, over, grid in grids:
            own = _with_images(soup, _with_harm(sections, grid, title, defined), grid)
            variants.append({"title": heading, "over": over, "sections": own, "grid": grid, "selector": None})
        _borrow_rows(variants)
        for variant in variants:
            variant["sections"] = _with_harm(sections, variant["grid"], title, defined) if variant.pop("again", False) else variant["sections"]
            variant["grid"].pop("details", None)
    elif selectors:
        whole = (
            _one_grid_of_several([(heading, sel) for heading, _, sel in selectors], sections)
            if len(selectors) > 1
            else _as_grid(selectors[0][2], sections)
        )
        variants = (
            [{"title": "", "over": "", "sections": sections, "grid": whole, "selector": None}]
            if whole
            else [
                {"title": heading, "over": over, "sections": sections, "grid": None, "selector": sel}
                for heading, over, sel in selectors
            ]
        )
    else:
        variants = _by_driver(soup)
    excise = parse_excise(soup)
    if excise:
        _as_excise(variants, parse_text_outcome(soup))
    return {"variants": variants, "excise": excise}


def _by_driver(soup: BeautifulSoup) -> list[dict]:
    """The outcome of a guideline which has no table to pick from: as it is written, or, where a driver
    in the course of a business starts somewhere else, one for each."""
    stated = parse_text_outcome(soup)
    points = parse_driver_points(soup)
    if not points or not stated:
        return []
    each = {who: {**stated, "startingPoint": point} for who, point in points.items()}
    if points.get("business", points.get("driver")) == points.get("driver", points.get("business")):
        return [_only_outcome("", next(iter(each.values())))]
    return [_only_outcome("Yes", each["business"]), _only_outcome("No", each["driver"])]


def _only_outcome(title: str, outcome: dict) -> dict:
    return {"title": title, "over": title, "sections": [], "grid": None, "selector": None, "outcome": outcome}


def parse_excise(soup: BeautifulSoup) -> str | None:
    """What a guideline for an excise penalty, which is not a fine, says is payable with it."""
    if not re.search(r"classed as an excise penalty rather than a fine", soup.get_text(" ", strip=True), re.I):
        return None
    for p in soup.find_all("p"):
        text = _clean(p.get_text(" ", strip=True))
        if re.match(r"the vehicle excise duty lost must be awarded", text, re.I):
            return re.sub(r"\s*\(.*$", "", text)
    return ""


def _as_excise(variants: list[dict], stated: dict | None) -> None:
    """Says of each band that it is of an excise penalty, and gives the range the guideline states for
    the offence, its table having only the starting points."""
    for variant in variants:
        for option in (variant["selector"] or {}).get("options", []):
            bands = {k: f"{v} excise penalty" for k, v in option["fields"].items() if re.fullmatch(r"band [a-f]", v, re.I)}
            option["fields"].update(bands)
            if bands and stated and stated["range"]:
                option["fields"]["Range"] = stated["range"]


# ---- Step two factors, and the steps after it ----------------------------------

# The two grey boxes of step two, by their titles.
# Most guidelines call them "Factors increasing seriousness" and "Factors reducing
# seriousness or reflecting personal mitigation"; the sexual offences guidelines
# call them plainly "Aggravating factors" and "Mitigating factors".
_AGGRAVATING_BOX = re.compile(r"increasing seriousness|^aggravating factors", re.I)
_MITIGATING_BOX = re.compile(r"reducing seriousness|personal mitigation|^mitigating factors", re.I)


def _is_dropdown(el) -> bool:
    """One of the Council's expanding explanations: a <div> that opens with the
    <button> naming it and holds the explanation after it."""
    if getattr(el, "name", None) != "div":
        return False
    kids = [c for c in el.children if getattr(c, "name", None)]
    return len(kids) >= 2 and kids[0].name == "button"


def _clean(text: str) -> str:
    """Its words, without the point the Council has sometimes typed before one of a list."""
    return re.sub(r"[\xa0\s]+", " ", text).strip().removeprefix("· ")


def _factor_text(li) -> str:
    """A factor as the guideline lists it: its own words, without the expanded
    explanation that folds out of it. The explanation runs to pages and is the
    General guideline's, not this one's — the label is what the bench ticks."""
    parts: list[str] = []
    for node in li.children:
        name = getattr(node, "name", None)
        if name is None:
            parts.append(str(node))
        elif _is_dropdown(node):
            button = next(c for c in node.children if getattr(c, "name", None))
            parts.append(button.get_text(" ", strip=True))
        elif name in ("ul", "ol"):
            # Sub-points of the factor stay part of it.
            subs = [_factor_text(s) for s in node.find_all("li", recursive=False)]
            parts.append("; ".join(s for s in subs if s))
        elif node.find(_is_dropdown):
            button = node.find("button")
            parts.append(button.get_text(" ", strip=True) if button else "")
        else:
            parts.append(node.get_text(" ", strip=True))
    text = _clean(" ".join(p for p in parts if p))
    # The label and what trails it meet at a comma the markup leaves a space before.
    return re.sub(r"\s+([,.;:])", r"\1", text).strip(" ;")


def _box_factor_groups(box, fallback: str, noted: list[tuple[str, str]]) -> list[dict]:
    """The factor lists of one step-two box, each under the <h4> that heads it.
    Only the box's own lists: anything inside a list item is a factor's sub-points
    or its expanded explanation."""
    groups: list[dict] = []
    current: dict | None = None
    for el in box.find_all(["h4", "ul"]):
        if el.find_parent("li") or el.find_parent(_is_dropdown):
            continue
        if el.name == "h4":
            title = el.get_text(" ", strip=True).rstrip(":").strip()
            current = {"title": title or fallback, "factors": []}
            groups.append(current)
            continue
        if current is None:
            current = {"title": fallback, "factors": []}
            groups.append(current)
        for li in el.find_all("li", recursive=False):
            text = _with_note(_factor_text(li), noted)
            if text and text not in current["factors"]:
                current["factors"].append(text)
    return [g for g in groups if g["factors"]]


def parse_step_factors(soup: BeautifulSoup) -> tuple[list[dict], list[str]]:
    """The aggravating factors, grouped as the guideline groups them, and the
    mitigating factors."""
    aggravating: list[dict] = []
    mitigating: list[str] = []
    noted = _footnotes(soup)
    for title, box in _find_factor_boxes(soup):
        if _AGGRAVATING_BOX.search(title):
            aggravating += _box_factor_groups(box, "Aggravating factors", noted)
        elif _MITIGATING_BOX.search(title):
            for group in _box_factor_groups(box, "Mitigating factors", noted):
                mitigating += [f for f in group["factors"] if f not in mitigating]
    return aggravating, mitigating


# ---- What the Council says about each factor ---------------------------------------

GENERAL_GUIDELINE = "https://www.sentencingcouncil.org.uk/guidelines/general-guideline-overarching-principles/"

_NOTE_BLOCKS = ("p", "div", "blockquote", "ul", "ol", "table", "tr", "h2", "h3", "h4", "h5", "h6")


def _note_blocks(panel, base: str) -> list[dict]:
    """An explanation as the paragraphs, headings and points it is made of, each in runs of
    plain, bold and linked words. Sent as that and not as the page's own markup, so nothing
    of the page's but its words is ever put on ours."""
    blocks: list[dict] = []

    def close(runs: list[dict], **block) -> bool:
        joined: list[dict] = []
        for run in runs:
            text = re.sub(r"[\xa0\s]+", " ", run["text"])
            if joined and joined[-1]["text"].endswith(" "):
                text = text.lstrip()
            elif not joined:
                text = text.lstrip()
            if not text:
                continue
            if joined and joined[-1]["bold"] == run["bold"] and joined[-1]["href"] == run["href"]:
                joined[-1]["text"] += text
            else:
                joined.append({**run, "text": text})
        if joined:
            joined[-1]["text"] = joined[-1]["text"].rstrip()
        if not any(run["text"].strip() for run in joined):
            return False
        blocks.append({"kind": "text", "marker": "", "quote": False, "depth": 0, **block, "runs": joined})
        return True

    def inline(node, bold: bool, href: str) -> list[dict]:
        if getattr(node, "name", None) is None:
            return [{"text": str(node), "bold": bold, "href": href}]
        if node.name == "br":
            return [{"text": " ", "bold": bold, "href": href}]
        if node.name in ("svg", "script", "style"):
            return []
        if node.name == "a" and node.get("href"):
            link = urljoin(base, node["href"])
            href = link if link.startswith(("http://", "https://")) else href
        bold = bold or node.name in ("strong", "b")
        return [run for child in node.children for run in inline(child, bold, href)]

    def walk(node, quote: bool, depth: int, marker: str = "") -> None:
        runs: list[dict] = []

        def flush(kind: str = "") -> None:
            nonlocal runs, marker
            if close(runs, kind=kind or ("point" if marker else "text"), marker=marker, quote=quote, depth=depth):
                # Only the first of an item's paragraphs carries its mark.
                marker = ""
            runs = []

        for child in node.children:
            name = getattr(child, "name", None)
            if name in ("ul", "ol"):
                flush()
                items = child.find_all("li", recursive=False)
                first = int(child.get("start") or 1) if str(child.get("start") or 1).isdigit() else 1
                for i, item in enumerate(items):
                    walk(item, quote, depth + 1, f"{first + i}." if name == "ol" else "•")
            elif name in ("h2", "h3", "h4", "h5", "h6"):
                flush()
                close(inline(child, False, ""), kind="heading", quote=quote, depth=depth)
            elif name == "tr":
                flush()
                cells = [_clean(c.get_text(" ", strip=True)) for c in child.find_all(["td", "th"], recursive=False)]
                close([{"text": " – ".join(c for c in cells if c), "bold": False, "href": ""}], quote=quote, depth=depth)
            elif name is not None and (name in _NOTE_BLOCKS or child.find(_NOTE_BLOCKS)):
                flush()
                walk(child, quote or name == "blockquote", depth, marker)
                marker = ""
            else:
                runs += inline(child, False, "")
        flush()

    walk(panel, False, 0)
    return blocks


def parse_factor_notes(soup: BeautifulSoup, url: str) -> dict[str, dict[str, list[dict]]]:
    """What folds out of each step-two factor, by the factor as it is listed: the aggravating
    ones and the mitigating ones apart."""
    notes: dict[str, dict[str, list[dict]]] = {"aggravating": {}, "mitigating": {}}
    noted = _footnotes(soup)
    for title, box in _find_factor_boxes(soup):
        side = (
            "aggravating" if _AGGRAVATING_BOX.search(title) else "mitigating" if _MITIGATING_BOX.search(title) else None
        )
        if side is None:
            continue
        for li in box.find_all("li"):
            if li.find_parent("li") or li.find_parent(_is_dropdown):
                continue
            blocks: list[dict] = []
            for fold in li.find_all(_is_dropdown):
                if fold.find_parent(_is_dropdown):
                    continue
                kids = [c for c in fold.children if getattr(c, "name", None)]
                for panel in kids[1:]:
                    blocks += _note_blocks(panel, url)
            factor = _with_note(_factor_text(li), noted)
            if factor and blocks:
                notes[side].setdefault(factor, blocks)
    return notes


_STEP_HEADING = re.compile(r"^steps?\s*(\d+)(?:\s*and\s*\d+)?\s*[–—-]\s*(.+)$", re.I)


def _step_headings(soup: BeautifulSoup) -> list:
    return [h for h in soup.find_all("h2") if (h.get("id") or "").startswith("header_")]


# Headings in the run of steps which are not part of the sentencing exercise.
_NOT_A_STEP = re.compile(r"^structure, ranges and starting points$", re.I)


def parse_steps(soup: BeautifulSoup) -> list[dict]:
    """The guideline's steps in order, by their headings.

    A heading with no step number is kept where it sits, unnumbered: the sexual
    offences guidelines put "Automatic orders on conviction" between two numbered
    steps, and the drink-driving ones set their disqualification rules out under
    headings of their own. Each is something the bench has to turn to."""
    steps = []
    for h in _step_headings(soup):
        text = _clean(h.get_text(" ", strip=True))
        if not text or _NOT_A_STEP.match(text):
            continue
        m = _STEP_HEADING.match(text)
        # The Council's markup sometimes splits a word across elements ("starti ng
        # p oint"), which only a numbered step can be safely mended for: its titles
        # come from a small known set, matched loosely by whoever reads them.
        steps.append(
            {
                "number": int(m.group(1)) if m else None,
                "title": (m.group(2) if m else re.sub(r"^\d+\s+", "", text)).strip(),
                "anchor": h.get("id") or "",
            }
        )
    return steps


_UPLIFT_STEP = re.compile(r"aggravated offence", re.I)
_UPLIFT_COLUMN = re.compile(r"sentence uplift", re.I)


def _cell_points(cell) -> list[str]:
    """What a table cell lists, one point to an entry."""
    points = _list_factors(cell)
    if not points:
        # An empty <p> is common padding in these cells, so drop it before deciding
        # whether the paragraphs said anything.
        points = [t for t in (_clean(p.get_text(" ", strip=True)) for p in cell.find_all("p")) if t]
        # The first of them can stand by itself, before any paragraph.
        first = cell.find("p", recursive=False)
        if points and first:
            before = [n if isinstance(n, NavigableString) else n.get_text(" ", strip=True) for n in first.previous_siblings]
            alone = _clean(" ".join(reversed(before)))
            points = [alone, *points] if alone else points
    if not points:
        points = [_clean(cell.get_text(" ", strip=True))]
    # The markup leaves a space before a full stop that follows words in bold.
    return [re.sub(r"\s+([,.;:])", r"\1", p) for p in points if p]


def _sentence_case(label: str) -> str:
    """"HIGH LEVEL OF RACIAL OR RELIGIOUS AGGRAVATION" -> "High level of racial or
    religious aggravation"; a label already in mixed case is left alone."""
    return label.capitalize() if label.isupper() else label


def parse_uplifts(soup: BeautifulSoup) -> list[dict]:
    """The aggravated forms of the offence the guideline sentences by uplift.

    They are a step of their own ("Aggravated offences"), holding one table to
    each form: the racially or religiously aggravated offence as alternating rows
    — a level and the words "Sentence uplift", then what marks that level and
    what the uplift is — and the emergency-worker offence as a row to each
    category of the basic offence."""
    heads = _step_headings(soup)
    uplifts: list[dict] = []
    for i, h in enumerate(heads):
        if not _UPLIFT_STEP.search(h.get_text(" ", strip=True)):
            continue
        end = heads[i + 1] if i + 1 < len(heads) else None
        heading = ""
        maximum = ""
        for el in h.find_all_next(["h2", "h3", "h4", "blockquote", "p", "table"]):
            if el is end or (el.name == "h2" and el is not h):
                break
            if el.find_parent("table"):
                continue
            if el.name in ("h3", "h4", "blockquote"):
                text = _clean(el.get_text(" ", strip=True))
                # A heading names the form of the offence; the double-counting
                # caution is set as a quotation too, and names nothing.
                if text and not text.lower().startswith("care should be taken"):
                    heading, maximum = text, ""
                continue
            if el.name == "p":
                text = _clean(el.get_text(" ", strip=True))
                if text.lower().startswith("maximum sentence"):
                    maximum = text
                continue
            rows = [tr.find_all(["th", "td"]) for tr in el.find_all("tr")]
            rows = [r for r in rows if len(r) == 2]
            levels: list[dict] = []
            if rows and _UPLIFT_COLUMN.search(rows[0][1].get_text(" ", strip=True)):
                for head, body in zip(rows[0::2], rows[1::2]):
                    levels.append(
                        {
                            "label": _sentence_case(_clean(head[0].get_text(" ", strip=True))),
                            "factors": _cell_points(body[0]),
                            "uplift": " ".join(_cell_points(body[1])),
                        }
                    )
            else:
                for label, body in rows:
                    levels.append(
                        {
                            "label": _clean(label.get_text(" ", strip=True)),
                            "factors": [],
                            "uplift": " ".join(_cell_points(body)),
                        }
                    )
            levels = [lvl for lvl in levels if lvl["label"] and lvl["uplift"]]
            if not levels:
                continue
            about = f"{heading} {levels[0]['label']}".lower()
            kind = (
                "emergency"
                if "emergency worker" in about
                else "hostility"
                if re.search(r"racial|religious", about)
                else "other"
            )
            uplifts.append(
                {
                    "kind": kind,
                    "title": _sentence_case(heading),
                    "maximum": maximum,
                    "levels": levels,
                }
            )
    return uplifts


# Factors which a guideline states in its running text and not among its factors, and in what words.
_STATED: tuple[tuple[str, str], ...] = (
    (
        r"owner-driver the court should consider an uplift of at least 25 per cent|uplift of at least 25 per cent for an owner-driver",
        "Owner-driver, in the course of a business (at least 25% more)",
    ),
    (
        r"fine may be appropriate where there was a high level of traffic or pedestrians in the vicinity",
        "High level of traffic or pedestrians in the vicinity",
    ),
    (r"aggravating factor if no licence ever held", "No licence ever held"),
)


def parse_said(soup: BeautifulSoup) -> dict:
    """What a guideline says in its running text that bears on where a sentence starts."""
    text = _clean(soup.get_text(" ", strip=True)).replace("t he court", "the court")

    def says(words: str) -> bool:
        return bool(re.search(words, text, re.I))

    return {
        "stated": [factor for words, factor in _STATED if says(words)],
        "byOverload": says(r"up to and including 10 per cent\. Each additional one per cent of overload increases penalty by 10 per cent"),
        "byImpact": says(r"High impact [–-] move up a category; if in category 1 move up the range"),
        "byIntent": says(r"child victim (who )?does not exist"),
    }


_GROSSLY = re.compile(
    r"driving grossly in excess of the speed limit the court should consider a disqualification in excess of (\d+) days", re.I
)


def _longer_ban(soup: BeautifulSoup, selector: dict | None) -> bool:
    """Puts beside the longest disqualification in a table of speeds that it can be longer, where the page says
    so under the table. Whether it does."""
    said = _GROSSLY.search(_clean(soup.get_text(" ", strip=True)))
    if not said or not selector:
        return False
    most = re.compile(rf"(Disqualify \d+\s*[–-]\s*{said.group(1)} days)\s+(?=OR\b)")

    def longer(text: str) -> str:
        return most.sub(r"\1, or longer if grossly in excess of the speed limit, ", text)

    before = json.dumps(selector)
    for option in selector["options"]:
        option["fields"] = {k: longer(v) for k, v in option["fields"].items()}
    if selector.get("table"):
        selector["table"]["rows"] = [[longer(c) for c in row] for row in selector["table"]["rows"]]
    return json.dumps(selector) != before


def _aggravating(data: dict) -> list[dict]:
    """A guideline's aggravating factors, with any it states apart from them. Those which are statutory go
    without saying in a guideline that lists none, and are said where it then has one."""
    groups, stated = data["aggravating"], data.get("stated") or []
    if not stated:
        return groups
    if not groups:
        general = fetch_guideline_factors(GENERAL_GUIDELINE)["aggravating"]
        groups = [
            {**g, "factors": [f for f in g["factors"] if not re.search("emergency worker", f, re.I)]}
            for g in general
            if g["title"].lower().startswith("statutory")
        ]
    other = next((g for g in groups if g["title"].lower().startswith("other")), None)
    if other is None:
        return [*groups, {"title": "Other aggravating factors", "factors": stated}]
    return [{**g, "factors": [*g["factors"], *stated]} if g is other else g for g in groups]


_EFFECTIVE = re.compile(r"^effective from:?\s*(\d{1,2})[/ ](\w+)[/ ](\d{4})", re.I)


def parse_effective(soup: BeautifulSoup) -> str | None:
    """The day a guideline takes effect ("Effective from 01 January 2027"), as 2027-01-01."""
    for p in soup.find_all("p"):
        m = _EFFECTIVE.match(_clean(p.get_text(" ", strip=True)))
        if m:
            day, month, year = m.groups()
            for form in ("%d %B %Y", "%d %b %Y", "%d %m %Y"):
                try:
                    return datetime.strptime(f"{day} {month} {year}", form).date().isoformat()
                except ValueError:
                    continue
    return None


def is_to_come(data: dict) -> bool:
    """Whether a guideline was published before it takes effect, and has yet to."""
    return (data.get("effectiveFrom") or "") > datetime.now(ZoneInfo("Europe/London")).date().isoformat()


def fetch_guideline_factors(url: str) -> dict:
    """Fetch and parse a guideline's factor sections and sentence levels (cached)."""
    if url in GUIDELINE_FACTORS_CACHE:
        return GUIDELINE_FACTORS_CACHE[url]
    soup = BeautifulSoup(_fetch(url), "html.parser")
    sections = parse_factor_sections(soup)
    stated = parse_sentence_tables(soup, sections)
    variants = stated["variants"]
    # One sentence table is the guideline's own. Several are kept apart, for the offence to settle.
    only = variants.pop() if len(variants) == 1 else None
    sections = only["sections"] if only and (only["grid"] or only["selector"]) else sections
    grid = only["grid"] if only else None
    selector = only["selector"] if only else None
    if selector and any(o.get("pairs") for o in selector["options"]):
        sections = _split_raised_factors(sections)
    tables = [] if (variants or grid or (selector and not selector["showTable"])) else parse_flat_tables(soup)
    # A column-oriented selector renders its own lookup table, so don't list it twice.
    if selector and selector.get("table"):
        tables = [t for t in tables if t["rows"] != selector["table"]["rows"]]
    # Text-stated outcome: only when nothing structured was found at all.
    outcome = only.get("outcome") if only else None
    if not (variants or grid or selector or tables or outcome):
        outcome = parse_text_outcome(soup)
    aggravating, mitigating = parse_step_factors(soup)
    data = {
        "sections": sections,
        "aggravating": aggravating,
        "mitigating": mitigating,
        "notes": parse_factor_notes(soup, url),
        "uplifts": parse_uplifts(soup),
        "steps": parse_steps(soup),
        "grid": grid,
        "selector": selector,
        "tables": tables,
        "outcome": outcome,
        "variants": variants,
        "excise": stated["excise"],
        **parse_said(soup),
        "longerBan": _longer_ban(soup, selector),
        "effectiveFrom": parse_effective(soup),
        "endorsement": parse_endorsement(soup),
        "culpMatrix": parse_culp_matrix(soup),
        "maxima": parse_maxima(soup),
    }
    GUIDELINE_FACTORS_CACHE[url] = data
    return data


@asynccontextmanager
async def lifespan(app: FastAPI):
    global GUIDELINE_MAP, FINE_LEVELS
    load_csv()
    # Instant, resilient fallbacks; both refresh from the web below.
    GUIDELINE_MAP = load_json_cache(GUIDELINE_MAP_PATH)
    FINE_LEVELS = load_json_cache(FINE_LEVELS_PATH)
    print(
        f"Loaded {len(GUIDELINE_MAP)} cached guideline links, "
        f"{len(FINE_LEVELS)} cached fine levels"
    )
    # Refresh from the web in the background unless the cache is still fresh.
    for path, refresh, have in (
        (GUIDELINE_MAP_PATH, refresh_guideline_map, GUIDELINE_MAP),
        (FINE_LEVELS_PATH, refresh_fine_levels, FINE_LEVELS),
    ):
        if _cache_age(path) > GUIDELINE_MAX_AGE or not have:
            threading.Thread(target=refresh, daemon=True).start()
    yield


app = FastAPI(title="MagsHelper API", version="1.0.0", lifespan=lifespan)

# Allow the Vite dev server to call the API directly during development.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/api/offence/{code}", response_model=Offence)
def get_offence(code: str) -> Offence:
    key = code.strip().upper()
    offence = OFFENCES.get(key)
    if not offence:
        raise HTTPException(status_code=404, detail=f"No offence found for code '{code}'")
    # Attach the guideline from the live map at request time (refresh-safe).
    guideline = GUIDELINE_MAP.get(key)
    if guideline:
        return offence.model_copy(
            update={
                "guidelineUrl": guideline.get("url", ""),
                "guidelineName": guideline.get("name", ""),
            }
        )
    return offence


def _guideline_at(guideline: dict, url: str | None) -> dict:
    """Of the guidelines an offence could have, the one at `url`."""
    return next((g for g in guideline.get("choices", []) if g["url"] == url), guideline)


def whole_guideline(url: str, name: str) -> GuidelineFactors:
    """A guideline as an offence that is not its own goes by it: with every table it has, and nothing in it
    settled by a charge."""
    data = fetch_guideline_factors(url)
    variants = data.get("variants") or []
    question = ""
    if variants:
        nothing = Offence.model_construct(code="", title="", legislation="")
        _, question, offered = rules.table_for(name, variants, nothing)
        variants = [{**v, "title": title} for v, title in zip(variants, offered)]
    return GuidelineFactors(
        code="",
        url=url,
        name=name,
        **{k: data[k] for k in ("sections", "mitigating", "uplifts", "steps", "grid", "selector", "tables", "outcome", "culpMatrix")},
        aggravating=rules.with_domestic(name, _aggravating(data)),
        byOverload=data.get("byOverload", False),
        byImpact=data.get("byImpact", False),
        variants=[SentenceTable(**{k: v for k, v in x.items() if k != "over"}) for x in variants],
        question=question,
        excise=data.get("excise"),
        effectiveFrom=data.get("effectiveFrom") if is_to_come(data) else None,
    )


@app.get("/api/guideline/{code}", response_model=GuidelineFactors)
def get_guideline(code: str, url: str | None = None) -> GuidelineFactors:
    """An offence's guideline: the one named by `url`, where it could be more than one."""
    key = code.strip().upper()
    if key not in OFFENCES:
        raise HTTPException(status_code=404, detail=f"No offence found for code '{code}'")
    guideline = GUIDELINE_MAP.get(key)
    if not guideline:
        raise HTTPException(status_code=404, detail="No sentencing guideline for this offence")
    guideline = _guideline_at(guideline, url)
    try:
        data = fetch_guideline_factors(guideline["url"])
    except Exception:
        data = {
            "sections": [],
            "aggravating": [],
            "mitigating": [],
            "uplifts": [],
            "steps": [],
            "grid": None,
            "selector": None,
            "tables": [],
            "outcome": None,
            "endorsement": "",
            "culpMatrix": None,
            "maxima": [],
        }

    rules.relied_on(guideline.get("name", ""), data)
    # An attempt at an offence, or aiding it, goes by the table the offence itself does.
    whole = OFFENCES.get(rules.full_offence(key, OFFENCES) or "", OFFENCES[key])
    variants = data.get("variants") or []
    table, question, offered = None, "", []
    if variants:
        table, question, offered = rules.table_for(guideline.get("name", ""), variants, whole)
    settled = {k: data[k] for k in ("sections", "grid", "selector", "outcome")}
    if table is not None:
        settled = {k: variants[table].get(k) for k in settled}
    elif variants:
        open_to = rules.left(guideline.get("name", ""), whole, variants)
        variants = [{**variants[i], "title": offered[i]} for i in open_to]
    if settled["grid"]:
        column = rules.column_for(guideline.get("name", ""), settled["grid"]["culpabilities"], whole)
        if column is not None:
            grid = settled["grid"]
            settled["grid"] = {
                "culpabilities": [grid["culpabilities"][column]],
                "harms": grid["harms"],
                "cells": [[row[column]] for row in grid["cells"]],
            }
            settled["sections"] = [s for s in settled["sections"] if s.get("axis") != "culpability"]
        rows = rules.rows_for(guideline.get("name", ""), settled["grid"]["harms"], whole)
        if rows is not None:
            labels = [settled["grid"]["harms"][i] for i in rows]
            settled["grid"] = {**settled["grid"], "harms": labels, "cells": [settled["grid"]["cells"][i] for i in rows]}
            # With one left there is nothing to pick.
            settled["sections"] = [
                {**s, "levels": [lvl for lvl in s["levels"] if lvl["label"] in labels]} if re.search("harm", s["title"], re.I) else s
                for s in settled["sections"]
                if len(rows) > 1 or not re.search("harm", s["title"], re.I)
            ]
    if settled["selector"]:
        options = rules.option_for(settled["selector"]["options"], whole)
        settled["selector"] = {**settled["selector"], "options": options}

    # Endorsement/points position — summary motoring offences (CM) only.
    offence = OFFENCES[key]
    points_note = None
    if offence.categoryCode.strip().upper() == "CM":
        if data["endorsement"]:
            points_note = concise_points(data["endorsement"])
        elif offence.dvlaCode:
            # Endorsable per the CJS data, but the guideline page doesn't
            # state the points in parseable form.
            points_note = "Endorsable — see guideline for points"
        else:
            points_note = "Non-endorsable"

    return GuidelineFactors(
        code=key,
        url=guideline["url"],
        name=guideline.get("name", ""),
        sections=settled["sections"] or [],
        aggravating=rules.with_domestic(guideline.get("name", ""), _aggravating(data)),
        mitigating=data["mitigating"],
        uplifts=data["uplifts"],
        steps=data["steps"],
        grid=settled["grid"],
        tables=data["tables"],
        outcome=settled["outcome"],
        pointsNote=points_note,
        culpMatrix=data["culpMatrix"],
        selector=settled["selector"],
        variants=[] if table is not None else [SentenceTable(**{k: v for k, v in x.items() if k != "over"}) for x in variants],
        question="" if table is not None else question,
        excise=data.get("excise"),
        byOverload=data.get("byOverload", False),
        byImpact=data.get("byImpact", False),
        byIntent=rules.by_intent(offence, whole, data),
        effectiveFrom=data.get("effectiveFrom") if is_to_come(data) else None,
        maximum=merge_parentheticals(
            annotate_fine_levels(pick_maximum(data["maxima"], offence.categoryCode))
        ),
    )


@app.get("/api/factor-notes/{code}", response_model=FactorNotes)
def get_factor_notes(code: str, url: str | None = None) -> FactorNotes:
    """What the guideline says of each aggravating and mitigating factor. Apart from the
    guideline itself because it runs to many times its length."""
    key = code.strip().upper()
    if key not in OFFENCES:
        raise HTTPException(status_code=404, detail=f"No offence found for code '{code}'")
    guideline = GUIDELINE_MAP.get(key)
    if guideline:
        guideline = _guideline_at(guideline, url)
    empty = {"aggravating": [], "mitigating": [], "notes": {"aggravating": {}, "mitigating": {}}}

    def read(url: str) -> dict:
        try:
            return fetch_guideline_factors(url)
        except Exception:
            return empty

    general = read(GENERAL_GUIDELINE)
    own = read(guideline["url"]) if guideline else empty
    listed = {
        # Where the offence has none of its own, the General guideline's are what apply.
        "aggravating": [
            f
            for g in (rules.with_domestic(guideline.get("name", "") if guideline else "", _aggravating(own)) or general["aggravating"])
            for f in g["factors"]
        ],
        "mitigating": own["mitigating"] or general["mitigating"],
    }
    out: dict[str, list[FactorNote]] = {}
    for side, factors in listed.items():
        out[side] = []
        for factor in factors:
            # Where the offence's guideline explains nothing of it, the General one may.
            blocks = own["notes"][side].get(factor) or general["notes"][side].get(factor)
            if blocks:
                out[side].append(FactorNote(factor=factor, blocks=blocks))
    return FactorNotes(**out)


@app.get("/api/search", response_model=SearchResponse)
def search(q: str, limit: int = 20, offset: int = 0) -> SearchResponse:
    query = q.strip()
    if not query:
        return SearchResponse(results=[])

    limit = max(1, min(limit, 50))
    offset = max(0, offset)
    # Build the ranked list up to the end of the requested page, then slice.
    need = offset + limit
    ql = query.lower()
    results: list[SearchResult] = []
    seen: set[str] = set()

    def _result(code: str, score: float) -> SearchResult:
        return SearchResult(
            code=code,
            title=OFFENCES[code].title,
            score=score,
            hasGuideline=code in GUIDELINE_MAP,
        )

    # Offences with a sentencing guideline are the common, chargeable ones —
    # rank them first within every tier.
    def _no_guideline(code: str) -> bool:
        return code not in GUIDELINE_MAP

    # 1. Code matches first (prefix, then substring) — highest confidence.
    code_hits = sorted(
        (c for c in OFFENCES if ql in c.lower()),
        key=lambda c: (not c.lower().startswith(ql), _no_guideline(c), c),
    )
    for code in code_hits:
        seen.add(code)
        results.append(_result(code, 100.0))

    # 2. Title substring matches, ranked intuitively:
    #    whole-word start > has a guideline > earlier position > shorter title.
    substring_hits = []
    for code, title in TITLE_CHOICES.items():
        if code in seen:
            continue
        tl = title.lower()
        pos = tl.find(ql)
        if pos == -1:
            continue
        starts = 0 if tl.startswith(ql) else 1
        substring_hits.append((starts, _no_guideline(code), pos, len(title), code))
    substring_hits.sort()
    for starts, _ng, pos, _len, code in substring_hits:
        seen.add(code)
        score = 98.0 if starts == 0 and pos == 0 else 90.0
        results.append(_result(code, score))

    # 3. Fuzzy title matches as a typo-tolerant fallback for the remainder.
    if len(results) < need:
        remaining = need - len(results)
        fuzzy = process.extract(
            query,
            TITLE_CHOICES,
            scorer=fuzz.WRatio,
            limit=remaining + len(seen),
            score_cutoff=70,
        )
        fuzzy = sorted(fuzzy, key=lambda f: (_no_guideline(f[2]), -f[1]))
        for _title, score, code in fuzzy:
            if code in seen:
                continue
            results.append(_result(code, float(score)))
            seen.add(code)
            if len(results) >= need:
                break

    return SearchResponse(results=results[offset:need])


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "offences": len(OFFENCES)}
