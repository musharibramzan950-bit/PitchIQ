import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeftRight,
  Bookmark,
  Check,
  ChevronDown,
  CircleHelp,
  Cpu,
  Crosshair,
  Download,
  ListOrdered,
  Play,
  Shuffle,
  SlidersHorizontal,
} from 'lucide-react'
import { Comparison, Matrix, Overview, Versus, exportCsv } from './Analysis'
import { Lab, LeagueTable, SavedPage } from './Pages'
import { Simulation } from './Simulation'
import {
  api,
  Crest,
  dateText,
  equal,
  Form,
  Help,
  LeagueMenu,
  Modal,
  TeamPicker,
  type Club,
  type Fixture,
  type Forecast,
  type Info,
  type Saved,
} from './shared'
import '@fontsource-variable/inter'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import './styles.css'
import './responsive.css'

const navigation = [
  { key: 'predictor', title: 'Match Predictor', link: 'Predictor', Icon: Crosshair },
  { key: 'table', title: 'League Table', link: 'League Table', Icon: ListOrdered },
  { key: 'lab', title: 'Model Lab', link: 'Model Lab', Icon: Cpu },
  { key: 'saved', title: 'Saved Matchups', link: 'Saved', Icon: Bookmark },
]
const panels = {
  Overview: Overview,
  'Team comparison': Comparison,
  'Head-to-head': Versus,
  'Score matrix': Matrix,
}
const compact = {
  Overview: 'Overview',
  'Team comparison': 'Stats',
  'Head-to-head': 'H2H',
  'Score matrix': 'Scores',
}
type Panel = keyof typeof panels
type Popup = 'home' | 'away' | 'help' | 'settings' | 'simulation' | null
const getPage = () => navigation.find((v) => v.key === location.hash.slice(1)) ?? navigation[0]
const first: Fixture = { code: 'E0', home: 'Man City', away: 'Liverpool', neutral: false }

