#!/usr/bin/env python3
"""Brings everything the site looks up, or rests on, up to date: each night, whatever may have changed,
and once a month what seldom does. One job after another, each on its own, so that one that fails or
hangs stops none of the rest; and each leaves its report for the morning's email (daily_email.py).

    python3 backend/nightly.py              # what the server does each night
    python3 backend/nightly.py --monthly    # with the monthly ones, whenever they were last done
"""

import argparse
import os
import subprocess
import sys
import time

import keep

# What to run, the reports it leaves, how many days go by between one and the next, and how many
# minutes it can take. The law is first: the figures are taken from it, and the offences show the figures.
JOBS = [
    (["law.py"], ["law"], 0, 30),
    (["figures.py"], ["figures"], 0, 5),
    (["build_data.py"], ["offences", "guidelines"], 0, 45),
    (["lists.py", "holidays"], ["holidays"], 0, 10),
    (["lists.py", "stations"], ["stations"], 0, 15),
    (["lists.py", "courts"], ["courts"], 28, 30),
    (["areas.py"], ["areas"], 28, 90),
]


def run(command: list[str], reports: list[str], minutes: float) -> None:
    """One job. One that ends without saying how is reported here, with the last of what it said."""
    began = int(time.time())
    try:
        done = subprocess.run(
            [sys.executable, os.path.join(keep.HERE, command[0]), *command[1:]],
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace", timeout=minutes * 60,
        )  # fmt: skip
        said, how = done.stdout, f"it stopped ({done.returncode})"
    except subprocess.TimeoutExpired as e:
        out = e.stdout or b""
        said, how = out.decode(errors="replace") if isinstance(out, bytes) else out, f"it was not done after {minutes:g} minutes"
    print(said, end="", flush=True)
    last = " / ".join(line.strip() for line in said.strip().splitlines()[-3:])
    for name in reports:
        told = keep.read_json(os.path.join(keep.REPORTS, f"{name}.json")) or {}
        if told.get("at", 0) < began:
            with keep.Report(name) as told:
                raise keep.Refused(f"{how}{f': {last}' if last else ''}")


def main() -> None:
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--monthly", action="store_true", help="do the monthly jobs too")
    monthly = args.parse_args().monthly
    for command, reports, days, minutes in JOBS:
        # One that did not go through is tried again the next night.
        if monthly or any(keep.last_good(name) >= days - 0.5 for name in reports):
            run(command, reports, minutes)


if __name__ == "__main__":
    main()
