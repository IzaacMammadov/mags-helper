"""What the tests share: a folder of their own in place of the one the jobs write to, and a web that has
only the pages it is given, most of them saved from the real one in pages/."""

import gzip
import os
import shutil
import unittest
import urllib.error

import keep
from tests import TOP

BACKEND = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# A test clears both folders before it begins, so they had better be these.
for folder in (keep.HELD, keep.DATA):
    if not folder.startswith(TOP + os.sep):
        raise SystemExit(f"The tests would clear {folder}")

SHIPPED = os.path.join(BACKEND, "..", "frontend", "public", "data")


def page(name: str) -> bytes:
    with gzip.open(os.path.join(BACKEND, "tests", "pages", name + ".gz")) as f:
        return f.read()


def gone(url: str) -> urllib.error.HTTPError:
    return urllib.error.HTTPError(url, 404, "Not Found", {}, None)


def no_network(url: str, **_) -> bytes:
    raise urllib.error.URLError("Name or service not known")


class Web:
    """Stands in for keep.fetch. What it does not have is not there."""

    def __init__(self, pages: dict[str, bytes]):
        self.pages = pages
        self.asked: list[str] = []

    def __call__(self, url: str, least: int = 1, **_) -> bytes:
        self.asked.append(url)
        if url not in self.pages:
            raise gone(url)
        if len(self.pages[url]) < least:
            raise keep.Refused(f"only {len(self.pages[url]):,} bytes came")
        return self.pages[url]


class Night(unittest.TestCase):
    """Each test begins with nothing held."""

    def setUp(self) -> None:
        for folder in (keep.HELD, keep.DATA):
            shutil.rmtree(folder, ignore_errors=True)
            os.makedirs(folder)

    def ship(self, *names: str) -> None:
        """Begins with these files as the site has them."""
        for name in names:
            shutil.copyfile(os.path.join(SHIPPED, name), os.path.join(keep.DATA, name))

    def data(self, name: str) -> bytes:
        with open(os.path.join(keep.DATA, name), "rb") as f:
            return f.read()

    def report(self, job: str) -> dict:
        return keep.read_json(os.path.join(keep.REPORTS, f"{job}.json"))

    def quiet(self, job: str) -> dict:
        """The report of a job that has gone through with nothing to tell."""
        told = self.report(job)
        self.assertEqual((told["failed"], *(told[k] for k in ("changed", "look", "coming", "problems"))), (False, [], [], [], []))
        return told
