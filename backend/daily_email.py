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
import textwrap
import time

import keep

NOTES = os.environ.get("MAGSHELPER_NOTES", "")
SITE = os.environ.get("MAGSHELPER_SITE", "")
HOST = os.environ.get("MAGSHELPER_HOST", "magshelper.co.uk")
SENDER = "MagsHelper <site@magshelper.co.uk>"
SEEN = "email_seen.json"
# As many changes to one thing as are listed. The rest are counted, and are in its report.
MOST = 12

# How wide it is. A mail program in a terminal breaks a longer line in the middle of a word.
WIDTH = 84

# Each thing in the email: what it is called, whose report is in it, how many days old that may be, and
# what the subject says where the job failed.
THINGS = [
    ("Offences", "offences", 1, "the list of offences was not updated"),
    ("Guidelines", "guidelines", 1, "the guidelines were not updated"),
    ("Law", "law", 1, "the law was not checked"),
    ("Figures", "figures", 1, "the fines and other figures were not checked"),
    ("Postcodes", "areas", 31, "the postcodes were not updated"),
    ("Bank holidays", "holidays", 1, "the bank holidays were not updated"),
    ("Police stations", "stations", 1, "the police stations were not updated"),
    ("Crown Courts", "courts", 31, "the Crown Courts were not checked"),
]


class Line:
    """One thing in the email, and what there is to say of it."""

    def __init__(self, name: str):
        self.name = name
        self.says: list[str] = []
        self.changes: list[str] = []
        self.look: list[str] = []
        self.coming: list[str] = []
        self.problems: list[str] = []
        self.waiting: list[str] = []
        # What the subject says of it.
        self.failed: str | None = None


def jobs(now: float) -> list[Line]:
    out = []
    for name, job, days, failed in THINGS:
        line = Line(name)
        out.append(line)
        sentence = f"{failed[0].upper()}{failed[1:]}"
        told = keep.read_json(os.path.join(keep.REPORTS, f"{job}.json"))
        if not told:
            line.problems.append(f"{sentence}. This has never been done on this server.")
            line.failed = failed
            continue
        at = told["at"]
        if now - at > (days + 0.5) * 86400:
            line.problems.append(f"{sentence}. It was last done on {keep.said_date(datetime.date.fromtimestamp(at))}.")
            line.failed = failed
        # The monthly ones are quiet between times, unless the last one went wrong.
        if now - at < 86400:
            line.changes += told["changed"]
            line.look += told.get("look", [])
            line.coming += told.get("coming", [])
        line.waiting += told["waiting"]
        if told["failed"]:
            # What stopped it was the last thing it said.
            *others, why = told["problems"] or ["it did not say why"]
            line.problems += [f"{sentence}. MagsHelper goes on with what it had, and it will be tried again tonight.\nThe reason: {why}", *others]
            line.failed = failed
        else:
            line.problems += told["problems"]
            if told["found"]:
                line.says.append(told["found"])
    return out


def noted(name: str) -> dict:
    return keep.read_json(os.path.join(NOTES, f"{name}.json"), {}) or {}


def site(now: float) -> Line:
    """Whether what is on GitHub is what is published."""
    line = Line("Website")
    note = noted("site")
    commit = ""
    try:
        with open(os.path.join(SITE, "published"), encoding="ascii") as f:
            commit = f.read().strip()[:7]
    except OSError:
        pass
    if not note:
        line.problems.append("The server has never looked on GitHub for a new version of MagsHelper.")
    elif now - note["at"] > 1.5 * 86400:
        line.problems.append(f"The server has not looked on GitHub for a new version of MagsHelper since {keep.said_date(datetime.date.fromtimestamp(note['at']))}.")
    elif note["result"] != "success":
        last = "\n".join(note["said"][-5:])
        line.problems.append(f"There is a new version of MagsHelper on GitHub, but it could not be put on the website. The website still has the version before it.\nWhat the server said:\n{last}")
    elif any("Published" in said for said in note["said"]):
        line.changes.append(f"The new version of MagsHelper on GitHub is now on the website ({commit}).")
    if line.problems:
        line.failed = "the new version was not put on the website"
    line.says.append(f"The version on the website is {commit}." if commit else "No version has been put on the website.")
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
        line.problems.append(f"The server could not update its own software. It goes on with what it had.\nWhat the server said:\n" + "\n".join(note["said"][-3:]))
        line.failed = "the server was not updated"
    elif not note or now - note["at"] > 1.5 * 86400:
        line.problems.append("The server has not updated its own software since " + (keep.said_date(datetime.date.fromtimestamp(note["at"])) if note else "it was set up") + ".")
        line.failed = "the server was not updated"
    done = [said for said, was, is_now in (("Its software was updated.", seen.get("system"), system), ("It was restarted.", seen.get("started"), started)) if was and was != is_now]
    line.says += done or ["Running, with nothing new."]
    used = shutil.disk_usage(SITE or "/")
    full = round(100 * used.used / used.total)
    line.says.append(f"Its disk is {full}% full.")
    if full > 85:
        line.problems.append(f"The server's disk is {full}% full. Something needs to be cleared from it.")
        line.failed = line.failed or "the server's disk is nearly full"
    try:
        ends, answer = certificate(HOST)
        line.says.append(f"The website's security certificate lasts until {keep.said_date(ends)}, and is renewed by itself.")
        if (ends - datetime.date.fromtimestamp(now)).days < 14:
            line.problems.append(f"The website's security certificate runs out on {keep.said_date(ends)} and has not been renewed. After that day, browsers will warn people away.")
            line.failed = line.failed or "the site's certificate is running out"
        if answer != 200:
            line.problems.append(f"The website did not give a page when it was asked for one. It answered with error {answer}.")
            line.failed = "the site is not answering"
    except (OSError, http.client.HTTPException, KeyError) as e:
        line.problems.append(f"The website did not answer when it was asked for a page.\nThe reason: {e}")
        line.failed = "the site is not answering"
    try:
        listed = subprocess.run(["systemctl", "list-units", "--failed", "--plain", "--no-legend"], capture_output=True, text=True, timeout=30)
        broken = [row.split()[0] for row in listed.stdout.splitlines() if row.strip()]
        # Told of already, above.
        broken = [unit for unit in broken if unit not in ("magshelper-site.service", "nixos-upgrade.service")]
        if broken:
            line.problems.append(f"These parts of the server are not running: {', '.join(broken)}.")
            line.failed = line.failed or "something on the server is not running"
    except (OSError, subprocess.TimeoutExpired):
        pass
    if keeping:
        keep.write_json(keep.held(SEEN), {"system": system, "started": started})
    return line


