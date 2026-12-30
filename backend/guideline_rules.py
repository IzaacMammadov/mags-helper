"""Which guideline an offence is sentenced by, and which of the guideline's tables: what the Council's own
index does not say, or says of several guidelines at once.

Every rule here goes by what the offence is — its title, its code and the provision it is contrary to — and
names a guideline or a table by its heading on the Council's page. Where a heading a rule relies on is no
longer there the rule is not applied: the bench is asked instead, and it is said so in `problems`."""

import re
from collections.abc import Callable
from typing import Any, NamedTuple

# What a rule could not find on the Council's pages, for whoever reads what the nightly job did.
problems: list[str] = []


def problem(said: str) -> None:
    if said not in problems:
        problems.append(said)


# ---- Reading an offence -------------------------------------------------------------------

def spaced(text: str) -> str:
    """The Offence Index's words with every kind of space an ordinary one, and with the spaces it leaves out
    of the names of Acts ("the Criminal Justice andPublic Order Act1994")."""
    text = re.sub(r"\s+", " ", text)
    text = re.sub(r"\b(and|of|the)(?=[A-Z][a-z])", r"\1 ", text)
    return re.sub(r"\b(Act|Order|Regulations)(?=(?:18|19|20)\d\d\b)", r"\1 ", text).strip()


# Codes ending so are for an attempt, for aiding and abetting, for a conspiracy and for incitement.
_INCHOATE = re.compile(r"^(.+\d)[ABCI]$")


def full_offence(code: str, offences: dict[str, Any]) -> str | None:
    """The code of the offence itself, where this one is for attempting it, aiding it, conspiring to
    commit it or inciting it."""
    m = _INCHOATE.match(code)
    return m.group(1) if m and m.group(1) in offences else None


def cites(legislation: str, act: str, *sections: str) -> bool:
    """Whether what an offence is contrary to includes one of these sections of an Act. What is in
    brackets after a section is not looked at, nor a schedule, a paragraph or a regulation."""
    for m in re.finditer(act, legislation, re.I):
        before = legislation[: m.start()]
        # Back to the Act named before it, whose sections are its own.
        before = re.split(r"\b(?:Act|Regulations|Order)\s+(?:19|20|18)\d\d\b", before)[-1]
        before = re.sub(r"\([^)]*\)", " ", before)
        before = re.sub(r"\b(?:schedules?|parts?|paragraphs?|regulations?|articles?)\s*\d+\w*", " ", before, flags=re.I)
        if set(sections) & set(re.findall(r"\d+[A-Z]*", before)):
            return True
    return False


# ---- Which guideline ----------------------------------------------------------------------

# Nobody sentenced on this site is an organisation or under 18, and interim guidance gives way to the
# guideline it was put out before.
NOT_FOR_US = re.compile(
    r"^organisations:|corporate offenders|corporate manslaughter|children and young p|sentencing children"
    r"|offender under 18|interim guidance|historical|: guidance$",
    re.I,
)

SOA = r"Sexual Offences Act 2003"
_ADULT = lambda o: not re.search(r"offender under 18|under 18 |by child / young person", o.title, re.I)  # noqa: E731


class Plain(NamedTuple):
    """Offences whose guideline is plain from what they are contrary to, though the Council's index does
    not list them on it, or lists them on another."""

    guideline: str  # how its name starts
    fits: Callable[[Any], bool]


def _section(act: str, *sections: str, also: Callable[[Any], bool] | None = None) -> Callable[[Any], bool]:
    return lambda o: cites(o.legislation, act, *sections) and (also is None or also(o))


def _drugs(*provisions: str) -> Callable[[Any], bool]:
    """Offences under these provisions of the Misuse of Drugs Act 1971, each as it is written in it."""
    named = "|".join(re.escape(p) for p in provisions)
    return lambda o: bool(re.search(rf"\b[Ss]ections? ?(?:\d[^A-Z]*?\b)?(?:{named})[^;]*Misuse of Drugs Act 1971", o.legislation))


