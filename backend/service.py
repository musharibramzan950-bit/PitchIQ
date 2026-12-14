"""Application services. No network access or third-party packages at runtime."""

import hashlib
import json
import sqlite3
from collections import defaultdict
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

from .model import FEATURES, LEAGUES, ROOT, features, forecast, replay

NAMES = {
    "Man City": "Manchester City",
    "Man United": "Manchester United",
    "Leeds": "Leeds United",
    "Newcastle": "Newcastle United",
    "Nott'm Forest": "Nottingham Forest",
    "West Ham": "West Ham United",
    "Paris SG": "Paris Saint-Germain",
    "Milan": "AC Milan",
    "Roma": "AS Roma",
    "Verona": "Hellas Verona",
    "Inter": "Inter Milan",
    "Alaves": "Alavés",
    "Ath Bilbao": "Athletic Club",
    "Ath Madrid": "Atlético Madrid",
    "Betis": "Real Betis",
    "Celta": "Celta Vigo",
    "Espanol": "Espanyol",
    "Oviedo": "Real Oviedo",
    "Sociedad": "Real Sociedad",
    "Vallecano": "Rayo Vallecano",
    "Dortmund": "Borussia Dortmund",
    "Ein Frankfurt": "Eintracht Frankfurt",
    "FC Koln": "1. FC Köln",
    "Leverkusen": "Bayer Leverkusen",
    "St Pauli": "FC St. Pauli",
    "M'gladbach": "Mönchengladbach",
    "Stuttgart": "VfB Stuttgart",
}
DEFAULTS = {
    "E0": ("Man City", "Liverpool"),
    "SP1": ("Real Madrid", "Barcelona"),
    "D1": ("Bayern Munich", "Dortmund"),
    "I1": ("Inter", "Milan"),
    "F1": ("Paris SG", "Marseille"),
}


def table_row(name, club, crest):
    games = [g for g in club.games if g["date"] >= "2025-07-01"]
    return {
        "id": name,
        "name": NAMES.get(name, name),
        "crest": crest,
        "elo": round(club.elo),
        "games": games,
        "points": sum(g["points"] for g in games),
        "gf": sum(g["gf"] for g in games),
        "ga": sum(g["ga"] for g in games),
        "wins": sum(g["points"] == 3 for g in games),
        "draws": sum(g["points"] == 1 for g in games),
    }


class Analytics:
    def __init__(self):
        self.model = json.loads((ROOT / "data/model.json").read_text(encoding="utf8"))
        if (
            self.model["features"] != FEATURES
            or self.model["sha256"]
            != hashlib.sha256((ROOT / "data/matches.csv").read_bytes()).hexdigest()
        ):
            raise ValueError(
                "Data and model differ. Rebuild with python -m training.train"
            )
        crests = json.loads((ROOT / "data/crests.json").read_text())
        self.teams = {}
        self.history = defaultdict(list)
        for game, _, _ in replay(self.teams):
            key = (game.league, *sorted(game.clubs))
            self.history[key].append(
                {
                    "day": game.date,
                    "home": game.clubs[0],
                    "away": game.clubs[1],
                    "hg": game.goals[0],
                    "ag": game.goals[1],
                }
            )
        self.tables = {}
        for code in LEAGUES:
            rows = [
                table_row(name, t, crests[name])
                for name, t in self.teams[code].items()
                if t.season == 2025
            ]
            self.tables[code] = sorted(
                rows,
                key=lambda t: (-t["points"], t["ga"] - t["gf"], -t["gf"], t["name"]),
            )
        self.info = dict(
            leagues=LEAGUES,
            defaults=DEFAULTS,
            **{k: self.model[k] for k in ("through", "total", "weight", "evaluation")},
        )

    def predict(self, code, home, away, neutral):
        if (
            code not in LEAGUES
            or home == away
            or type(neutral) is not bool
            or not all(
                any(t["id"] == c for t in self.tables[code]) for c in (home, away)
            )
        ):
            raise ValueError("Select two different clubs from the same league.")
        a, b = (self.teams[code][k] for k in (home, away))
        venue = 0 if neutral else 1
        pred = forecast(
            self.model, features(a, b, code, venue), features(b, a, code, -venue)
        )
        pred["meetings"] = self.history.get((code, *sorted([home, away])), [])[::-1]
        return pred


class Saved:
    """Small on-device bookmark store shared by all local browser sessions."""

    def __init__(self, path: Path):
        self.path = path
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(self.path)) as db:
            db.execute("""CREATE TABLE IF NOT EXISTS saved (
                id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT, home TEXT, away TEXT,
                neutral INTEGER, created TEXT, unique(code, home, away, neutral))""")
            db.commit()

    def change(self, add, code, home, away, neutral):
        with closing(sqlite3.connect(self.path)) as db:
            fields = (code, home, away, neutral)
            if add:
                db.execute(
                    "INSERT OR IGNORE INTO saved VALUES(NULL,?,?,?,?,?)",
                    (*fields, datetime.now(timezone.utc).isoformat()),
                )
            else:
                db.execute(
                    "DELETE FROM saved WHERE code=? AND home=? AND away=? AND neutral=?",
                    fields,
                )
            db.commit()

    def list(self):
        with closing(sqlite3.connect(self.path)) as db:
            return [
                {"code": c, "home": h, "away": a, "neutral": bool(n), "created": d}
                for c, h, a, n, d in db.execute(
                    "SELECT code,home,away,neutral,created FROM saved ORDER BY id DESC"
                )
            ]
