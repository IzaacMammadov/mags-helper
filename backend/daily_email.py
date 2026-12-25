#!/usr/bin/env python3
"""The morning's email: whether all is well, and what changed. It is written whatever happened, from the
reports each job left (keep.py) and what the server says of itself, and handed to sendmail, which keeps
trying until it is taken.

    python3 backend/daily_email.py --print    # look at it, and send nothing

    MAGSHELPER_MAIL_TO    a file with the address it goes to in it
    MAGSHELPER_NOTES      where the server leaves how its own jobs ended (server/note.sh)
    MAGSHELPER_SITE       where the site is
"""

import argparse
import datetime
import email.message
import email.policy
import email.utils
import http.client
import os
import shutil
import socket
import ssl
import subprocess
import sys
import time

import keep

NOTES = os.environ.get("MAGSHELPER_NOTES", "")
SITE = os.environ.get("MAGSHELPER_SITE", "")
HOST = os.environ.get("MAGSHELPER_HOST", "magshelper.co.uk")
SENDER = "MagsHelper <site@magshelper.co.uk>"
SEEN = "email_seen.json"
# As many changes to one thing as are listed. The rest are counted, and are in its report.
MOST = 12

# Each line of the email: what it is called, whose reports are in it, how many days old they may be, and
# what the subject says where the job failed.
THINGS = [
    ("Offences", ["offences"], 1, "the offences were not updated"),
    ("Guidelines", ["guidelines"], 1, "the guidelines were not updated"),
    ("Law", ["law"], 1, "the law was not checked"),
    ("Figures", ["figures"], 1, "the figures were not checked"),
    ("Postcodes", ["areas"], 31, "the postcodes were not updated"),
    ("Lists", ["holidays", "stations", "courts"], 31, "the lists were not updated"),
]


class Line:
    """One thing in the email, and what is under it."""

    def __init__(self, name: str):
        self.name = name
        self.says: list[str] = []
        self.changes: list[str] = []
        self.problems: list[str] = []
        self.waiting: list[str] = []
        # What the subject says of it.
        self.failed: str | None = None

    def text(self, mondays: bool) -> str:
        waiting = self.waiting if mondays else []
        out = f"{self.name}: {'; '.join(self.says) or 'no change'}"
        for mark, lines in (("PROBLEM: ", self.problems), ("", self.changes), ("To do: ", waiting)):
            for line in lines[:MOST]:
                first, *rest = line.split("\n")
                out += f"\n  - {mark}{first}" + "".join(f"\n    {r.strip()}" for r in rest)
            if len(lines) > MOST:
                out += f"\n  - and {len(lines) - MOST} more"
        return out


def jobs(now: float) -> list[Line]:
    out = []
    for name, reports, days, failed in THINGS:
        line = Line(name)
        for job in reports:
            told = keep.read_json(os.path.join(keep.REPORTS, f"{job}.json"))
            if not told:
                line.problems.append("it has never been done" if len(reports) == 1 else f"{job}: never done")
                line.failed = failed
                continue
            at = told["at"]
            # The monthly ones are quiet between times, unless the last one went wrong.
            tonight = now - at < 86400
            if now - at > (days + 0.5) * 86400:
                line.problems.append(f"{'' if len(reports) == 1 else f'{job}: '}not done since {keep.said_date(datetime.date.fromtimestamp(at))}")
                line.failed = failed
            if tonight:
                line.changes += told["changed"]
            line.problems += told["problems"]
            line.waiting += told["waiting"]
            if told["failed"]:
                line.failed = failed
            elif told["found"]:
                line.says.append(told["found"])
        out.append(line)
    return out


def noted(name: str) -> dict:
    return keep.read_json(os.path.join(NOTES, f"{name}.json"), {}) or {}


def site(now: float) -> Line:
    """Whether what is on GitHub is what is published."""
    line = Line("Site")
    note = noted("site")
    commit = ""
    try:
        with open(os.path.join(SITE, "published"), encoding="ascii") as f:
            commit = f.read().strip()[:7]
    except OSError:
        pass
    if not note:
        line.problems.append("the server has not looked for a new version")
    elif now - note["at"] > 1.5 * 86400:
        line.problems.append(f"the server has not looked for a new version since {keep.said_date(datetime.date.fromtimestamp(note['at']))}")
    elif note["result"] != "success":
        last = "\n".join(note["said"][-5:])
        line.problems.append(f"the new version was not published ({note['result']}). The site is as it was\n{last}")
    elif any("Published" in said for said in note["said"]):
        line.changes.append(f"New version published ({commit})")
    if line.problems:
        line.failed = "the site was not updated"
    line.says.append(f"at {commit}" if commit else "nothing published")
    return line


def certificate(host: str) -> tuple[datetime.date, int]:
    """The day the certificate runs out, and what the site answers, asked of this machine."""
    sent = ssl.create_default_context().wrap_socket(socket.create_connection(("127.0.0.1", 443), timeout=20), server_hostname=host)
    ends = datetime.datetime.fromtimestamp(ssl.cert_time_to_seconds(sent.getpeercert()["notAfter"])).date()
    asked = http.client.HTTPConnection(host)
    asked.sock = sent
    asked.request("GET", "/data/guidelines.json", headers={"Host": host})
    return ends, asked.getresponse().status