PLAIN: tuple[Plain, ...] = (
    Plain("Assault on a police constable", lambda o: o.code in ("PL96001", "PL96002")),
    # Arranging a child sex offence goes by the guideline for the offence arranged.
    Plain("Sexual assault of a child under 13", lambda o: o.code == "SX03236"),
    Plain("Engaging in sexual activity in the presence of a child/", lambda o: o.code == "SX03240"),
    Plain("Causing or inciting a child under 13", lambda o: o.code in ("SX03237", "SX03239")),
    Plain("Sexual activity with a child/", lambda o: o.code in ("SX03238", "SX03239")),
    # Its own guideline for paying for sexual services is only for a victim of 16 or 17.
    Plain("Causing or inciting a child under 13", lambda o: o.code in ("SX03102", "SX03103")),
    Plain("Sexual assault of a child under 13", lambda o: o.code in ("SX03102", "SX03103")),
    Plain("Sexual activity with a child/", lambda o: o.code in ("SX03106", "SX03107")),
    Plain("Sexual activity with a child/", _section(SOA, "9", "10", also=_ADULT)),
    Plain("Engaging in sexual activity in the presence of a child/", _section(SOA, "11", "12", also=_ADULT)),
    Plain("Abuse of position of trust: sexual activity with a child/", _section(SOA, "16", "17")),
    Plain("Abuse of position of trust: sexual activity in the presence", _section(SOA, "18", "19")),
    Plain("Sexual activity with a person with a mental disorder impeding", _section(SOA, "30", "31")),
    Plain("Engaging in sexual activity in the presence of a person with mental disorder", _section(SOA, "32", "33")),
    Plain("Inducement, threat or deception to procure", _section(SOA, "34", "35")),
    Plain("Engaging in sexual activity in the presence procured by inducement", _section(SOA, "36", "37")),
    Plain("Care workers: sexual activity with a person", _section(SOA, "38", "39")),
    Plain("Care workers: sexual activity in the presence", _section(SOA, "40", "41")),
    Plain("Causing or inciting sexual exploitation of a child", _section(SOA, "48", "49", "50")),
    Plain("Causing or inciting prostitution for gain", _section(SOA, "52", "53")),
    Plain("Witness intimidation", _section(r"Criminal Justice and Public Order Act 1994", "51")),
    Plain("Hare coursing", lambda o: o.code in ("PS22002", "PS22003")),
    Plain("Production of a controlled drug", _drugs("4(2)")),
    Plain("Supplying or offering to supply a controlled drug", _drugs("4(3)", "5(3)")),
    Plain("Possession of a controlled drug", _drugs("5(2)")),
    Plain("Vehicle registration fraud", _section(r"Vehicle Excise and Registration Act 1994", "44")),
    Plain("Fraud", _section(r"Theft Act 1968", "17")),
    Plain("Benefit Fraud", _section(r"Theft Act 1968", "17")),
    Plain("Revenue fraud", _section(r"Theft Act 1968", "17")),
    Plain("Benefit Fraud", _section(r"Social Security Administration Act 1992", "111A", "112")),
    Plain("Funding terrorism", lambda o: bool(re.match(r"Contrary to sections? 1[5678]\(?.* of the Terrorism Act 2000", o.legislation))),
    Plain(
        "Individuals: Breach of duty of employer",
        lambda o: bool(
            re.search(r"\b33\(1\)\(c\)[^;]*Health and Safety at Work", o.legislation, re.I)
            or re.search(r"\bsections? ?[237](\(\d\))?,? [^;]*\b33\(1\)\(a\)[^;]*Health and Safety at Work", o.legislation, re.I)
        ),
    ),
)

