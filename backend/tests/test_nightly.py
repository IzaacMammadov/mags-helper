"""Running one job after another, putting a new version in place, and the email."""

import datetime
import json
import os
import subprocess
import sys
import time

import daily_email
import lists
import nightly
from tests.common import BACKEND, Night, keep

sys.path.insert(0, os.path.join(BACKEND, "..", "server"))
import take_data  # noqa: E402

GOOD = ["offences", "guidelines", "law", "figures", "areas", "holidays", "stations", "courts"]


class Jobs(Night):
    """nightly.run is given a script of its own to run."""

    def script(self, text: str) -> list[str]:
        path = os.path.join(keep.HELD, "job.py")
        keep.write_bytes(path, f"import sys\nsys.path.insert(0, {BACKEND!r})\nimport keep\n{text}".encode())
        return [path]

    def test_one_that_goes_well(self):
        nightly.run(self.script("with keep.Report('one') as t: t.found = 'all'"), ["one"], 1)
        self.quiet("one")

    def test_one_that_dies(self):
        nightly.run(self.script("print('half way')\nraise MemoryError('no room')"), ["one"], 1)
        told = self.report("one")
        self.assertTrue(told["failed"])
        self.assertIn("it stopped (1)", told["problems"][0])
        self.assertIn("MemoryError: no room", told["problems"][0])

    def test_one_that_hangs(self):
        nightly.run(self.script("import threading\nprint('begun', flush=True)\nthreading.Event().wait()"), ["one"], 0.02)
        self.assertEqual(self.report("one")["problems"], ["it was not done after 0.02 minutes: begun"])

    def test_the_monthly_ones(self):
        ran: list[str] = []
        real, nightly.run = nightly.run, lambda command, reports, minutes: ran.append(reports[0])
        argv, sys.argv = sys.argv, ["nightly.py"]
        try:
            nightly.main()
            self.assertEqual(ran, [reports[0] for _, reports, _, _ in nightly.JOBS])
            for job in GOOD:
                with keep.Report(job):
                    pass
            ran.clear()
            nightly.main()
            self.assertNotIn("areas", ran)
            self.assertIn("law", ran)
            # One that went wrong is not left for a month.
            with keep.Report("areas") as told:
                told.problem("the Directory came only in part")
                told_good = keep.last_good("areas")
            self.assertLess(told_good, 1)
            path = os.path.join(keep.REPORTS, "areas.json")
            keep.write_json(path, self.report("areas") | {"good": time.time() - 29 * 86400})
            ran.clear()
            nightly.main()
            self.assertIn("areas", ran)
        finally:
            nightly.run, sys.argv = real, argv


