"""What every nightly job shares: where things are kept, how a page is fetched, how a file is
replaced, and how a job says what it did.

What the jobs hold between one night and the next is in HELD, and what the page loads is in DATA.
On the server HELD is a folder of its own, so that a new version of the site leaves it alone; the
first time a file is wanted that is not there yet, the one that came with the site is read. Here
both are where they are in the repository.

Each job leaves a report in HELD/reports for the morning's email: what it found, what changed, and
what it could not do. What cannot be read is never written over what could.
"""

import datetime
import gzip
import http.client
import json
import os
import sys
import time
import traceback
import urllib.error
import urllib.request
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
HELD = os.environ.get("MAGSHELPER_HELD") or HERE
DATA = os.environ.get("MAGSHELPER_DATA") or os.path.join(HERE, "..", "frontend", "public", "data")
REPORTS = os.path.join(HELD, "reports")

# Says plainly that it is a program.
ASKING = {"User-Agent": "Mozilla/5.0 (compatible; nightly-update)", "Accept-Language": "en-GB,en;q=0.9", "Accept-Encoding": "gzip"}


class Refused(Exception):
    """Something was read, but it does not look like what it should be, so it is not used."""


class Shut(Refused):
    """The website answers people only. That is its choice, and it is not asked again."""


def held(name: str) -> str:
    """Where a file is written that is held from one night to the next."""
    return os.path.join(HELD, name)


def holding(name: str) -> str:
    """Where it is read: the one last written, or the one that came with the site."""
    path = held(name)
    return path if os.path.exists(path) else os.path.join(HERE, name)


def read_json(path: str, otherwise=None):
    """A file that is missing or that is not whole counts as none."""
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, ValueError):
        return otherwise


def write_bytes(path: str, data: bytes) -> None:
    """In one go, so that nobody ever finds half of it, and on the disk before it takes its place."""
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path + ".tmp", "wb") as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    os.replace(path + ".tmp", path)


def write_json(path: str, data, lines: bool = False) -> None:
    """`lines` for a file a person will read or compare."""
    text = (
        json.dumps(data, ensure_ascii=False, indent=1) + "\n"
        if lines
        else json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    )
    write_bytes(path, text.encode())


def fetch(url: str, least: int = 1, tries: int = 3, timeout: int = 60) -> bytes:
    """What is at an address. Tried again where the connection fails or the other end is busy; one that
    is not there is not. Anything shorter than `least` bytes is not the page."""
    why: Exception = Refused("it was not tried")
    for _ in range(tries):
        try:
            asked = urllib.request.Request(url, headers=ASKING)
            with urllib.request.urlopen(asked, timeout=timeout) as sent:
                if sent.headers.get("x-amzn-waf-action"):
                    raise Shut("the website does not let a program read it")
                data = sent.read()
                if sent.headers.get("Content-Encoding") == "gzip":
                    data = gzip.decompress(data)
            if len(data) < least:
                raise Refused(f"only {len(data):,} bytes came")
            return data
        except urllib.error.HTTPError as e:
            why = e
            if e.code in (401, 403, 404, 410):
                break
        except Shut as e:
            raise e
        except (OSError, EOFError, zlib.error, http.client.HTTPException, Refused) as e:
            why = e
    raise why


def reason(e: BaseException) -> str:
    """Why something failed, in a few words."""
    if isinstance(e, urllib.error.HTTPError):
        return "the page is no longer there" if e.code in (404, 410) else f"the website answered {e.code}"
    if isinstance(e, urllib.error.URLError):
        return f"no connection ({e.reason})"
    if isinstance(e, (http.client.IncompleteRead, EOFError, zlib.error)):
        return "only part of it came"
    if isinstance(e, TimeoutError):
        return "the website did not answer"
    return str(e) if isinstance(e, Refused) else f"{type(e).__name__}: {e}"


def closed(e: BaseException) -> bool:
    """Whether the website is down or busy, which passes, rather than something being wrong with the page."""
    if isinstance(e, urllib.error.HTTPError):
        return e.code in (429, 500, 502, 503, 504)
    return isinstance(e, OSError)


class Report:
    """What a job did, for the email. Used as `with Report("holidays") as told:`, so that a job that
    fails says so, and why, and the rest of the night goes on."""

    def __init__(self, job: str):
        self.job = job
        self.found = ""
        self.changed: list[str] = []
        self.problems: list[str] = []
        self.look: list[str] = []
        self.coming: list[str] = []
        self.waiting: list[str] = []
        self.failed = False
        # Not all of it could be done, though nothing is wrong: it does not count as having gone through.
        self.partly = False

    # Every line is read by a person over breakfast: whole sentences, which say what happened, what the
    # site does about it, and what is left to do. What follows on lines of its own is the detail.

    def change(self, line: str) -> None:
        """The site has been brought up to date, and nothing is left to do."""
        self.changed.append(line)
        print(f"  {line}")

    def check(self, line: str) -> None:
        """New tonight, and only a person can say what the site should do about it."""
        self.look.append(line)
        print(f"  TO CHECK: {line}")

    def come(self, line: str) -> None:
        """Has not happened yet."""
        self.coming.append(line)
        print(f"  COMING UP: {line}")

    def problem(self, line: str) -> None:
        self.problems.append(line)
        print(f"  PROBLEM: {line}")

    def wait(self, line: str) -> None:
        """Known already, and still for a person to do."""
        self.waiting.append(line)

    def __enter__(self) -> "Report":
        return self

    def __exit__(self, kind, e, _trace) -> bool:
        if e is not None:
            self.failed = True
            said = str(e.code) if isinstance(e, SystemExit) else reason(e)
            self.problem(said)
            if not isinstance(e, (SystemExit, Refused, OSError)):
                traceback.print_exc(file=sys.stdout)
        path = os.path.join(REPORTS, f"{self.job}.json")
        now = int(time.time())
        before = read_json(path, {})
        write_json(
            path,
            {
                "job": self.job,
                "at": now,
                # When it last went through with nothing wrong.
                "good": before.get("good") if self.failed or self.problems or self.partly else now,
                "failed": self.failed,
                "found": self.found,
                "changed": self.changed,
                "look": self.look,
                "coming": self.coming,
                "problems": self.problems,
                "waiting": self.waiting,
            },
            lines=True,
        )
        print(f"{self.job}: {'FAILED' if self.failed else self.found or 'done'}")
        return not isinstance(e, KeyboardInterrupt)


def last_good(job: str) -> float:
    """How many days ago a job last went through with nothing wrong."""
    good = (read_json(os.path.join(REPORTS, f"{job}.json"), {}) or {}).get("good")
    return (time.time() - good) / 86400 if good else float("inf")


def said_date(day: datetime.date | str) -> str:
    """4 May 2027."""
    if isinstance(day, str):
        day = datetime.date.fromisoformat(day[:10])
    return f"{day.day} {day:%B %Y}"
