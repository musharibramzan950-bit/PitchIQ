import { useState, useId } from 'react'
import {
  Activity,
  ChartNoAxesColumn,
  Goal,
  ChartSpline,
  Grid3X3,
  History,
  Shield,
  BrainCircuit,
} from 'lucide-react'
import {
  Crest,
  dateText,
  Explanation,
  pct,
  type Club,
  type Pair,
  type Report,
  type Forecast,
} from './shared'

function WinProb({ home, away, pred }: Report) {
  return (
    <section className="card probability">
      <h2>
        <ChartNoAxesColumn />
        Win probability
        <Explanation title="Win probability">
          <p>
            Probabilities cover the three possible results after 90 minutes plus stoppage time. The
            model combines a classifier with a goal distribution. Percentages are rounded
            independently.
          </p>
        </Explanation>
      </h2>
      <div className="outcomes">
        {[home.name, 'Draw', away.name].map((name, i) => (
          <div key={name} className={'outcome c' + i}>
            <span>
              <i />
              {name}
            </span>
            <strong>{pct(pred.probabilities[i])}</strong>
          </div>
        ))}
      </div>
      <div className="segments">
        {pred.probabilities.map((p, i) => (
          <div key={i} style={{ flex: p }} className={'c' + i} />
        ))}
      </div>
    </section>
  )
}

function Predicted({ home, away, pred }: Report) {
  const [chance, a, b] = pred.top[0]
  return (
    <section className="card score">
      <h2>
        <Goal />
        Predicted score
        <Explanation title="Predicted score">
          <p>
            The most likely exact score has a {pct(chance)} chance. Win probabilities add together
            many possible scorelines, so their favorite can differ from this score.
          </p>
          <p>
            Expected goals (xG) here are the average goals per side across the forecast
            distribution. They are pre-match estimates, separate from shot-level xG.
          </p>
        </Explanation>
      </h2>
      <div className="scoreline">
        <div>
          <Crest size={62} team={home} />
          <span>
            {pred.goals[0].toFixed(2)} <em>xG</em>
          </span>
        </div>
        <div>
          <strong>
            {a}
            <b>–</b>
            {b}
          </strong>
          <span className="chance">{pct(chance)} chance</span>
        </div>
        <div>
          <Crest size={62} team={away} />
          <span>
            {pred.goals[1].toFixed(2)} <em>xG</em>
          </span>
        </div>
      </div>
    </section>
  )
}