# Offences the index lists on no guideline, whose fellows under the same provision it lists on this one: the
# same offence of causing or permitting it, of another drug or weapon, or aggravated. Read one by one.
LISTED: tuple[tuple[str, str], ...] = (
    ("Alcohol sale offences", "LG03129"),
    ("Animal cruelty", "AW06042 AW06047"),
    ("Breach of a protective order", "ST19001 DA21001"),
    ("Breach of a sexual harm prevention order", "SX03247"),
    ("Cruelty to a child", "CY33053"),
    ("Domestic burglary", "TH68026"),
    ("Exceed permitted driving time", (
        "TR68234 TR68296 TR68299 TR68302 TR68305 TR68308 TR68311 TR68314 TR68317 TR68321 TR68325 TR68328 TR68331 "
        "TR68334 TR68337 TR68340 TR68543 TR68544 TR68545 TR68551"
    )),
    ("Exhaust defective", "RC86065 RC86067 RC86068 RC86365 RC86367 RC86368 RC86665 RC86667 RC86668"),
    ("Fail to provide specimen for analysis (in charge)", "RT88651"),
    ("Falsify or alter records", "TR68205 TR68206 TR68207"),
    ("Firearms – Possession by person prohibited", (
        "FI68107 FI68108 FI68109 FI68302 FI68303 FI68304 FI68305 FI68306 FI68307 FI68447 FI68448 FI68449 FI68450"
    )),
    ("Firearms – Possession of prohibited weapon", (
        "FI68005 FI68247 FI68248 FI68266 FI68363 FI68364 FI68418 FI68422 FI68425 FI68452 FI68453 FI68456 FI68457"
    )),
    ("Firearms – Possession without certificate", "FI68007 FI68008"),
    ("Fail to comply with police constable directing traffic", "RT88076"),
    ("Fail to comply with traffic sign (endorsable)", "RT88973"),
    ("Fraudulent evasion of a prohibition by bringing into", "CE79335 CE79341"),
    ("Individuals: Breach of food safety and food hygiene regulations", "FG06002 GE04003 GE04004"),
    ("Lights defective", (
        "RL89375 RL89376 RL89377 RL89378 RL89379 RL89460 RL89461 RL89462 RL89466 RL89675 RL89676 RL89677 RL89678 "
        "RL89679 RL89760 RL89761 RL89762 RL89766"
    )),
    ("No excise licence", "VE94014"),
    ("No operator", "GV95064"),
    ("No test certificate", "RT88291 RT88292"),
    ("Drive otherwise than in accordance with licence (where", "RT88524 RT88525"),
    ("Overloading/exceeding axle weight – goods", (
        "RC86362 RC86503 RC86505 RC86507 RC86803 RC86805 RC86807 RC86958 RV98022 RV98026"
    )),
    ("Permitting premises to be used", "MD71330 MD71331 MD71332 MD71333 MD71527 MD71619"),
    ("Possession of a controlled drug", "MD71546 MD71549 MD71552 MD71555 MD71570 MD71573"),
    ("Possession of indecent photograph", "CJ88115 PK78001 PK78002 PK78003 PK78004 PK78005 PK78006 PK78007"),
    ("Production of a controlled drug", "MD71560 MD71568 MD71581 MD71582"),
    ("Revenue fraud", "CE79152 CE79234 CE79321 CE79327 CE79327C CE79390 CE79391"),
    ("Speed limiter not used", "RC86542 RC86842"),
    ("Speeding", (
        "RR84018 RR84019 RR84113 RR84160 RR84161 RR84166 RR84167 RR84168 RR84169 RR84197 RR84198 RR84199 RR84200 "
        "RR84215 RR84216 RR84217 RR84218 RR84219 RR84225 RR84226 RR84228 RR84234 RR84237 RR84242 RR84243 RR84702 "
        "RR84703 SV77006 SV77007 SV77009 SV77012 SV77013"
    )),
    ("Strangulation or suffocation", "CD98080 CD98081"),
    ("Supplying or offering to supply a controlled drug", "MD71441 MD71505 MD71610 MD71612 MD71615 MD71616"),
    ("Tyres defective", "RC86028 RC86327 RC86328 RC86329"),
    ("Causing a person to engage in sexual activity", "SX03011 SX03012"),
    ("Causing or inciting a child under 13", "SX03021 SX03022"),
)

# Of the guidelines the index lists an offence on, the ones that are for it, by what sets them apart. The
# guideline's name, and whether the offence is of the kind it is for.
APART: tuple[tuple[str, Callable[[str], bool]], ...] = (
    (r"^Animal cruelty", lambda t: "to ensure welfare" not in t and "carry out duty" not in t),
    (r"^Being in charge of a motor vehicle", lambda t: "in charge" in t),
    (r"^Driving or Attempting to Drive with a specified drug", lambda t: "in charge" not in t),
    (r"^Threatening behaviour", lambda t: "intentional" not in t),
    (r"^Seat belt offences", lambda t: "child" not in t),
    (r"^Criminal damage .* value exceeding", lambda t: not re.search(r"under £\s*5,?000", t)),
    (r"^Criminal damage .* value not exceeding", lambda t: not re.search(r"over £\s*5,?000", t)),
    (r"goods vehicle \(over 3\.5 tonnes\)$", lambda t: not re.search(r"light trailer|motor cycle|passenger vehicle|max gross weight of 3500", t)),
)