class NewVersion(Night):
    """take_data.py: what comes with a new version, and what the server has brought up to date since."""

    def setUp(self):
        super().setUp()
        self.ready, self.live = (os.path.join(keep.HELD, n) for n in ("ready", "live"))
        self.its = os.path.join(keep.HELD, "its")
        for name in ("offences.json", "guidelines.json", "notes.json", "words.json", "limits.json", "figures.json", "bank_holidays.json", "postcodes.bin"):
            self.send(name, f"came {name}")
        self.send("areas.json", json.dumps({"format": 1, "edition": "November 2026"}))
        self.send("stations.json", json.dumps({"format": 1, "taken": "2026-12-23"}))
        for name in ("main.py", "offence_index.json", "guideline_map.json", "courts_read.json"):
            self.put(f"{self.ready}/live/backend/{name}", "1")
        self.put(f"{self.ready}/live/CJS_Codes.csv", "1")
        self.take()

    def put(self, path: str, text: str) -> None:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)

    def send(self, name: str, text: str) -> None:
        self.put(f"{self.ready}/live/frontend/public/data/{name}", text)

    def here(self, name: str, text: str | None = None) -> str:
        path = f"{self.live}/frontend/public/data/{name}"
        if text is not None:
            self.put(path, text)
        with open(path, encoding="utf-8") as f:
            return f.read()

    def take(self, everything: bool = False) -> None:
        take_data.take(self.ready, self.live, self.its, everything)

    def test_new_code_leaves_the_data_alone(self):
        self.here("guidelines.json", "tonight's")
        self.put(f"{self.its}/pages/theft.html.gz", "kept")
        self.put(f"{self.its}/guideline_map.json", "tonight's")
        self.put(f"{self.ready}/live/backend/main.py", "2")
        self.take()
        self.assertEqual(self.here("guidelines.json"), "tonight's")
        with open(f"{self.live}/backend/main.py", encoding="utf-8") as f:
            self.assertEqual(f.read(), "2")
        self.assertTrue(os.path.exists(f"{self.its}/pages/theft.html.gz"))
        self.assertTrue(os.path.exists(f"{self.its}/guideline_map.json"))

    def test_new_postcodes_from_github_reach_the_site(self):
        self.send("postcodes.bin", "new")
        self.send("areas.json", json.dumps({"format": 1, "edition": "February 2027"}))
        self.take()
        self.assertEqual(self.here("postcodes.bin"), "new")

    def test_older_postcodes_do_not_take_the_place_of_newer(self):
        self.here("areas.json", json.dumps({"format": 1, "edition": "May 2027"}))
        self.here("postcodes.bin", "tonight's")
        self.send("postcodes.bin", "new")
        self.send("areas.json", json.dumps({"format": 1, "edition": "February 2027"}))
        self.take()
        self.assertEqual(self.here("postcodes.bin"), "tonight's")
        # Unless they are laid out in another way, which the new page needs.
        self.send("areas.json", json.dumps({"format": 2, "edition": "February 2027"}))
        self.take()
        self.assertEqual(self.here("postcodes.bin"), "new")

    def test_files_made_together_are_taken_together(self):
        self.here("notes.json", "tonight's")
        self.send("guidelines.json", "a new layout")
        self.take()
        self.assertEqual((self.here("guidelines.json"), self.here("notes.json")), ("a new layout", "came notes.json"))

    def test_a_kind_of_file_not_known_of(self):
        self.send("limits.json", "1")
        self.take()
        self.assertEqual(self.here("limits.json"), "1")
        self.here("limits.json", "tonight's")
        self.take()
        self.assertEqual(self.here("limits.json"), "tonight's")
        self.send("limits.json", "2")
        self.take()
        self.assertEqual(self.here("limits.json"), "2")

    def test_new_police_stations_leave_the_times_read_here(self):
        def stations(taken: str, yeovil: dict, other: str, **more) -> str:
            its = [{"name": "Yeovil", "from": lists.AVON + "yeovil"} | yeovil, {"name": "Tewkesbury", "hours": other}]
            return json.dumps({"format": 1, "taken": taken, "stations": its, "read": {}} | more)

        old, new, later = "Monday to Thursday: 9am to 5pm", "Monday to Friday: 9am to 5pm", "Monday to Friday: 9am to 4pm"
        read = {new: {"status": "Open"}}
        self.here("stations.json", stations("2026-12-23", {"hours": new, "new": [later, "2027-02-27"]}, "closed", read=read))
        self.send("stations.json", stations("2027-03-01", {"hours": old, "shut": True}, "10am to 4pm", read={"x": {}}))
        self.take()
        now = json.loads(self.here("stations.json"))
        yeovil, tewkesbury = now["stations"]
        self.assertEqual((yeovil["hours"], yeovil["new"], "shut" in yeovil), (new, [later, "2027-02-27"], False))
        self.assertEqual((tewkesbury["hours"], now["taken"], now["read"]), ("10am to 4pm", "2027-03-01", {"x": {}} | read))
        # The same version again changes nothing.
        self.take()
        self.assertEqual(json.loads(self.here("stations.json")), now)
        # Laid out in another way, or where all is asked for, they are taken as they came.
        self.send("stations.json", stations("2027-03-02", {"hours": old}, "closed", format=2))
        self.take()
        self.assertEqual(json.loads(self.here("stations.json"))["stations"][0]["hours"], old)
        self.here("stations.json", stations("2027-03-02", {"hours": new}, "closed", format=2))
        self.take(everything=True)
        self.assertEqual(json.loads(self.here("stations.json"))["stations"][0]["hours"], old)

    def test_all_of_it(self):
        self.here("guidelines.json", "tonight's")
        self.take(everything=True)
        self.assertEqual(self.here("guidelines.json"), "came guidelines.json")


