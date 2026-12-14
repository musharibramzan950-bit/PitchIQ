"""Run from the project root with python -m unittest discover -s tests -v."""

import itertools
import json
import math
import tempfile
import threading
import unittest
from http.client import HTTPConnection
from pathlib import Path

from backend.model import ROOT, matches, replay
from backend.server import AppServer
from backend.service import Analytics, Saved


class FootballTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = Analytics()

    def test_coverage(self):
        data = list(matches())
        self.assertEqual(len(data), 17937)
        self.assertEqual(
            self.engine.info["evaluation"]["matches"], sum(m.year == 2025 for m in data)
        )
        self.assertEqual([g.date for g in data], sorted(g.date for g in data))
        self.assertEqual(sum(map(len, self.engine.tables.values())), 96)
        for teams in self.engine.tables.values():
            self.assertEqual(sum(t["gf"] for t in teams), sum(t["ga"] for t in teams))
            for t in teams:
                self.assertEqual(t["points"], 3 * t["wins"] + t["draws"])
                self.assertEqual(len(t["games"]), (len(teams) - 1) * 2)
                crest = ROOT / "frontend/public/crests" / (t["crest"] + ".png")
                self.assertEqual(
                    crest.read_bytes()[:8], bytes.fromhex("89504e470d0a1a0a")
                )

    def test_strictly_past_inputs(self):
        state = {}
        for game, x, y in replay(state):
            self.assertEqual(len(x), len(self.engine.model["features"]))
            self.assertEqual(x[1], -y[1])
            for club in game.clubs:
                history = state[game.league][club].games
                if history:
                    self.assertLess(history[-1]["date"], game.date)

    def test_every_fixture(self):
        checked = 0
        for code, teams in self.engine.tables.items():
            for a, b in itertools.permutations(teams, 2):
                for neutral in (False, True):
                    f = self.engine.predict(code, a["id"], b["id"], neutral)
                    probs = f["probabilities"]
                    self.assertAlmostEqual(sum(probs), 1)
                    self.assertAlmostEqual(
                        sum(f["drivers"].values()), probs[0] - probs[2]
                    )
                    self.assertGreaterEqual(min(probs), 0)
                    self.assertGreater(f["over"][0], f["over"][1])
                    self.assertGreater(f["over"][1], f["over"][2])
                    buckets = [0.0, 0.0, 0.0]
                    for i, row in enumerate(f["scores"]):
                        for j, p in enumerate(row):
                            self.assertTrue(math.isfinite(p) and p >= 0)
                            buckets[0 if i > j else 1 if i == j else 2] += p
                    for v, w in zip(buckets, probs):
                        self.assertAlmostEqual(v, w)
                    if neutral:
                        self.assertEqual(f["drivers"]["Home advantage"], 0)
                    checked += 1
        self.assertEqual(checked, 3504)

    def test_neutral_symmetry_and_home_effect(self):
        a = self.engine.predict("E0", "Man City", "Liverpool", True)
        b = self.engine.predict("E0", "Liverpool", "Man City", True)
        c = self.engine.predict("E0", "Man City", "Liverpool", False)
        for p, q in zip(a["probabilities"], reversed(b["probabilities"])):
            self.assertAlmostEqual(p, q)
        self.assertGreater(c["probabilities"][0], a["probabilities"][0])
        self.assertEqual(len(a["meetings"]), 20)

    def test_input_validation(self):
        for pair in [
            ("Liverpool", "Liverpool"),
            ("Liverpool", "Barcelona"),
            ("", "Man City"),
        ]:
            with self.assertRaises(ValueError):
                self.engine.predict("E0", *pair, False)

    def test_saved(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "saved.db"
            db = Saved(path)
            for _ in range(2):
                db.change(True, "SP1", "Barcelona", "Real Madrid", True)
            self.assertEqual(len(Saved(path).list()), 1)
            db.change(False, "SP1", "Barcelona", "Real Madrid", True)
            self.assertFalse(db.list())

    def test_http_api(self):
        with (
            tempfile.TemporaryDirectory() as tmp,
            AppServer(0, Path(tmp) / "db", self.engine) as app,
        ):
            thread = threading.Thread(target=app.serve_forever, daemon=True)
            thread.start()
            try:
                conn = HTTPConnection(*app.server_address, timeout=5)
                for path, status in [
                    ("/", 200),
                    ("/api/info", 200),
                    ("/api/league?code=E0", 200),
                    ("/api/league?code=bad", 400),
                    ("/../data/model.json", 404),
                    ("/%2e%2e/%2e%2e/run.py", 404),
                    ("/api/no-such-route", 404),
                ]:
                    conn.request("GET", path)
                    response = conn.getresponse()
                    self.assertEqual(response.status, status, path)
                    response.read()
                for home, status in [
                    ("Man City", 200),
                    ("Liverpool", 400),
                    (None, 400),
                ]:
                    body = {
                        "code": "E0",
                        "home": home,
                        "away": "Liverpool",
                        "neutral": False,
                    }
                    conn.request(
                        "POST",
                        "/api/predict",
                        json.dumps(body),
                        {"Content-Type": "application/json"},
                    )
                    response = conn.getresponse()
                    self.assertEqual(response.status, status)
                    parsed = json.loads(response.read())
                    self.assertIn("drivers" if status == 200 else "error", parsed)
                conn.request(
                    "POST", "/api/saved", "{}", {"Origin": "https://example.org"}
                )
                response = conn.getresponse()
                self.assertEqual(response.status, 403)
                response.read()
                conn.close()
            finally:
                app.shutdown()
                thread.join()