# How each guideline is offered, where the facts and not the charge decide which applies.
_LABELS: tuple[tuple[str, str], ...] = (
    (r"goods vehicle \(over 3\.5 tonnes\)$", "Goods vehicle over 3.5 tonnes, or vehicle adapted to carry more than eight passengers"),
    (r"^Criminal damage .* value exceeding", "Value exceeding £5,000"),
    (r"^Criminal damage .* value not exceeding", "Value not exceeding £5,000"),
    (r"^Benefit Fraud$", "Benefit fraud"),
    (r"^Sexual activity with a child/", "Sexual activity with a child"),
    (r"^Causing or inciting a child under 13", "Causing or inciting a child under 13 to engage in sexual activity"),
)


def label_of(name: str, others: list[str]) -> str:
    for pattern, label in _LABELS:
        if re.search(pattern, name):
            return label
    # The other of a pair, one of which is for goods vehicles.
    if any(o != name and re.search(_LABELS[0][0], o) for o in others):
        return "Any other vehicle"
    return name


def _named(entries: list[dict], start: str) -> dict | None:
    found = [e for e in entries if e["name"].lower().startswith(start.lower()) and not NOT_FOR_US.search(e["name"])]
    # "Assault on a police constable", and not the longer names that begin with it.
    exact = [e for e in found if e["name"].strip().lower() == start.lower()]
    found = exact or found
    if len(found) != 1:
        problem(f"The Sentencing Council's list has {len(found)} guidelines called “{start}…”, where there should be one.")
        return None
    return found[0]


def choose(offences: dict[str, Any], tagged: dict[str, list[dict]], entries: list[dict]) -> dict[str, list[dict]]:
    """The guidelines each offence could be sentenced by: one, wherever what the offence is settles it. Each
    is an entry of the Council's index: its name, its address and whether it is for magistrates."""
    listed = [Plain(start, lambda o, codes=frozenset(codes.split()): o.code in codes) for start, codes in LISTED]
    plain = [(rule, _named(entries, rule.guideline)) for rule in (*PLAIN, *listed)]
    # A guideline for goods vehicles, and for those which carry more than eight, is for every offence that its
    # fellow for other vehicles is for, unless the title is of some other vehicle.
    goods: dict[str, dict] = {}
    others: dict[str, dict] = {}
    for e in entries:
        m = re.match(r"(.*?)\s*[–-]\s*goods vehicle \(over 3\.5 tonnes\)$", e["name"])
        if m:
            fellow = _named(entries, m.group(1))
            if fellow:
                goods[fellow["url"]] = e
                others[e["url"]] = fellow

    def of(code: str) -> list[dict]:
        o = offences[code]
        ruled = lambda of: [entry for rule, entry in plain if entry and rule.fits(of)]  # noqa: E731
        whole = full_offence(code, offences)
        # What is plain of the offence itself is so of an attempt at it, whatever the index says of that.
        found = ruled(o) or (ruled(offences[whole]) if whole else [])
        if not found:
            found = [e for e in tagged.get(code, []) if not NOT_FOR_US.search(e["name"])]
            # One for the Crown Court alone only where there is no other.
            found = [e for e in found if e["magistrates"]] or found
        for e in list(found):
            pair = goods.get(e["url"])
            if pair and pair not in found:
                found.append(pair)
            fellow = others.get(e["url"])
            if fellow and fellow not in found:
                found.append(fellow)
        title = o.title.lower()
        kept = [e for e in found if all(fits(title) for name, fits in APART if re.search(name, e["name"], re.I))]
        if found and not kept:
            problem(f"The offence {code} is listed under more than one guideline, and does not seem to fit any of them.")
        kept = kept or found
        return list({e["url"]: e for e in kept}.values())

    chosen: dict[str, list[dict]] = {}
    for code in offences:
        found = of(code)
        if not found:
            whole = full_offence(code, offences)
            found = of(whole) if whole else []
        if found:
            chosen[code] = sorted(found, key=lambda e: _ORDER(e["name"]))
    return chosen


# The commoner first, where there is a choice, but "any other vehicle" after the one it is other than.
_ORDER = lambda name: (  # noqa: E731
    bool(re.search(r"^Benefit|^Revenue|not exceeding", name)),
    not re.search(r"goods vehicle", name),
    bool(re.search(r"^Revenue", name)),
    name,
)


# ---- A factor of the General guideline's ----------------------------------------------------