class Email(Night):
    def setUp(self):
        super().setUp()
        self.notes, self.site = (os.path.join(keep.HELD, n) for n in ("notes", "site"))
        for folder in (self.notes, self.site):
            os.makedirs(folder)
        self.now = time.time()
        self.commit("0123456789abcdef")
        for name in ("site", "upgrade"):
            self.note(name, "success", ["Nothing new since 0123456"])
        for job in GOOD:
            with keep.Report(job) as told:
                told.found = f"all the {job}"
        self.was = daily_email.NOTES, daily_email.SITE, daily_email.certificate, daily_email.shutil.disk_usage, daily_email.subprocess.run
        daily_email.NOTES, daily_email.SITE = self.notes, self.site
        daily_email.certificate = lambda host: (datetime.date.today() + datetime.timedelta(60), 200)
        daily_email.shutil.disk_usage = lambda path: type("Used", (), {"used": 30, "total": 100})
        daily_email.subprocess.run = lambda *_, **__: subprocess.CompletedProcess([], 0, stdout="")

    def tearDown(self):
        daily_email.NOTES, daily_email.SITE, daily_email.certificate, daily_email.shutil.disk_usage, daily_email.subprocess.run = self.was

    def commit(self, its: str) -> None:
        keep.write_bytes(os.path.join(self.site, "published"), its.encode())

    def note(self, name: str, result: str, said: list[str], at: float | None = None) -> None:
        keep.write_json(os.path.join(self.notes, f"{name}.json"), {"at": int(at or self.now), "result": result, "said": said})

    def write(self) -> tuple[str, str]:
        return daily_email.written(self.now)

    def test_all_up_to_date(self):
        subject, body = self.write()
        self.assertEqual(subject, "MagsHelper: all well, nothing new")
        self.assertTrue(body.startswith("MagsHelper is working. There is nothing for you to do.\n\n\nEVERYTHING THAT WAS LOOKED AT\n"))
        for name in ("Website", *(name for name, *_ in daily_email.THINGS), "Server"):
            self.assertRegex(body, rf"(?m)^{name}  +\S")
        self.assertRegex(body, r"Its disk is\s+30% full\.")
        self.assertLessEqual(max(map(len, body.splitlines())), daily_email.WIDTH)

    def test_what_changed(self):
        self.note("site", "success", ["Building 0123", "Published 0123456789abcdef"])
        with keep.Report("law") as told:
            told.change("Something is up to date.\nBefore: 12\nNow: 6")
        subject, body = self.write()
        self.assertEqual(subject, "MagsHelper: all well, 2 things updated")
        self.assertIn("nothing for you to do", body)
        self.assertIn("UPDATED ON MAGSHELPER\n---------------------\n\n* The new version of MagsHelper on GitHub is now on the website (0123456).\n\n", body)
        self.assertIn("\n\n* Something is up to date.\n  Before: 12\n  Now: 6\n\n", body)

    def test_what_is_to_be_checked_comes_first_and_what_is_to_come_after(self):
        with keep.Report("law") as told:
            told.come("Section 80 will change.")
        subject, body = self.write()
        self.assertEqual(subject, "MagsHelper: all well, and 1 change in the law coming up")
        self.assertIn("COMING UP\n---------\n\n* Section 80 will change.\n", body)
        with keep.Report("law") as told:
            told.change("It was updated.")
            told.come("Section 80 will change.")
            told.check("Section 224 has changed.\nRead it: https://www.legislation.gov.uk/" + "x" * 90)
        subject, body = self.write()
        self.assertEqual(subject, "MagsHelper: 1 thing for you to check")
        self.assertIn("There is 1 thing for you to check.", body)
        places = [body.index(title) for title in ("FOR YOU TO CHECK", "COMING UP", "UPDATED ON MAGSHELPER", "EVERYTHING")]
        self.assertEqual(places, sorted(places))
        self.assertIn("https://www.legislation.gov.uk/" + "x" * 90 + "\n", body)

    def test_a_report_from_before_there_were_these(self):
        its = self.report("courts")
        keep.write_json(os.path.join(keep.REPORTS, "courts.json"), {k: v for k, v in its.items() if k not in ("look", "coming")})
        self.assertEqual(self.write()[0], "MagsHelper: all well, nothing new")

    def test_a_great_many_changes_are_counted(self):
        with keep.Report("guidelines") as told:
            for n in range(40):
                told.change(f"Guideline {n}: the steps")
        subject, body = self.write()
        self.assertEqual(subject, "MagsHelper: all well, 40 things updated")
        self.assertIn(f"* And {40 - daily_email.MOST} more like this (Guidelines).\n", body)

    def test_problems(self):
        self.note("site", "exit-code", ["Building 0123", "npm error", "src/App.tsx(3,1): error TS1005"])
        subject, body = self.write()
        self.assertEqual(subject, "MagsHelper: PROBLEM, the new version was not put on the website")
        self.assertTrue(body.startswith("Something went wrong. It is explained below."))
        self.assertIn("error TS1005", body)
        with keep.Report("areas") as told:
            raise keep.Refused("the Directory came only in part")
        self.assertEqual(self.write()[0], "MagsHelper: PROBLEM, the new version was not put on the website, and 1 more")
        self.assertIn("  The reason: the Directory came only in part\n", self.write()[1])
        self.note("site", "success", [])
        self.assertEqual(self.write()[0], "MagsHelper: PROBLEM, the postcodes were not updated")
        with keep.Report("areas"):
            pass
        with keep.Report("stations") as told:
            told.problem("Police Scotland's opening times were left as they are")
        self.assertEqual(self.write()[0], "MagsHelper: PROBLEM with the police stations")

    def test_a_job_that_was_never_run(self):
        os.remove(os.path.join(keep.REPORTS, "law.json"))
        self.assertEqual(self.write()[0], "MagsHelper: PROBLEM, the law was not checked")
        with keep.Report("law"):
            pass
        path = os.path.join(keep.REPORTS, "law.json")
        keep.write_json(path, self.report("law") | {"at": self.now - 3 * 86400})
        self.assertIn("The law was not checked. It was last done on ", self.write()[1])
        self.note("upgrade", "success", [], self.now - 4 * 86400)
        self.assertIn("The server has not updated its own software since", self.write()[1])

    def test_old_news_is_not_told_again(self):
        with keep.Report("areas") as told:
            told.change("Postcodes: February 2027")
        path = os.path.join(keep.REPORTS, "areas.json")
        keep.write_json(path, self.report("areas") | {"at": self.now - 9 * 86400})
        self.assertEqual(self.write()[0], "MagsHelper: all well, nothing new")

    def test_what_is_new_on_the_server_is_not_used_up_by_looking(self):
        self.write()
        keep.write_json(keep.held(daily_email.SEEN), {"system": "/nix/store/older", "started": 1})
        for _ in range(2):
            self.assertRegex(daily_email.written(self.now, keeping=False)[1], "Server +Its software was updated. It was restarted.")
        self.assertRegex(self.write()[1], "Server +Its software was updated. It was restarted.")
        self.assertRegex(self.write()[1], "Server +Running, with nothing new.")

    def test_the_server(self):
        daily_email.certificate = lambda host: (datetime.date.today() + datetime.timedelta(5), 200)
        self.assertEqual(self.write()[0], "MagsHelper: PROBLEM, the site's certificate is running out")

        def refused(host):
            raise ConnectionRefusedError("refused")

        daily_email.certificate = refused
        self.assertEqual(self.write()[0], "MagsHelper: PROBLEM, the site is not answering")
        self.assertRegex(self.write()[1], "Server +")

    def test_a_part_that_breaks_does_not_stop_it(self):
        keep.write_json(os.path.join(self.notes, "site.json"), {"at": "yesterday"})
        subject, body = self.write()
        self.assertEqual(subject, "MagsHelper: PROBLEM, the email could not be written in full")
        self.assertRegex(body, "Law +all the law")

    def test_what_waits_for_a_person_is_said_on_mondays(self):
        with keep.Report("law") as told:
            told.wait("This has changed: Section 224")
        lines = daily_email.jobs(self.now)
        self.assertNotIn("Section 224", daily_email.compose(lines, datetime.date(2026, 12, 27))[1])
        self.assertIn("STILL WAITING FOR YOU\n---------------------\n\n* This has changed", daily_email.compose(lines, datetime.date(2026, 12, 28))[1])

    def test_sending(self):
        """What sendmail is given."""
        sent = {}
        daily_email.subprocess.run = lambda command, input=None, **_: sent.update(command=command, input=input) if command[0] == "sendmail" else subprocess.CompletedProcess([], 0, stdout="")
        to = os.path.join(keep.HELD, "to")
        keep.write_bytes(to, b"somebody@example.org\n")
        os.environ["MAGSHELPER_MAIL_TO"] = to
        argv, sys.argv = sys.argv, ["daily_email.py"]
        try:
            daily_email.main()
        finally:
            sys.argv = argv
        self.assertEqual(sent["command"], ["sendmail", "-t", "-f", "site@magshelper.co.uk"])
        text = sent["input"].decode("ascii")
        for head in ("To: somebody@example.org\n", "From: MagsHelper <site@magshelper.co.uk>\n", "Subject: MagsHelper: all well, nothing new\n"):
            self.assertIn(head, text)