def server(now: float, keeping: bool) -> Line:
    """`keeping` where the email is to be sent: what it says is new is then no longer so."""
    line = Line("Server")
    seen = keep.read_json(keep.held(SEEN), {}) or {}
    system = os.path.realpath("/run/current-system")
    with open("/proc/stat", encoding="ascii") as f:
        started = int(next(row for row in f if row.startswith("btime")).split()[1])
    note = noted("upgrade")
    if note.get("result", "success") != "success":
        line.problems.append(f"it could not update itself ({note['result']})\n" + "\n".join(note["said"][-3:]))
        line.failed = "the server was not updated"
    elif not note or now - note["at"] > 1.5 * 86400:
        line.problems.append("it has not looked for updates since " + (keep.said_date(datetime.date.fromtimestamp(note["at"])) if note else "it was set up"))
        line.failed = "the server was not updated"
    done = [word for word, was, is_now in (("updated", seen.get("system"), system), ("restarted", seen.get("started"), started)) if was and was != is_now]
    line.says.append(" and ".join(done) or "nothing new")
    used = shutil.disk_usage(SITE or "/")
    full = round(100 * used.used / used.total)
    line.says.append(f"disk {full}% full")
    if full > 85:
        line.problems.append(f"the disk is {full}% full")
        line.failed = line.failed or "the server's disk is nearly full"
    try:
        ends, answer = certificate(HOST)
        line.says.append(f"certificate until {keep.said_date(ends)}")
        if (ends - datetime.date.fromtimestamp(now)).days < 14:
            line.problems.append("the certificate has not been renewed")
            line.failed = line.failed or "the site's certificate is running out"
        if answer != 200:
            line.problems.append(f"the site answered {answer} when it was asked for a page")
            line.failed = "the site is not answering"
    except (OSError, http.client.HTTPException, KeyError) as e:
        line.problems.append(f"the site did not answer when it was asked for a page ({e})")
        line.failed = "the site is not answering"
    try:
        listed = subprocess.run(["systemctl", "list-units", "--failed", "--plain", "--no-legend"], capture_output=True, text=True, timeout=30)
        broken = [row.split()[0] for row in listed.stdout.splitlines() if row.strip()]
        # Told of already, above.
        broken = [unit for unit in broken if unit not in ("magshelper-site.service", "nixos-upgrade.service")]
        if broken:
            line.problems.append(f"not running: {', '.join(broken)}")
            line.failed = line.failed or "something on the server is not running"
    except (OSError, subprocess.TimeoutExpired):
        pass
    if keeping:
        keep.write_json(keep.held(SEEN), {"system": system, "started": started})
    return line


def subject(lines: list[Line]) -> str:
    failed = [line.failed for line in lines if line.failed]
    partly = [line.name.lower() for line in lines if line.problems and not line.failed]
    if failed:
        return f"MagsHelper: PROBLEM, {failed[0]}" + (f", and {len(failed) - 1} more" if len(failed) > 1 else "")
    if partly:
        return f"MagsHelper: PROBLEM with the {' and the '.join(partly)}"
    changed = sum(len(line.changes) for line in lines)
    return f"MagsHelper: {changed} thing{'' if changed == 1 else 's'} changed" if changed else "MagsHelper: all up to date"


def compose(lines: list[Line], today: datetime.date) -> tuple[str, str]:
    # What waits for a person is said once a week.
    body = "\n".join(line.text(today.weekday() == 0) for line in lines)
    return subject(lines), body + "\n"


def written(now: float, keeping: bool = True) -> tuple[str, str]:
    """The email. Were one part of it to go wrong, the rest is sent and says so."""
    lines: list[Line] = []
    for part, of in ((lambda: [site(now)], "Site"), (lambda: jobs(now), "Jobs"), (lambda: [server(now, keeping)], "Server")):
        try:
            lines += part()
        except Exception as e:
            line = Line(of)
            line.problems.append(f"this could not be told: {type(e).__name__}: {e}")
            line.failed = "the email could not be written in full"
            lines.append(line)
    return compose(lines, datetime.date.fromtimestamp(now))


def main() -> None:
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--print", action="store_true", help="print it, and send nothing")
    show = args.parse_args().print
    said, body = written(time.time(), keeping=not show)
    if show:
        print(f"Subject: {said}\n\n{body}", end="")
        return
    with open(os.environ["MAGSHELPER_MAIL_TO"], encoding="utf-8") as f:
        to = f.read().strip()
    if "@" not in to or "\n" in to:
        sys.exit("The file with the address to send to does not have one address in it.")
    message = email.message.EmailMessage(policy=email.policy.SMTP)
    message["From"], message["To"], message["Subject"] = SENDER, to, said
    message["Date"] = email.utils.format_datetime(datetime.datetime.now().astimezone())
    message["Auto-Submitted"] = "auto-generated"
    message.set_content(body, cte="quoted-printable")
    subprocess.run(["sendmail", "-t", "-f", "site@magshelper.co.uk"], input=message.as_bytes(policy=email.policy.default), check=True)
    print(said)


if __name__ == "__main__":
    main()