DOMESTIC = "Offence committed in a domestic abuse context"
# The guidelines which leave it out, for offences that are often committed in one.
_WITHOUT_DOMESTIC = re.compile(r"^(Threatening behaviour|Disorderly behaviour|Affray$|Sexual assault$|Exposure$)", re.I)


def with_domestic(name: str, aggravating: list[dict]) -> list[dict]:
    """A guideline's aggravating factors with the General guideline's own for domestic abuse, where they leave
    it out. The finding has to be stated in open court (Sentencing Act 2020, s.56A), so it has to be there to
    make."""
    if not _WITHOUT_DOMESTIC.search(name) or not aggravating:
        return aggravating
    if any(re.search(r"domestic (abuse )?context", f, re.I) for g in aggravating for f in g["factors"]):
        return aggravating
    last = aggravating[-1]
    return [*aggravating[:-1], {**last, "factors": [*last["factors"], DOMESTIC]}]


# ---- Which table --------------------------------------------------------------------------

_CLASS_A = r"cocaine|heroin|\blsd\b|lysergic|ecstasy|mdma|methadone|opium|methylamphetamine"
_CLASS_B = r"(?<!methyl)amphetamine|ketamine|cannabis"
_CLASS_C = r"steroid|nitrous oxide|\bkhat\b"


def drug_class(title: str) -> str | None:
    """The class of the drug a charge names, by class or by name. A drug under a temporary class drug order
    is of none of them."""
    if re.search(r"temporary class", title, re.I):
        return None
    stated = set(re.findall(r"class\s*(?:drug\s*)?[-–]?\s*['\"(]?([ABC])\b", title, re.I))
    if len(stated) == 1:
        return stated.pop().upper()
    named = [c for c, names in (("A", _CLASS_A), ("B", _CLASS_B), ("C", _CLASS_C)) if re.search(names, title, re.I)]
    return named[0] if len(named) == 1 else None


def _penetrative(o: Any) -> bool | None:
    if re.search(r"\b(no|non|not|without)[ -]*penetrat", o.title, re.I):
        return False
    return True if re.search(r"penetrat", o.title, re.I) else None


# The prohibited weapons for which there is a minimum sentence, and a maximum of life for importing them.
_GRAVEST = re.compile(r"\b5\s*\(1\)\s*\((a|ab|aba|ac|ad|ae|af|ag|ba|c)\)|\b5\s*\(1A\)\s*\(a\)")


class Tables(NamedTuple):
    """What tells the tables of one guideline apart: for each, the words over it on the page, and whether an
    offence is one it is for. What is asked where none is, and how each is then offered."""

    guideline: str
    apart: tuple[tuple[str, Callable[[Any], bool]], ...]
    question: str = "Which table of the guideline applies?"
    labels: tuple[str, ...] = ()


_BY_CLASS = tuple((f"^class {c}", lambda o, c=c: drug_class(o.title) == c) for c in "ABC")
_BY_PENETRATION = (
    (r"offence involved penetration", lambda o: _penetrative(o) is True),
    (r"offence did not involve penetration", lambda o: _penetrative(o) is False),
)

