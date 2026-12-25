"""Fetching, and saying what happened."""

import gzip
import http.server
import threading

from tests.common import Night, keep

WHOLE = b"<html>" + b"x" * 5000 + b"</html>"


class Site(http.server.BaseHTTPRequestHandler):
    asked: list[str] = []

    def do_GET(self):
        Site.asked.append(self.path)
        times = Site.asked.count(self.path)
        body, code, heads = WHOLE, 200, {}
        if self.path == "/moved":
            code = 404
        elif self.path == "/busy" and times < 3:
            code = 503
        elif self.path == "/zipped":
            body, heads = gzip.compress(WHOLE), {"Content-Encoding": "gzip"}
        elif self.path == "/half-zipped":
            body, heads = gzip.compress(WHOLE)[:-20], {"Content-Encoding": "gzip"}
        elif self.path == "/people-only":
            heads = {"x-amzn-waf-action": "challenge"}
        self.send_response(code)
        for name, its in heads.items():
            self.send_header(name, its)
        # Half of it comes, and then the line is cut.
        half = self.path == "/half" or self.path == "/half-once" and times == 1
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body[: len(body) // 2] if half else body)
        self.close_connection = True

    def log_message(self, *_):
        pass


class Fetching(Night):
    def setUp(self):
        super().setUp()
        Site.asked = []
        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Site)
        self.at = f"http://127.0.0.1:{self.server.server_port}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()

    def why(self, path: str, **more) -> str:
        with self.assertRaises(Exception) as caught:
            keep.fetch(self.at + path, **more)
        return keep.reason(caught.exception)

    def test_whole(self):
        self.assertEqual(keep.fetch(self.at + "/"), WHOLE)
        self.assertEqual(keep.fetch(self.at + "/zipped"), WHOLE)

    def test_busy_is_tried_again(self):
        self.assertEqual(keep.fetch(self.at + "/busy"), WHOLE)

    def test_moved_is_not(self):
        self.assertEqual(self.why("/moved"), "the page is no longer there")
        self.assertEqual(len(Site.asked), 1)

    def test_people_only(self):
        self.assertIn("does not let a program", self.why("/people-only"))
        self.assertEqual(len(Site.asked), 1)

    def test_half(self):
        self.assertEqual(self.why("/half"), "only part of it came")
        self.assertEqual(self.why("/half-zipped"), "only part of it came")
        self.assertEqual(len(Site.asked), 6)
        self.assertEqual(keep.fetch(self.at + "/half-once"), WHOLE)

    def test_too_little(self):
        self.assertEqual(self.why("/", least=9000), f"only {len(WHOLE):,} bytes came")

    def test_network_down(self):
        self.server.shutdown()
        self.server.server_close()
        self.assertIn("no connection", self.why("/"))


class Reports(Night):
    def test_one_that_fails_says_why_and_stops_nothing(self):
        with keep.Report("one") as told:
            told.found = "well"
        good = self.report("one")["good"]
        with keep.Report("one") as told:
            raise keep.Refused("it was half a page")
        told = self.report("one")
        self.assertTrue(told["failed"])
        self.assertEqual(told["problems"], ["it was half a page"])
        # When it last went well is not forgotten.
        self.assertEqual(told["good"], good)

    def test_one_with_a_problem_is_not_good(self):
        with keep.Report("one") as told:
            told.problem("a page did not come")
        self.assertIsNone(self.report("one")["good"])
        self.assertEqual(keep.last_good("one"), float("inf"))
