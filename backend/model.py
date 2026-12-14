"""The same feature and score functions are used for backtesting and serving."""

from __future__ import annotations

import csv
import math
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LEAGUES = {
    "E0": "Premier League",
    "SP1": "La Liga",
    "D1": "Bundesliga",
    "I1": "Serie A",
    "F1": "Ligue 1",
}
STATS = (
    "scored",
    "conceded",
    "shots",
    "shotsAgainst",
    "target",
    "targetAgainst",
    "points",
)
INITIAL = (1.35, 1.35, 12.5, 12.5, 4.3, 4.3, 1.36)
FEATURES = (
    ["venue", "eloGap", "eloSum", "last5Gap", "last5Sum"]
    + [f"{side}_{stat}" for side in ("team", "opponent") for stat in STATS]
    + list(LEAGUES)
)


@dataclass
class Team:
    elo: float = 1500.0
    rates: list[float] = field(default_factory=lambda: list(INITIAL))
    games: list[dict] = field(default_factory=list)
    season: int = 0

    def start(self, year):
        if year == self.season:
            return
        if self.season != year - 1:
            # A new or returning club has no recent top-division history.
            self.elo = 1500 if year == 2016 else 1400
            self.rates = list(INITIAL)
            self.games.clear()
        else:
            self.elo = 1500 + (self.elo - 1500) * 0.82
            self.rates = [0.8 * x + 0.2 * y for x, y in zip(self.rates, INITIAL)]
        self.season = year

    @property
    def form(self):
        recent = self.games[-5:]
        return (sum(g["points"] for g in recent) + (5 - len(recent)) * 1.36) / 5

    def update(self, match, side, change):
        opponent = 1 - side
        scored, allowed = match.goals[side], match.goals[opponent]
        points = 3 if scored > allowed else int(scored == allowed)
        values = [
            scored,
            allowed,
            match.shots[side],
            match.shots[opponent],
            match.target[side],
            match.target[opponent],
            points,
        ]
        for i, value in enumerate(values):
            if value is not None:
                self.rates[i] += 0.085 * (value - self.rates[i])
        self.elo += change
        self.games.append(
            {
                "date": match.date,
                "opponent": match.clubs[opponent],
                "home": side == 0,
                "gf": scored,
                "ga": allowed,
                "points": points,
                "elo": round(self.elo, 1),
                "shots": values[2],
                "target": values[4],
                "result": {0: "L", 1: "D", 3: "W"}[points],
            }
        )


@dataclass(frozen=True)
class Match:
    date: str
    league: str
    year: int
    clubs: tuple
    goals: tuple
    shots: tuple
    target: tuple

    @property
    def outcome(self):
        a, b = self.goals
        return 0 if a > b else 1 if a == b else 2


def matches():
    with (ROOT / "data/matches.csv").open(encoding="utf8") as f:
        rows = csv.reader(f)
        next(rows)
        for day, code, year, home, away, hg, ag, *shots in rows:
            stats = tuple(int(s) if s else None for s in shots)
            yield Match(
                day,
                code,
                int(year),
                (home, away),
                (int(hg), int(ag)),
                stats[:2],
                stats[2:],
            )


def update(a, b, match):
    expected = 1 / (1 + 10 ** ((b.elo - a.elo - 60) / 400))
    margin = abs(match.goals[0] - match.goals[1])
    change = (
        (1 - match.outcome / 2 - expected) * 21 * (1 + 0.35 * math.log(max(1, margin)))
    )
    a.update(match, 0, change)
    b.update(match, 1, -change)


def features(a, b, league, venue=1):
    x = [
        venue,
        (a.elo - b.elo) / 100,
        (a.elo + b.elo - 3000) / 100,
        a.form - b.form,
        a.form + b.form,
        *a.rates,
        *b.rates,
        *(float(league == c) for c in LEAGUES),
    ]
    return x


def replay(teams):
    """Yield inputs BEFORE the fixture advances either club's state."""
    for game in matches():
        clubs = teams.setdefault(game.league, {})
        a, b = [clubs.setdefault(name, Team()) for name in game.clubs]
        a.start(game.year)
        b.start(game.year)
        yield game, features(a, b, game.league), features(b, a, game.league, -1)
        update(a, b, game)


def linear(coefficients, x):
    return coefficients[-1] + sum(v * w for v, w in zip(x, coefficients))


def poisson(rate):
    values = [math.exp(-rate)]
    for goals in range(1, 21):
        values.append(values[-1] * rate / goals)
    total = sum(values)
    return [v / total for v in values]


def components(model, x, y):
    home, away = [poisson(math.exp(linear(model["goals"], v))) for v in (x, y)]
    # Average both perspectives for exact symmetry at neutral venues.
    logits = [
        math.exp((linear(w, x) + linear(z, y)) / 2)
        for w, z in zip(model["result"], reversed(model["result"]))
    ]
    total = sum(logits)
    result = [v / total for v in logits]
    draw = sum(h * a for h, a in zip(home, away))
    win = sum(h * sum(away[:i]) for i, h in enumerate(home))
    return home, away, [win, draw, 1 - win - draw], result


def decompose(model, x, y):
    """Exact group Shapley values for the home minus away win probability gap.

    The reference point gives both clubs the pair's mean features at a neutral
    venue. A coalition restores only the differences in its feature groups.
    """
    groups = {
        "Home advantage": {"venue"},
        "Elo strength": {"eloGap"},
        "Scoring & defense": {"scored", "conceded"},
        "Shot creation & prevention": {
            "shots",
            "shotsAgainst",
            "target",
            "targetAgainst",
        },
        "Recent results": {"points", "last5Gap"},
    }
    bits = [
        next(
            (
                1 << k
                for k, keys in enumerate(groups.values())
                if name.split("_")[-1] in keys
            ),
            0,
        )
        for name in FEATURES
    ]
    means = [(p + q) / 2 for p, q in zip(x, y)]
    n = len(groups)
    values = []
    weight = model["weight"]
    for mask in range(1 << n):
        u, v = [
            [
                value if bit & mask else mean
                for value, mean, bit in zip(vector, means, bits)
            ]
            for vector in (x, y)
        ]
        _, _, a, b = components(model, u, v)
        values.append((1 - weight) * (a[0] - a[2]) + weight * (b[0] - b[2]))
    effects = {}
    for k, label in enumerate(groups):
        bit = 1 << k
        effects[label] = sum(
            (values[mask | bit] - value) / (n * math.comb(n - 1, mask.bit_count()))
            for mask, value in enumerate(values)
            if not mask & bit
        )
    return effects


def forecast(model, x, y):
    home, away, base, direct = components(model, x, y)
    weight = model["weight"]
    probs = [(1 - weight) * p + weight * q for p, q in zip(base, direct)]
    # Rescale each outcome region so the score, totals and 1X2 markets agree.
    ratios = [p / b for p, b in zip(probs, base)]
    grid = [
        [h * a * ratios[0 if i > j else 1 if i == j else 2] for j, a in enumerate(away)]
        for i, h in enumerate(home)
    ]
    cells = [(p, i, j) for i, row in enumerate(grid) for j, p in enumerate(row)]
    return {
        "probabilities": probs,
        "drivers": decompose(model, x, y),
        "scores": grid,
        "top": sorted(cells, reverse=True)[:5],
        "goals": [sum(p * i for p, i, j in cells), sum(p * j for p, i, j in cells)],
        "both": sum(p for p, i, j in cells if i and j),
        "over": [sum(p for p, i, j in cells if i + j > n) for n in (1, 2, 3)],
        "shutout": [sum(grid[i][0] for i in range(len(grid))), sum(grid[0])],
    }