TABLES: tuple[Tables, ...] = (
    Tables(r"controlled drug|^Permitting premises", _BY_CLASS),
    Tables(r"^Causing a person to engage in sexual activity|mental disorder impeding choice/ Causing or inc", _BY_PENETRATION),
    Tables(
        r"^Causing or inciting sexual exploitation of a child",
        (
            (r"^U13$", lambda o: bool(re.search(r"under 13", o.title, re.I))),
            (r"^13 - 15$", lambda o: False),
            (r"^16 - 17$", lambda o: False),
        ),
        "How old was the victim?",
        ("Under 13", "13 to 15", "16 or 17"),
    ),
    Tables(
        r"^Fraud$",
        (
            (r"Section 1 Fraud Act 2006", lambda o: not cites(o.legislation, "Theft Act 1968", "17")),
            (r"Section 17 Theft Act 1968", _section("Theft Act 1968", "17")),
        ),
    ),
    Tables(
        r"^Benefit Fraud$",
        (
            (
                r"Section 111A Social Security",
                lambda o: cites(o.legislation, "Social Security Administration Act 1992", "111A")
                or cites(o.legislation, "Tax Credits Act 2002", "35")
                or cites(o.legislation, "Theft Act 1968", "17"),
            ),
            (r"Section 112 Social Security", _section("Social Security Administration Act 1992", "112")),
            (r"Section 1 Fraud Act 2006", _section("Fraud Act 2006", "1")),
        ),
    ),
    Tables(
        r"^Revenue fraud$",
        (
            (r"Table 1: Revenue Fraud", lambda o: cites(o.legislation, "Fraud Act 2006", "1") or o.code == "COML011"),
            (r"Table 2: Revenue Fraud", _section("Theft Act 1968", "17")),
            (r"Table 3: Revenue Fraud", lambda o: "cheat the public revenue" in o.title.lower()),
            (
                r"Table 4: Revenue Fraud",
                lambda o: bool(re.search("Value Added Tax|Customs and Excise|Taxes Management", o.legislation)),
            ),
        ),
    ),
    Tables(
        r"^Possession of articles for use in frauds",
        (
            (r"Section 6 Fraud Act 2006", _section("Fraud Act 2006", "6")),
            (r"Section 7 Fraud Act 2006", _section("Fraud Act 2006", "7")),
        ),
    ),
    Tables(
        r"^Football related offences",
        (
            (r"^(?!.*possession of alcohol only)", lambda o: not re.search("possess alcohol", o.title, re.I)),
            (r"possession of alcohol only", lambda o: bool(re.search("possess alcohol", o.title, re.I))),
        ),
        labels=("Any other offence", "Possession of alcohol only"),
    ),
    Tables(
        r"^Railway fare evasion",
        (
            (r"without paying fare", lambda o: bool(re.search(r"without paying|beyond the distance", o.title, re.I))),
            (r"failing to produce a ticket", lambda o: bool(re.search(r"produce|without a valid ticket", o.title, re.I))),
        ),
    ),
    Tables(
        r"^School non-attendance",
        (
            (r"s\.444\(1\)", lambda o: "444(1)" in o.legislation),
            (r"s\.444\(1A\)", lambda o: "444(1A)" in o.legislation),
        ),
    ),
    Tables(
        r"^Firearms.*Possession of prohibited weapon",
        (
            (r"^TABLE 1: Offences subject to the statutory minimum", lambda o: bool(_GRAVEST.search(o.legislation))),
            (r"^TABLE 2: Offences not subject to the statutory minimum", lambda o: not _GRAVEST.search(o.legislation)),
        ),
    ),
    Tables(
        r"^Firearms.*Importation",
        (
            (r"^TABLE 1: Offences subject to the statutory maximum of a life", lambda o: "(5A)(a)" in o.legislation),
            (
                r"^TABLE 2: Offences subject to the statutory maximum sentence of 14",
                lambda o: "(5A)(a)" not in o.legislation and "weapon" in o.title.lower(),
            ),
        ),
    ),
    Tables(
        r"^Firearms.*with intent",
        (
            (r"^TABLE 1: Firearm", lambda o: "imitation" not in o.title.lower()),
            (r"^TABLE 2: Imitation firearm", lambda o: "imitation" in o.title.lower()),
        ),
    ),
    Tables(
        r"^Breach of post-sentence supervision",
        (
            (r"^(?!.*Breach of supervision default order)", lambda o: "supervision default order" not in o.title.lower()),
            (r"Breach of supervision default order", lambda o: "supervision default order" in o.title.lower()),
        ),
    ),
    Tables(
        r"^(Number of passengers|Weight, position)",
        ((r"^Yes$", lambda o: False), (r"^No$", lambda o: False)),
        "Was the offence committed in the course of a business?",
    ),
)

ASK = "Which table of the guideline applies?"


def option_for(options: list[dict], offence: Any) -> list[dict]:
    """The rows of a sentence table open to an offence, where each row is for a class of drug and the charge
    names the drug."""
    classes = [re.search(r"\(class ([ABC])\)", o["label"], re.I) for o in options]
    if not options or not all(classes):
        return options
    own = drug_class(offence.title)
    fits = [o for o, c in zip(options, classes) if c.group(1).upper() == own]
    return fits if len(fits) == 1 else options


# What was done with indecent images, where the charge says so. Making one does not: to download an image is
# to make it, and is sentenced as possession. Nor does advertising them, which the guideline does not place.
_DONE_WITH_IMAGES = {
    "CJ88115": "Possession",
    "PK78001": "Production",
    "PK78002": "Production",
    "PK78003": "Distribution",
    "PK78004": "Distribution",
    "PK78005": "Distribution",
}