function App() {
  const [info, setInfo] = useState<Info>()
  const [tables, setTables] = useState<Record<string, Club[]>>({})
  const [page, setPage] = useState(getPage)
  const [match, update] = useState<Fixture>(first)
  const [saved, setSaved] = useState<Saved[]>([])
  const [popup, show] = useState<Popup>(null)
  const [panel, setPanel] = useState<Panel>('Overview')
  const [report, setReport] = useState<{ match: Fixture; pred: Forecast }>()
  const [error, fail] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, notify] = useState('')

  useEffect(() => {
    const change = () => {
      show(null)
      setPage(getPage())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    Promise.all([api<Info>('info'), api<Saved[]>('saved')])
      .then(async ([meta, bookmarks]) => {
        const data = await Promise.all(
          Object.keys(meta.leagues).map(async (code) => [
            code,
            await api<Club[]>('league?code=' + code),
          ]),
        )
        setSaved(bookmarks)
        setTables(Object.fromEntries(data))
        setInfo(meta)
      })
      .catch((e) => fail(e.message))
    return () => window.removeEventListener('hashchange', change)
  }, [])

  useEffect(() => {
    document.title = page.title + ' · PitchIQ'
  }, [page])
  useEffect(() => {
    let valid = true
    api<Forecast>('predict', match)
      .then((pred) => {
        if (valid) setReport({ match, pred })
      })
      .catch((e) => {
        if (valid) fail(e.message)
      })
    return () => {
      valid = false
    }
  }, [match])
  useEffect(() => {
    if (!message) return
    const id = setTimeout(() => notify(''), 2400)
    return () => clearTimeout(id)
  }, [message])

  if (error)
    return (
      <div className="empty loading">
        <h2>Couldn’t connect to PitchIQ</h2>
        <p>{error} · Check that the launcher is running.</p>
        <button className="primary" onClick={() => location.reload()}>
          Retry
        </button>
      </div>
    )
  if (!info)
    return (
      <div className="loading">
        <img src="/mark.svg" width="56" alt="Loading PitchIQ" />
      </div>
    )

  const { code, neutral } = match
  const teams = tables[code]
  const [home, away] = [match.home, match.away].map((k) => teams.find((t) => t.id === k)!)
  const pred = report && equal(report.match, match) ? report.pred : undefined
  const bookmarked = saved.some((s) => equal(s, match))
  const View = panels[panel]
  const swap = () => update({ ...match, home: away.id, away: home.id })
  const changeLeague = (c: string) => {
    if (c === code) return
    const [a, b] = info.defaults[c]
    update({ code: c, home: a, away: b, neutral })
  }
  const shuffle = () => {
    const a = teams.filter((t) => t.id !== home.id)[Math.floor(Math.random() * (teams.length - 1))]
    const rest = teams.filter((t) => t !== a && t.id !== away.id)
    update({ ...match, home: a.id, away: rest[Math.floor(Math.random() * rest.length)].id })
  }
  const save = async (fixture: Fixture, add: boolean) => {
    if (busy) return
    setBusy(true)
    try {
      setSaved(await api<Saved[]>('saved', { ...fixture, add }))
      notify(add ? 'Matchup saved' : 'Removed from saved')
    } catch {
      notify('Unable to update saved matchups')
    } finally {
      setBusy(false)
    }
  }
  const open = (f?: Fixture) => {
    if (f) update({ code: f.code, home: f.home, away: f.away, neutral: f.neutral })
    setPanel('Overview')
    location.hash = 'predictor'
  }
  const team = (t: Club, side: 'home' | 'away') => (
    <div className={'team ' + side}>
      <span className="team-label">
        {neutral ? (side === 'home' ? 'Team A' : 'Team B') : side + ' team'}
      </span>
      <button aria-label={'Change ' + side + ' team, ' + t.name} onClick={() => show(side)}>
        <Crest team={t} size={110} />
        <span className={'club-name ' + (t.name.length > 16 ? 'long' : '')}>
          {t.name}
          <ChevronDown size={19} />
        </span>
      </button>
      <Form team={t} />
    </div>
  )

  return (
    <>
      <header>
        <div className="container header-inner">
          <a href="#predictor" className="logo" aria-label="PitchIQ home">
            <img src="/mark.svg" alt="" />
            <span>
              Pitch<b>IQ</b>
            </span>
          </a>
          <nav>
            {navigation.map(({ key, link, Icon }) => (
              <a href={'#' + key} aria-current={page.key === key ? 'page' : undefined} key={key}>
                <Icon size={17} />
                {link}
              </a>
            ))}
          </nav>
          <div className="status">
            <span>
              <i />
              Model online
            </span>
            <button className="bare" aria-label="Help" title="Help" onClick={() => show('help')}>
              <CircleHelp size={20} />
            </button>
          </div>
        </div>
      </header>
      <main className="container">
        <div className="title-row">
          <h1>{page.title}</h1>
          {['predictor', 'table'].includes(page.key) && (
            <div className="actions">
              <LeagueMenu code={code} info={info} onSelect={changeLeague} />
              {page.key === 'predictor' && (
                <>
                  <button
                    className="secondary icon"
                    title="Random matchup"
                    aria-label="Random matchup"
                    onClick={shuffle}
                  >
                    <Shuffle size={17} />
                  </button>
                  <button
                    className={'secondary icon ' + (neutral ? 'active' : '')}
                    title="Match settings"
                    aria-label="Match settings"
                    onClick={() => show('settings')}
                  >
                    <SlidersHorizontal size={17} />
                  </button>
                </>
              )}
            </div>
          )}
        </div>
        {page.key === 'predictor' && (
          <>
            <section className="stadium" aria-label="Matchup">
              {team(home, 'home')}
              <div className="versus">
                <div className="vs">VS</div>
                <button className="swap" aria-label="Swap teams" title="Swap teams" onClick={swap}>
                  <ArrowLeftRight size={19} />
                </button>
                <button
                  className="primary simulate"
                  disabled={!pred}
                  onClick={() => show('simulation')}
                >
                  <Play size={16} fill="currentColor" />
                  Simulate match
                </button>
              </div>
              {team(away, 'away')}
              {neutral && <span className="neutral">Neutral venue</span>}
            </section>
            <div className="panel-row">
              <div className="tabs">
                {(Object.keys(panels) as Panel[]).map((s) => (
                  <button
                    aria-label={s}
                    aria-pressed={s === panel}
                    key={s}
                    onClick={() => setPanel(s)}
                  >
                    <span>{s}</span>
                    <span>{compact[s]}</span>
                  </button>
                ))}
              </div>
              <div className="tools">
                <button
                  className={bookmarked ? 'active' : ''}
                  onClick={() => save(match, !bookmarked)}
                  disabled={busy}
                  aria-label={bookmarked ? 'Unsave matchup' : 'Save matchup'}
                  title={bookmarked ? 'Unsave matchup' : 'Save matchup'}
                >
                  <Bookmark size={17} fill={bookmarked ? 'currentColor' : 'none'} />
                  <span>{bookmarked ? 'Saved' : 'Save'}</span>
                </button>
                <button
                  aria-label="Download CSV"
                  title="Download forecast as CSV"
                  disabled={!pred}
                  onClick={() => {
                    if (pred) {
                      exportCsv({ home, away, pred }, info.leagues[code], neutral)
                      notify('CSV report prepared')
                    }
                  }}
                >
                  <Download size={17} />
                  <span>Export</span>
                </button>
              </div>
            </div>
            <div aria-live="polite">
              {pred ? (
                <View key={JSON.stringify(match)} home={home} away={away} pred={pred} />
              ) : (
                <div className="forecast-loading">Calculating forecast…</div>
              )}
            </div>
          </>
        )}
        {page.key === 'table' && (
          <LeagueTable
            teams={teams}
            onClub={(t) =>
              open({
                ...match,
                home: t.id,
                away: t.id === away.id ? home.id : away.id,
                neutral: false,
              })
            }
          />
        )}
        {page.key === 'lab' && <Lab info={info} />}
        {page.key === 'saved' && (
          <SavedPage
            saved={saved}
            info={info}
            tables={tables}
            open={open}
            remove={(f) => save(f, false)}
          />
        )}
      </main>
      <footer className="container">
        <span>PitchIQ &nbsp; / &nbsp; 2025/26 season</span>
        <span>
          Data through {dateText(info.through)} &nbsp; · &nbsp; <a href="#lab">Model details</a>
        </span>
      </footer>
      {(popup === 'home' || popup === 'away') && (
        <TeamPicker
          side={popup}
          match={match}
          teams={teams}
          close={() => show(null)}
          select={(t) => {
            if (match[popup] !== t.id) update({ ...match, [popup]: t.id })
            show(null)
          }}
        />
      )}
      {popup === 'settings' && (
        <Modal title="Match settings" close={() => show(null)}>
          <div className="prose">
            <h3>Venue</h3>
            <p>
              The model learns home advantage from historical league results. A neutral venue
              removes that effect from both teams.
            </p>
          </div>
          {[false, true].map((v) => (
            <button
              className={'setting ' + (neutral === v ? 'chosen' : '')}
              key={String(v)}
              onClick={() => {
                update({ ...match, neutral: v })
                show(null)
              }}
            >
              {v ? 'Neutral venue' : home.name + ' at home'}
              {neutral === v && <Check size={18} />}
            </button>
          ))}
        </Modal>
      )}
      {popup === 'simulation' && pred && (
        <Simulation pred={pred} home={home} away={away} close={() => show(null)} />
      )}
      {popup === 'help' && <Help close={() => show(null)} />}
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
