"""Fetch the historical league files and retain just the pre-match pipeline inputs."""

import argparse
import csv
import datetime as dt
import io
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
LEAGUES = ["E0", "SP1", "D1", "I1", "F1"]
FIELDS = ["HomeTeam", "AwayTeam", "FTHG", "FTAG", "HS", "AS", "HST", "AST"]


def prepare(cache):
    rows = []
    for league in LEAGUES:
        for year in range(16, 26):
            path = cache / f"{league}{year}.csv"
            if not path.exists():
                source = (
                    f"https://football-data.co.uk/mmz4281/{year}{year + 1}/{league}.csv"
                )
                print("Fetching", source)
                with urlopen(source, timeout=45) as response:
                    path.write_bytes(response.read())
            raw = path.read_text(encoding="latin-1")
            matches = set()
            for row in csv.DictReader(io.StringIO(raw)):
                if not row.get("HomeTeam"):
                    continue
                day = row["Date"].strip()
                date = dt.datetime.strptime(
                    day, "%d/%m/%y" if len(day) == 8 else "%d/%m/%Y"
                )
                values = [row[key].strip() for key in FIELDS]
                pair = tuple(values[:2])
                if pair in matches or not all(v.isdigit() for v in values[2:4]):
                    raise ValueError(f"Duplicate or incomplete match in {path}: {pair}")
                matches.add(pair)
                rows.append([date.date().isoformat(), league, 2000 + year, *values])
            expected = (
                279
                if (league, year) == ("F1", 19)
                else (306 if league == "D1" or (league == "F1" and year >= 23) else 380)
            )
            if len(matches) != expected:
                raise ValueError(f"Unexpected match count for {path}: {len(matches)}")
    with (ROOT / "data/matches.csv").open("w", newline="", encoding="utf8") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["date", "league", "season", *FIELDS])
        writer.writerows(sorted(rows))
    print(f"Prepared {len(rows):,} matches")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache", type=Path, default=ROOT / ".cache")
    cache = parser.parse_args().cache
    cache.mkdir(parents=True, exist_ok=True)
    prepare(cache)