def column_for(name: str, columns: list[str], offence: Any) -> int | None:
    """The column of a sentence table which the charge settles, or None where it is to be asked."""
    done = _DONE_WITH_IMAGES.get(offence.code) if name.startswith("Possession of indecent photograph") else None
    if done and done not in columns:
        problem(f"The guideline “{name}” no longer has a column headed “{done}”. MagsHelper asks the user which column applies instead.")
        return None
    return columns.index(done) if done else None


def rows_for(name: str, harms: list[str], offence: Any) -> list[int] | None:
    """The rows of a sentence table open to an offence whose title says how much the damage came to, or None
    where all of them are."""
    if not re.search(r"^Aggravated vehicle taking.*damage caused", name):
        return None
    amount = re.search(r"\b(under|over) £\s*5,?000|£\s*5,?000 or over", offence.title, re.I)
    if not amount:
        return None
    if harms != ["Category 1", "Category 2", "Category 3"]:
        problem(f"The categories of harm in the guideline “{name}” have changed. MagsHelper offers all of them instead of choosing by the charge.")
        return None
    return [2] if (amount.group(1) or "").lower() == "under" else [0, 1]


# Arranging or facilitating a child sex offence, for which there need be no child.
_ARRANGING = re.compile(r"^SX032(36|37|38|39|40)A?$")

# What is relied on of a guideline's running text, by how its name starts, for it to be noticed should that go.
_RELIED_ON: tuple[tuple[str, str, str], ...] = (
    ("Fraud", "byImpact", "that a high impact on the victim moves the offence up a category"),
    ("Overloading/exceeding axle weight", "byOverload", "how the fine goes up with the overload"),
    ("Sexual communication with a child", "byIntent", "how harm is judged where there was no child"),
    ("Speeding (Revised 2017)", "longerBan", "when a disqualification should be longer"),
    ("Use of mobile telephone while driving", "stated", "what makes a higher fine appropriate"),
    ("Drive otherwise than in accordance with licence", "stated", "that it is worse if no licence was ever held"),
)


def relied_on(name: str, data: dict) -> None:
    """Says so where a guideline no longer has the words that something here goes by."""
    for start, key, words in _RELIED_ON:
        whole = re.sub(r"\s*[–-]\s*goods vehicle \(over 3\.5 tonnes\)$", "", name)
        if whole == start and key in data and not data[key]:
            problem(f"The guideline “{name}” no longer says {words}.")


def by_intent(offence: Any, whole: Any, data: dict) -> bool:
    """Whether harm is likely to go by what the Defendant meant to happen and not by what did: an attempt at an
    offence whose guideline speaks of there being no child, or arranging one."""
    if _ARRANGING.match(offence.code):
        return True
    return bool(data.get("byIntent")) and offence.code != whole.code and bool(re.search(r"\battempt", offence.title, re.I))


def table_for(name: str, variants: list[dict], offence: Any) -> tuple[int | None, str, list[str]]:
    """Which of a guideline's tables an offence goes by, or None where nothing about it settles that; the
    question to ask then; and how each table is offered."""
    offered = [v["title"] or f"Table {i + 1}" for i, v in enumerate(variants)]
    rule = next((t for t in TABLES if re.search(t.guideline, name, re.I)), None)
    if rule is None:
        problem(f"The guideline “{name}” has {len(variants)} tables of sentences, and MagsHelper cannot tell which is for which offence. It asks the user instead.")
        return None, ASK, offered
    places = []
    for heading, _ in rule.apart:
        hits = [i for i, v in enumerate(variants) if re.search(heading, v["title"], re.I) or re.search(heading, v["over"], re.I)]
        places.append(hits[0] if len(hits) == 1 else None)
    if None in places or len(set(places)) != len(variants):
        problem(f"The headings of the tables in the guideline “{name}” have changed. MagsHelper asks the user which table applies instead.")
        return None, ASK, offered
    for place, label in zip(places, rule.labels):
        offered[place] = label
    fits = [place for place, (_, test) in zip(places, rule.apart) if test(offence)]
    return (fits[0] if len(fits) == 1 else None), rule.question, offered


def left(name: str, offence: Any, variants: list[dict]) -> list[int]:
    """The tables still open to an offence whose title rules some of them out."""
    if re.search(r"^Causing or inciting sexual exploitation", name) and re.search(r"13 - 17", offence.title):
        return [i for i, v in enumerate(variants) if v["title"] != "U13"]
    return list(range(len(variants)))
