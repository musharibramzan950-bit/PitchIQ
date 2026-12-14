import { useState } from 'react'
import {
  ArrowRight,
  Bookmark,
  ChartNoAxesCombined,
  Check,
  Cpu,
  Database,
  Info as InfoIcon,
  Trash2,
} from 'lucide-react'
import {
  Crest,
  Form,
  dateText,
  number,
  pct,
  Flag,
  type Club,
  type Info,
  type Fixture,
  type Saved,
} from './shared'

export function LeagueTable({ teams, onClub }: { teams: Club[]; onClub: (team: Club) => void }) {
  const [sort, setSort] = useState<'points' | 'elo' | 'gf' | 'ga' | 'wins'>('points')
  const order = [...teams].sort((a, b) => (sort === 'ga' ? a.ga - b.ga : b[sort] - a[sort]))
  return (
    <section className="card table">
      <div className="row">
        <h2>2025/26 season</h2>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
          aria-label="Sort teams"
        >
          <option value="points">By points</option>
          <option value="elo">By Elo rating</option>
          <option value="wins">By wins</option>
          <option value="gf">By goals scored</option>
          <option value="ga">Fewest conceded</option>
        </select>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {['#', 'Club', 'P', 'W', 'D', 'L', 'GF', 'GA', 'GD', 'Pts', 'Elo', 'Form', ''].map(
                (s) => (
                  <th key={s}>{s}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {order.map((t, i) => {
              const gd = t.gf - t.ga
              return (
                <tr key={t.id} onClick={() => onClub(t)}>
                  <td>{i + 1}</td>
                  <td>
                    <button title={'Predict with ' + t.name}>
                      <Crest team={t} size={30} />
                      {t.name}
                    </button>
                  </td>
                  <td>{t.games.length}</td>
                  <td>{t.wins}</td>
                  <td>{t.draws}</td>
                  <td>{t.games.length - t.draws - t.wins}</td>
                  <td>{t.gf}</td>
                  <td>{t.ga}</td>
                  <td>{gd > 0 ? '+' + gd : gd}</td>
                  <td>
                    <strong>{t.points}</strong>
                  </td>
                  <td>{t.elo}</td>
                  <td>
                    <Form team={t} />
                  </td>
                  <td>
                    <ArrowRight size={16} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="footnote">
        Select a club to use it as the home team. Points are calculated from league results, with
        ties ordered by goal difference and goals scored. Official adjustments and league-specific
        tie breaks can change the final order.
      </p>
    </section>
  )
}

export function Lab({ info }: { info: Info }) {
  const e = info.evaluation
  return (
    <div className="lab">
      <div className="metrics">
        {[
          [<Database />, number(info.total), 'Matches in final fit', '2016/17 – 2025/26'],
          [
            <Check />,
            pct(e.accuracy),
            'Outcome accuracy',
            number(e.correct) + ' of ' + number(e.matches) + ' correct',
          ],
          [
            <ChartNoAxesCombined />,
            pct(e.baselineAccuracy),
            'Baseline accuracy',
            'Always picking home',
          ],
          [<Cpu />, e.logLoss.toFixed(3), 'Log loss', 'Baseline ' + e.baselineLoss.toFixed(3)],
        ].map(([icon, value, title, detail]) => (
          <section className="card" key={String(title)}>
            <h3>
              {icon}
              {title}
            </h3>
            <strong>{value}</strong>
            <p>{detail}</p>
          </section>
        ))}
      </div>
      <div className="overview">
        <section className="card">
          <h2>
            <ChartNoAxesCombined />
            2025/26 backtest
          </h2>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>League</th>
                  <th>Matches</th>
                  <th>Accuracy</th>
                  <th>Baseline</th>
                  <th>Log loss</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(e.byLeague).map(([code, m]) => (
                  <tr key={code}>
                    <td>
                      <span>
                        <Flag code={code} />
                        {info.leagues[code]}
                      </span>
                    </td>
                    <td>{m.matches}</td>
                    <td>
                      <strong>{pct(m.accuracy)}</strong>
                    </td>
                    <td>{pct(m.baselineAccuracy)}</td>
                    <td>{m.logLoss.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Accuracy counts the most probable outcome as the pick. Log loss measures how well the
            model estimates probabilities. Lower is better.
          </p>
        </section>
        <section className="card">
          <h2>
            <Cpu />
            Model pipeline
          </h2>
          <ol>
            <li>
              <strong>Pre-match features</strong>
              <p>
                Venue, league, Elo, form, goals, shots and shots on target, updated after every
                game.
              </p>
            </li>
            <li>
              <strong>Two trained models</strong>
              <p>
                Poisson regression ({pct(1 - info.weight, 0)}) and multinomial logistic regression (
                {pct(info.weight, 0)}). The 2024/25 validation season determined the weights.
              </p>
            </li>
            <li>
              <strong>Chronological testing</strong>
              <p>
                Weights and coefficients were fixed before the 2025/26 test season. Club statistics
                updated as results arrived. The final model then refit on all ten seasons.
              </p>
            </li>
          </ol>
        </section>
      </div>
      <section className="card calibration">
        <h2>
          <InfoIcon />
          How well do probabilities match results?
        </h2>
        <p>
          Matches are grouped by the probability of the top pick. Compare its average forecast with
          how often it actually happened.
        </p>
        <div className="legend">
          <span className="c0">
            <i />
            Predicted
          </span>
          <span className="green">
            <i />
            Observed
          </span>
        </div>
        {e.calibration.map((g) => (
          <div className="calibration-row" key={g.predicted}>
            <span>{g.count} games</span>
            <div>
              {[g.predicted, g.actual].map((v, i) => (
                <div key={i} style={{ width: pct(v) }}>
                  <small>{pct(v)}</small>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>
      <p>
        Results and match statistics from{' '}
        <a href="https://football-data.co.uk/data.php" target="_blank" rel="noreferrer">
          Football-Data.co.uk
        </a>{' '}
        through {dateText(info.through)}. Forecasts use end-of-season club statistics and exclude
        injuries, lineups and live events.
      </p>
    </div>
  )
}

export function SavedPage({
  saved,
  info,
  tables,
  open,
  remove,
}: {
  saved: Saved[]
  info: Info
  tables: Record<string, Club[]>
  open: (f?: Fixture) => void
  remove: (f: Fixture) => void
}) {
  if (!saved.length)
    return (
      <section className="card empty">
        <Bookmark size={34} />
        <h2>No saved matchups yet</h2>
        <p>Use Save in the predictor to keep a matchup on this computer.</p>
        <button className="primary" onClick={() => open()}>
          Open predictor <ArrowRight size={16} />
        </button>
      </section>
    )
  return (
    <div className="saved-page">
      {saved.map((f) => {
        const [home, away] = [f.home, f.away].map((id) => tables[f.code].find((t) => t.id === id)!)
        return (
          <section key={f.created} className="card">
            <div className="row">
              <small>
                <Flag code={f.code} />
                {info.leagues[f.code]} {f.neutral ? ' · Neutral' : ''}
              </small>
              <button
                className="bare"
                aria-label={'Remove ' + f.home + ' vs ' + f.away}
                title="Remove bookmark"
                onClick={() => remove(f)}
              >
                <Trash2 size={17} />
              </button>
            </div>
            <button className="saved-link" onClick={() => open(f)}>
              <div className="pair">
                <span>
                  {home.name}
                  <Crest size={43} team={home} />
                </span>
                <b>vs</b>
                <span>
                  <Crest size={43} team={away} />
                  {away.name}
                </span>
              </div>
              <small>
                Open prediction <ArrowRight size={15} />
              </small>
            </button>
          </section>
        )
      })}
    </div>
  )
}
