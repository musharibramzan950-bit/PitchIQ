import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, CircleHelp, Search, X } from 'lucide-react'

export type Fixture = { code: string; home: string; away: string; neutral: boolean }
export type Saved = Fixture & { created: string }
export type Game = {
  date: string
  opponent: string
  home: boolean
  gf: number
  ga: number
  points: number
  elo: number
  shots: number
  target: number
  result: string
}
export type Club = {
  id: string
  name: string
  crest: string
  elo: number
  games: Game[]
  points: number
  gf: number
  ga: number
  wins: number
  draws: number
}
export type Meeting = { day: string; home: string; away: string; hg: number; ag: number }
export type Forecast = {
  drivers: Record<string, number>
  probabilities: number[]
  scores: number[][]
  top: number[][]
  goals: number[]
  both: number
  over: number[]
  shutout: number[]
  meetings: Meeting[]
}
export type Metrics = {
  matches: number
  correct: number
  accuracy: number
  logLoss: number
  brier: number
  baselineAccuracy: number
  baselineLoss: number
}
export type Info = {
  leagues: Record<string, string>
  defaults: Record<string, [string, string]>
  through: string
  total: number
  weight: number
  evaluation: Metrics & {
    byLeague: Record<string, Metrics>
    calibration: { count: number; predicted: number; actual: number }[]
  }
}
export type Pair = { home: Club; away: Club }
export type Report = Pair & { pred: Forecast }

export async function api<T>(url: string, body?: object): Promise<T> {
  const response = await fetch(
    '/api/' + url,
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {},
  )
  if (!response.ok) throw Error((await response.json()).error || 'Unable to load data.')
  return response.json()
}

export const pct = (v: number, digits = 1) => (v * 100).toFixed(digits) + '%'
export const dateText = (day: string) =>
  new Date(day.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
export const number = (n: number) => n.toLocaleString('en-US')
export const equal = (a: Fixture, b: Fixture) =>
  a.code === b.code && a.home === b.home && a.away === b.away && a.neutral === b.neutral
export function Crest({ team, size = 26 }: { team: Club; size?: number }) {
  return (
    <img
      className="crest"
      width={size}
      height={size}
      alt=""
      src={'/crests/' + team.crest + '.png'}
    />
  )
}

export function Form({ team }: { team: Club }) {
  return (
    <span className="form" aria-label="Last five matches, newest on right">
      {team.games.slice(-5).map((g) => (
        <span
          className={'result ' + g.result}
          key={g.date}
          title={
            dateText(g.date) +
            ' · ' +
            team.name +
            ' ' +
            g.gf +
            '–' +
            g.ga +
            ' ' +
            g.opponent +
            ' (' +
            (g.home ? 'home' : 'away') +
            ')'
          }
        >
          {g.result}
        </span>
      ))}
    </span>
  )
}

export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    el.querySelector('input')?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal-content">
        <div className="modal-title">
          <h2>{title}</h2>
          <button className="bare" onClick={close} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Explanation({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="bare hint" aria-label={'About ' + title} onClick={() => setOpen(true)}>
        <CircleHelp size={16} />
      </button>
      {open && (
        <Modal title={title} close={() => setOpen(false)}>
          <div className="prose">{children}</div>
        </Modal>
      )}
    </>
  )
}

const flag: Record<string, string> = {
  E0: 'England',
  SP1: 'Spain',
  I1: 'Italy',
  F1: 'France',
  D1: 'Germany',
}
export const Flag = ({ code }: { code: string }) => (
  <span className={'flag ' + code} title={flag[code]} />
)

export function LeagueMenu({
  info,
  code,
  onSelect,
}: {
  info: Info
  code: string
  onSelect: (c: string) => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const outside = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  return (
    <div ref={ref} className="league-picker">
      <button
        className="secondary league-button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Flag code={code} />
        {info.leagues[code]}
        <ChevronDown size={16} />
      </button>
      {open && (
        <div className="menu">
          {Object.entries(info.leagues).map(([id, label]) => (
            <button
              key={id}
              className={id === code ? 'chosen' : ''}
              onClick={() => {
                onSelect(id)
                setOpen(false)
              }}
            >
              <Flag code={id} />
              {label}
              {id === code && <Check size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function TeamPicker({
  side,
  teams,
  match,
  select,
  close,
}: {
  side: 'home' | 'away'
  teams: Club[]
  match: Fixture
  select: (t: Club) => void
  close: () => void
}) {
  const [query, setQuery] = useState('')
  const clean = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
  const results = teams
    .filter((t) => clean(t.name + ' ' + t.id + ' ' + t.crest).includes(clean(query)))
    .sort((a, b) => a.name.localeCompare(b.name))
  return (
    <Modal title={'Select ' + side + ' team'} close={close}>
      <label className="search">
        <Search size={17} />
        <input
          placeholder="Search clubs"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search clubs"
        />
      </label>
      <div className="clubs">
        {results.map((t) => (
          <button
            key={t.id}
            disabled={match[side === 'home' ? 'away' : 'home'] === t.id}
            className={t.id === match[side] ? 'chosen' : ''}
            onClick={() => select(t)}
          >
            <Crest size={32} team={t} />
            {t.name}
            {t.id === match[side] ? <Check size={18} /> : <small>{t.elo} Elo</small>}
          </button>
        ))}
        {!results.length && <p className="empty">No clubs found in this league.</p>}
      </div>
    </Modal>
  )
}

export function Help({ close }: { close: () => void }) {
  return (
    <Modal title="Using PitchIQ" close={close}>
      <div className="prose">
        <h3>Build a matchup</h3>
        <p>
          Choose a league and select each club by its crest or name. Swap sides to change home
          advantage. The forecast updates automatically.
        </p>
        <h3>Read the forecast</h3>
        <p>
          Each team’s last five results run from oldest to newest. W means win, D means draw and L
          means loss. The most likely single score can be a draw even when one team is favored
          overall.
        </p>
        <h3>Explore a scenario</h3>
        <p>
          Use match settings for a neutral venue. Simulate a match to see one random score drawn
          from the model. Bookmark pairings on this computer or download a CSV report.
        </p>
        <h3>Historical data</h3>
        <p>
          League results run through May 2026. These are hypothetical matchups with end-of-season
          ratings. The model has no live squad, injury or lineup data.
        </p>
      </div>
    </Modal>
  )
}