def subject(lines: list[Line]) -> str:
    failed = [line.failed for line in lines if line.failed]
    partly = [line.name[0].lower() + line.name[1:] if line.name != "Crown Courts" else line.name for line in lines if line.problems and not line.failed]
    if failed:
        return f"MagsHelper: PROBLEM, {failed[0]}" + (f", and {len(failed) - 1} more" if len(failed) > 1 else "")
    if partly:
        return f"MagsHelper: PROBLEM with the {' and the '.join(partly)}"
    look = sum(len(line.look) for line in lines)
    if look:
        return f"MagsHelper: {look} thing{'' if look == 1 else 's'} for you to check"
    if coming := sum(len(line.coming) for line in lines):
        return f"MagsHelper: all well, and {coming} change{'' if coming == 1 else 's'} in the law coming up"
    changed = sum(len(line.changes) for line in lines)
    return "MagsHelper: all well" + (f", {changed} thing{'' if changed == 1 else 's'} updated" if changed else ", nothing new")


def opening(lines: list[Line]) -> str:
    """The first thing read: whether anything is wrong, and whether there is anything to do."""
    look = sum(len(line.look) for line in lines)
    check = f"There {'is 1 thing' if look == 1 else f'are {look} things'} for you to check." if look else ""
    if any(line.problems for line in lines):
        return f"Something went wrong. It is explained below. {check}".strip()
    if check:
        return f"MagsHelper is working. {check}"
    if any(line.coming for line in lines):
        return "MagsHelper is working. There is nothing for you to do today, but the law is going to change."
    return "MagsHelper is working. There is nothing for you to do."


def wrapped(text: str, first: str = "", rest: str = "") -> str:
    # An address is left whole, so that it can still be opened.
    return textwrap.fill(text, WIDTH, initial_indent=first, subsequent_indent=rest, break_long_words=False, break_on_hyphens=False)


def section(title: str, items: list[tuple[str, list[str]]]) -> str:
    """A heading, and under it each piece of news with a line's space round it."""
    out = [f"{title.upper()}\n{'-' * len(title)}"]
    for name, its in items:
        for item in its[:MOST]:
            first, *more = item.split("\n")
            out.append("\n".join([wrapped(first, "* ", "  "), *(wrapped(m.strip(), "  ", "    ") for m in more if m.strip())]))
        if len(its) > MOST:
            out.append(f"* And {len(its) - MOST} more like this ({name}).")
    return "\n\n".join(out)


def compose(lines: list[Line], today: datetime.date) -> tuple[str, str]:
    parts = [wrapped(opening(lines))]
    for title, of in (
        ("What went wrong", lambda line: line.problems),
        ("For you to check", lambda line: line.look),
        ("Coming up", lambda line: line.coming),
        ("Updated on MagsHelper", lambda line: line.changes),
        # What waits for a person is said once a week.
        ("Still waiting for you", lambda line: line.waiting if today.weekday() == 0 else []),
    ):
        items = [(line.name, of(line)) for line in lines if of(line)]
        if items:
            parts.append(section(title, items))
    across = max(len(line.name) for line in lines) + 3
    table = [wrapped(" ".join(line.says), line.name.ljust(across), " " * across) for line in lines if line.says]
    if table:
        title = "Everything that was looked at"
        parts.append(f"{title.upper()}\n{'-' * len(title)}\n\n" + "\n".join(table))
    return subject(lines), "\n\n\n".join(parts) + "\n"


def written(now: float, keeping: bool = True) -> tuple[str, str]:
    """The email. Were one part of it to go wrong, the rest is sent and says so."""
    lines: list[Line] = []
    for part, of in ((lambda: [site(now)], "Website"), (lambda: jobs(now), "Jobs"), (lambda: [server(now, keeping)], "Server")):
        try:
            lines += part()
        except Exception as e:
            line = Line(of)
            line.problems.append(f"This part of the email could not be written: {of}.\nThe reason: {type(e).__name__}: {e}")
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
