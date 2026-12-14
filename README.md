# PitchIQ · Football match predictor

PitchIQ estimates the chances of a home win, a draw and an away win for **96 clubs across five European leagues**. Pick two clubs, change the venue and explore the scorelines behind the forecast. The React dashboard and Python API run offline with no API keys.

![PitchIQ predicts a 47.9% Manchester City win probability, a 23.8% draw probability and a 28.3% Arsenal win probability. The most likely exact score is 1–1.](docs/screenshots/match-predictor.png)

**Why does the model favour City if it predicts 1–1?** In this hypothetical match, 1–1 has an 11.3% chance, higher than any other single score. A City win can happen many ways. Add up 1–0, 2–1, 2–0 and all the other City wins and the probability reaches 47.9%.

[Quick start](#quick-start) · [Screenshots](#screenshots) · [Test results](#held-out-results) · [Development](#development) · [API](#api)

## Quick start

**From GitHub** · Clone or extract the repository. Use Python 3.10 or later with SQLite support. The trained models and compiled frontend are included.

```sh
python run.py
```

Use `python3 run.py` on macOS or Linux if needed. On Windows you can also double-click **Start PitchIQ.cmd**.

**From the portable Windows x64 package** · Extract **PitchIQ-Windows.zip** and double-click **Start PitchIQ.cmd**. This separate package includes its own Python runtime.

The app opens in your browser. Keep the terminal open and press **Ctrl+C** there to stop the server. If the browser stays closed, open the address printed in the terminal. The default is [127.0.0.1 on port 8765](http://127.0.0.1:8765). If that port is busy, the launcher selects another free port.

## Screenshots

The screenshots use end-of-season 2025/26 ratings. To reproduce the example, open the Premier League, set Manchester City as the home team and select Arsenal as the away team.

| Score matrix | Form and prediction drivers |
|---|---|
| [![Score matrix highlighting 1–1 as the most likely score at 11.3%](docs/screenshots/score-matrix.png)](docs/screenshots/score-matrix.png) | [![Elo trend, goal probabilities and five factors explaining the gap between the two teams](docs/screenshots/form-and-drivers.png)](docs/screenshots/form-and-drivers.png) |
| Select a cell to inspect an exact score. The last row and column group six or more goals. | Home advantage contributes the most to City's lead. Switch to a neutral venue and City's win probability falls to 40.2%. |

<details>
<summary>View the mobile predictor</summary>

<p align="center">
  <img src="docs/screenshots/mobile.png" width="320" alt="PitchIQ on a phone with both club selectors, a simulation button and match probabilities">
</p>

</details>

## A first prediction

Select a league and click a crest to change clubs. The forecast refreshes automatically. The arrows swap home and away. The slider button enables a neutral ground. Try the same pairing at both venues and compare **Prediction drivers**.

- **Overview** gives win, draw and loss probabilities, the most likely score, goal totals, recent Elo ratings and a breakdown of the prediction.
- **Team comparison** compares the last five, last ten or all league games from 2025/26.
- **Head-to-head** lists past league meetings in the dataset.
- **Score matrix** shows each final score's probability. Select a cell for more precision. The final row and column combine six or more goals.
- **Simulate match** samples one final score. Goal minutes are randomly assigned for playback. Simulations do not retrain the model or change results.
- **League Table** lets you sort 2025/26 results and open a club in the predictor. Points, goal difference and goals scored determine the default order. Official deductions and competition-specific tie rules are excluded.
- **Model Lab** shows the holdout results by league and calibration of the most likely outcome.
- **Save** stores the matchup and venue locally in `%USERPROFILE%\.pitchiq\saved.sqlite3`. Reopening a matchup applies the installed model. **Export** downloads a CSV with probabilities and the full 21 by 21 matrix.

## Dataset and scope

The bundled snapshot covers **17,937** completed matches across 2016/17–2025/26, through **24 May 2026**. You can compare any two of the 96 clubs in the same league from the final season. These are hypothetical games with end-of-season team strengths. There is no live feed, fixture calendar, lineup or injury input. Early-season promotion estimates, limited results and changes of personnel add uncertainty.

| Code | Competition | Clubs in 2025/26 | Test matches |
|---|---|---:|---:|
| E0 | Premier League | 20 | 380 |
| SP1 | La Liga | 20 | 380 |
| D1 | Bundesliga | 18 | 306 |
| I1 | Serie A | 20 | 380 |
| F1 | Ligue 1 | 18 | 306 |

The 2019/20 Ligue 1 file ends after 279 games. Two historical games have no shot counts. Their goals, match outcomes and Elo updates are retained while the missing shot values are skipped. The cleaned CSV includes dates, league, season, names, goals, shots and shots on target. Betting odds are excluded.

## How the model works

1. Replay matches in chronological order. Before a match, build each team's features from prior fixtures only. Use venue, league indicators, Elo ratings, last-five points and exponentially weighted averages of goals, shots, shots on target, their defensive equivalents and points. Update team state only after recording the inputs. New arrivals after the first season start at 1400 Elo. Returning clubs retain 82% of the previous rating gap from 1500.
2. Fit a regularized Poisson regression for goals from each side's perspective and a multinomial logistic regression for win, draw and loss. Both see home and away perspectives. Fold fitted standardization into the exported coefficients. The server runs the resulting JSON model with the Python standard library.
3. Choose the blend on 2024/25 by minimum log loss. The selected mix is **55% Poisson and 45% classifier**. Evaluate on 2025/26 with fixed coefficients and team statistics updated after each result. Refit the serving model on all ten seasons.
4. Generate the normalized score distribution for 0 to 20 goals per team. Rescale the home-win, draw and away-win regions to match the blended probabilities. Derive totals, both teams scoring and expected goals from that same matrix. Here xG means forecast average goals per match. No shot-location data is available.
5. Explain the win-probability gap with exact grouped Shapley values. The reference has the clubs' mean features and a neutral venue. All 32 combinations of venue, Elo, scoring, shots and results are evaluated. Contributions add to the difference between the two win probabilities, subject to display rounding. This describes the model's behavior and makes no causal claim.

### Held-out results

The model correctly picked the winner or draw in **915 of 1,752 matches** during the held-out 2025/26 season. That was **8.2 percentage points** higher than predicting a home win every time. These figures measure three-way outcomes. Exact scores are a separate prediction task.

| Metric | PitchIQ | Baseline |
|---|---:|---:|
| Outcome accuracy, higher is better | 52.2% | 44.0% for the home team every time |
| Multiclass log loss, lower is better | 0.989 | 1.072 using historical outcome frequencies |
| Multiclass Brier score, lower is better | 0.589 | — |

![Model Lab showing the held-out results for all five leagues and the training and evaluation procedure](docs/screenshots/model-lab.png)

## Development

The runtime needs only Python's standard library. The frontend source, compiled app and model fitting code are all included.

| Path | Purpose |
|---|---|
| `run.py`, `backend/server.py` | Launcher, static files and HTTP routes |
| `backend/model.py` | Features, Elo, scoring, probabilities and explanations |
| `backend/service.py` | Tables, team profiles, meetings and bookmarks |
| `data/` | Cleaned match CSV, crest lookup, weights, checksum and evaluation |
| `frontend/src/` | React components and responsive styles |
| `frontend/dist/`, `frontend/public/` | Compiled browser files, fonts, stadium and club badges |
| `training/` | Source preparation and reproducible fitting |
| `tests/`, `frontend/tests/` | Backend and browser tests |
| `docs/screenshots/` | Screenshots captured from the running app |

### Refit the model

Use a full Python installation for development. Training was tested with Python 3.14. The optional fetch step downloads the same fixed ten seasons and uses a local cache. Skip the fetch to fit the included dataset.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r training/requirements.txt
# Optional refresh of the original seasons
.\.venv\Scripts\python.exe training/prepare.py
.\.venv\Scripts\python.exe -m training.train
```

Restart the app after training. If you change the CSV, refit before launching because the server checks its SHA-256 hash against the model.

### Rebuild or test the interface

Use Node.js 24 and npm. Run `python run.py --no-browser --port 8765` in another terminal when using the Vite development server.

```powershell
cd frontend
npm.cmd ci
npm.cmd run build
npm.cmd test
npm.cmd run dev
```

The browser suite starts its own temporary API and bookmark database. It uses installed Chrome by default. For Edge set `$env:CHANNEL="msedge"`. Run `python -m unittest discover -s tests -v` from the project root for the backend tests. They cover all 3,504 ordered matchup and venue combinations, input chronology, HTTP validation, symmetry, bookmarks and probability consistency.

To refresh the five README images, run `node tests/gallery.mjs` from `frontend/` after the build. The script uses a temporary database, so it leaves personal bookmarks untouched.

### API

| Request | Result |
|---|---|
| GET /api/info | Leagues, default matchups, data cutoff and backtest |
| GET /api/league?code=E0 | Standings, team IDs and all 2025/26 league records |
| POST /api/predict | Probabilities, drivers, score matrix, totals and meetings |
| GET /api/saved | Local bookmarks |
| POST /api/saved | Add or remove a matchup with a boolean `add` field |

Send prediction requests as JSON using team IDs from the league endpoint.

```json
{"code":"E0","home":"Man City","away":"Liverpool","neutral":false}
```

## Sources and acknowledgments

- [Football-Data.co.uk historical results and statistics](https://football-data.co.uk/data.php) supplied the league CSVs. Source paths are constructed in `training/prepare.py`.
- Club identifiers use [frertommy/team-logos](https://github.com/frertommy/team-logos) and the [Liverpool crest archive](https://github.com/leoratzlaff/football-badges). Club marks belong to their owners. This independent project has no club or league affiliation. Review provider terms before public redistribution or commercial use.
- Frontend libraries include React, Lucide, Inter and Barlow Condensed. See `notices/` for license texts.
- The portable build uses the [official Windows embeddable Python distribution](https://docs.python.org/3/using/windows.html#the-embeddable-package), with the application directory added to its module path. See `runtime/LICENSE.txt`.
- The stadium was generated with the built-in image generator. Its prompt is in `artwork/prompt.md`. The optimized web copy is in `frontend/public/stadium.jpg`.