function Trend({ home, away }: Pair) {
  const [n, setN] = useState(10)
  const [hover, setHover] = useState<number>()
  const uid = useId().replace(/:/g, '')
  const series = [home, away].map((t) => t.games.slice(-n))
  const vals = series.flat().map((g) => g.elo)
  const step = Math.max(10, Math.ceil((Math.max(...vals) - Math.min(...vals) + 10) / 40) * 10)
  const min = Math.floor((Math.min(...vals) - 3) / 10) * 10
  const x = (i: number) => 12 + (i * 564) / (n - 1)
  const y = (v: number) => 155 - ((v - min) / (step * 4)) * 145
  return (
    <section className="card trend">
      <div className="row">
        <h2>
          <ChartSpline />
          Form trend
        </h2>
        <select
          aria-label="Trend period"
          value={n}
          onChange={(e) => {
            setHover(undefined)
            setN(+e.target.value)
          }}
        >
          {[5, 10, 20].map((k) => (
            <option key={k} value={k}>
              Last {k} matches
            </option>
          ))}
        </select>
      </div>
      <div className="legend">
        <span className="c0">
          <i />
          {home.id}
        </span>
        <span className="c2">
          <i />
          {away.id}
        </span>
        <em>Elo rating</em>
      </div>
      <div className="plot">
        <div className="ticks">
          {[4, 3, 2, 1, 0].map((v) => (
            <span key={v}>{min + step * v}</span>
          ))}
        </div>
        <div className="plot-body">
          <svg
            viewBox="0 0 600 170"
            preserveAspectRatio="none"
            role="img"
            aria-label={'Club Elo ratings over the last ' + n + ' matches'}
            onPointerMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              setHover(
                Math.max(
                  0,
                  Math.min(
                    n - 1,
                    Math.round(((((e.clientX - r.left) * 600) / r.width - 12) * (n - 1)) / 564),
                  ),
                ),
              )
            }}
            onPointerLeave={() => setHover(undefined)}
          >
            {[0, 1, 2, 3, 4].map((i) => (
              <path
                key={i}
                d={'M0 ' + y(min + step * i) + ' h600'}
                stroke="#343842"
                strokeDasharray="4 5"
              />
            ))}
            {series.map((s, j) => {
              const color = j === 0 ? 'var(--blue)' : 'var(--red)'
              const line = s.map((g, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(g.elo)).join(' ')
              return (
                <g key={j}>
                  <defs>
                    <linearGradient id={uid + j} x1="0" x2="0" y1="0" y2="1">
                      <stop stopColor={color} stopOpacity=".18" />
                      <stop offset="100%" stopColor={color} stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path d={line + ' V165 H12 Z'} fill={'url(#' + uid + j + ')'} />
                  <path
                    d={line}
                    fill="none"
                    stroke={color}
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                  {s.map((g, i) => (
                    <circle
                      key={g.date}
                      cx={x(i)}
                      cy={y(g.elo)}
                      r={i === hover ? 6 : 3.4}
                      stroke={color}
                      strokeWidth="2"
                      fill={i === hover ? color : '#15181d'}
                    />
                  ))}
                </g>
              )
            })}
          </svg>
          <div className="xticks">
            <span>Past</span>
            <span>Most recent</span>
          </div>
          {hover !== undefined && (
            <div
              className="tip"
              style={{ left: hover > n / 2 ? 0 : undefined, right: hover <= n / 2 ? 0 : undefined }}
            >
              {series.map((s, i) => (
                <p key={i}>
                  {[home, away][i].id} {s[hover].gf}–{s[hover].ga} {s[hover].opponent}
                  <br />
                  <small>
                    {dateText(s[hover].date)} · {s[hover].elo} Elo
                  </small>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function GoalStats({ pred }: { pred: Forecast }) {
  return (
    <section className="card goalstats">
      <h2>
        <Activity />
        Goal probabilities
        <Explanation title="Goal probabilities">
          <p>
            These events can overlap. Over 2.5 goals means three or more goals between the two
            teams. Both teams to score means each team scores at least once.
          </p>
        </Explanation>
      </h2>
      {['Both teams to score', 'Over 1.5 goals', 'Over 2.5 goals', 'Over 3.5 goals'].map((s, i) => {
        const p = [pred.both, ...pred.over][i]
        return (
          <div key={s} className="meter">
            <div className="row">
              <span>{s}</span>
              <b>{pct(p)}</b>
            </div>
            <div>
              <div style={{ width: pct(p) }} />
            </div>
          </div>
        )
      })}
    </section>
  )
}

function Drivers({ home, away, pred }: Report) {
  const rows = Object.entries(pred.drivers).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
  const max = Math.max(0.01, ...rows.map(([, v]) => Math.abs(v)))
  const gap = pred.probabilities[0] - pred.probabilities[2]
  return (
    <section className="card drivers">
      <h2>
        <BrainCircuit />
        Prediction drivers
        <Explanation title="Prediction drivers">
          <p>
            Each bar shows how many percentage points a group of inputs contributes to the gap
            between the two win probabilities. We start with two equally rated teams on neutral
            ground and average each group’s effect over every possible order of adding the groups.
          </p>
          <p>
            These are exact grouped Shapley values for this comparison. They explain the model’s
            reasoning, and cannot establish what caused a result on the pitch.
          </p>
        </Explanation>
      </h2>
      <p>
        {Math.abs(gap) < 0.0005
          ? 'The win probabilities are level.'
          : (gap > 0 ? home.name : away.name) +
            ' lead by ' +
            (Math.abs(gap) * 100).toFixed(1) +
            ' percentage points.'}{' '}
        Each bar shows one contribution to that gap.
      </p>
      <div className="legend">
        <span className="c0">
          <i />
          {home.name}
        </span>
        <span className="c2">
          <i />
          {away.name}
        </span>
      </div>
      {rows.map(([label, value]) => (
        <div key={label} className="driver">
          <span>{label}</span>
          <div>
            <div
              className={value > 0 ? 'c0' : 'c2'}
              style={{ width: pct(Math.abs(value) / max / 2) }}
            />
          </div>
          <b>{(100 * Math.abs(value)).toFixed(1)} pp</b>
        </div>
      ))}
    </section>
  )
}

export function Overview(props: Report) {
  return (
    <div className="overview">
      <WinProb {...props} />
      <Predicted {...props} />
      <Trend {...props} />
      <GoalStats pred={props.pred} />
      <Drivers {...props} />
    </div>
  )
}

export function Comparison({ home, away }: Pair) {
  const [n, setN] = useState(10)
  const rows = [home, away].map((t) => {
    const games = t.games.slice(-n)
    const avg = (k: 'points' | 'gf' | 'ga' | 'shots' | 'target') =>
      games.reduce((sum, g) => sum + g[k], 0) / games.length
    return [
      t.elo,
      avg('points'),
      avg('gf'),
      avg('ga'),
      avg('shots'),
      avg('target'),
      games.filter((g) => g.ga === 0).length,
    ]
  })
  return (
    <section className="card comparison">
      <div className="row">
        <h2>
          <Shield />
          Team comparison
        </h2>
        <select aria-label="Comparison period" value={n} onChange={(e) => setN(+e.target.value)}>
          <option value={5}>Last 5 matches</option>
          <option value={10}>Last 10 matches</option>
          <option value={40}>Full season</option>
        </select>
      </div>
      <div className="row rivals">
        <span>
          <Crest team={home} size={36} />
          {home.name}
        </span>
        <span>
          {away.name}
          <Crest team={away} size={36} />
        </span>
      </div>
      {[
        'Current Elo',
        'Points per match',
        'Goals per match',
        'Conceded per match',
        'Shots per match',
        'On target per match',
        'Clean sheets',
      ].map((s, i) => {
        const [a, b] = rows.map((v) => v[i])
        return (
          <div className="stat" key={s}>
            <div className="row">
              <b>{a.toFixed(i === 0 || i === 6 ? 0 : 2)}</b>
              {s}
              <b>{b.toFixed(i === 0 || i === 6 ? 0 : 2)}</b>
            </div>
            <div className="split">
              <div>
                <div style={{ width: pct(a / (Math.max(a, b) || 1)) }} />
              </div>
              <div>
                <div style={{ width: pct(b / (Math.max(a, b) || 1)) }} />
              </div>
            </div>
          </div>
        )
      })}
    </section>
  )
}

export function Versus({ home, away, pred }: Report) {
  const [limit, setLimit] = useState(5)
  const games = pred.meetings.slice(0, limit)
  const counts = games.reduce(
    (acc, g) => {
      acc[g.hg === g.ag ? 1 : g.hg > g.ag === (g.home === home.id) ? 0 : 2]++
      return acc
    },
    [0, 0, 0],
  )
  return (
    <section className="card meetings">
      <div className="row">
        <h2>
          <History />
          Head-to-head
        </h2>
        <select
          aria-label="Meetings period"
          value={limit}
          onChange={(e) => setLimit(+e.target.value)}
        >
          <option value={5}>Last 5 matches</option>
          <option value={10}>Last 10 matches</option>
          <option value={20}>All meetings</option>
        </select>
      </div>
      {!games.length ? (
        <div className="empty">No league meetings in this dataset.</div>
      ) : (
        <>
          <div className="h2h">
            {[home.name + ' wins', 'Draws', away.name + ' wins'].map((s, i) => (
              <div className={'c' + i} key={s}>
                <strong>{counts[i]}</strong>
                {s}
              </div>
            ))}
          </div>
          {games.map((g) => {
            const [a, b] = g.home === home.id ? [home, away] : [away, home]
            return (
              <div className="match-row" key={g.day}>
                <span>{dateText(g.day)}</span>
                <div className="pair">
                  <span>
                    {a.name}
                    <Crest team={a} />
                  </span>
                  <b>
                    {g.hg} – {g.ag}
                  </b>
                  <span>
                    <Crest team={b} />
                    {b.name}
                  </span>
                </div>
              </div>
            )
          })}
        </>
      )}
    </section>
  )
}

export function Matrix({ home, away, pred }: Report) {
  const [selected, setSelected] = useState<number[]>()
  const [i, j] = selected ?? pred.top[0].slice(1)
  const bins = Array.from({ length: 7 }, () => Array<number>(7).fill(0))
  pred.scores.forEach((row, r) =>
    row.forEach((p, c) => (bins[Math.min(6, r)][Math.min(6, c)] += p)),
  )
  const label = (v: number) => (v === 6 ? '6+' : String(v))
  return (
    <div className="overview matrix-layout">
      <section className="card matrix">
        <h2>
          <Grid3X3 />
          Score matrix
        </h2>
        <p>
          {home.name} goals ↓ &nbsp; · &nbsp; {away.name} goals →
        </p>
        <div className="grid">
          <span />
          {bins.map((_, c) => (
            <span key={c}>{label(c)}</span>
          ))}
          {bins.map((row, r) => (
            <div className="grid-row" key={r}>
              <span>{label(r)}</span>
              {row.map((p, c) => (
                <button
                  key={c}
                  style={{
                    background: 'rgba(186,252,82,' + (0.04 + (0.79 * p) / pred.top[0][0]) + ')',
                    color: p > pred.top[0][0] * 0.62 ? '#0b1511' : 'white',
                  }}
                  className={r === i && j === c ? 'chosen' : ''}
                  aria-label={label(r) + ' to ' + label(c) + ' ' + pct(p, 2)}
                  onClick={() => setSelected([r, c])}
                >
                  {p < 0.0005 ? '<0.1%' : pct(p)}
                </button>
              ))}
            </div>
          ))}
        </div>
        <p className="matrix-note">
          {home.id} {label(i)} – {label(j)} {away.id} &nbsp; · &nbsp; {pct(bins[i][j], 2)}
        </p>
      </section>
      <section className="card ranked">
        <h2>
          <Goal />
          Most likely scores
        </h2>
        {pred.top.map(([p, r, c]) => (
          <button
            key={r + '-' + c}
            className={r === i && j === c ? 'chosen' : ''}
            onClick={() => setSelected([r, c])}
          >
            <Crest team={home} />
            <b>
              {r} – {c}
            </b>
            <Crest team={away} />
            <strong>{pct(p)}</strong>
          </button>
        ))}
        <p>
          Each cell gives the chance of one final score. The last row and column include six goals
          or more.
        </p>
      </section>
    </div>
  )
}

export function exportCsv({ home, away, pred }: Report, league: string, neutral: boolean) {
  const lines: (string | number)[][] = [
    ['Competition', league],
    ['Season', '2025/26'],
    ['Venue', neutral ? 'Neutral' : 'Home'],
    ['Home', home.name],
    ['Away', away.name],
    ['Home win', pred.probabilities[0]],
    ['Draw', pred.probabilities[1]],
    ['Away win', pred.probabilities[2]],
    ['Home expected goals', pred.goals[0]],
    ['Away expected goals', pred.goals[1]],
    ['Both teams to score', pred.both],
    ...pred.over.map((p, i) => ['Over ' + (i + 1.5) + ' goals', p]),
    [],
    ['Home goals', 'Away goals', 'Probability'],
  ]
  pred.scores.forEach((row, i) => row.forEach((p, j) => lines.push([i, j, p])))
  const csv = lines
    .map((row) => row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(','))
    .join('\r\n')
  const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'pitchiq-' + home.crest + '-vs-' + away.crest + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
