import { useState, useEffect } from 'react'
import { Pause, Play, RotateCcw, SkipForward, Goal } from 'lucide-react'
import { Crest, Modal, pct, type Report, type Forecast } from './shared'

function sample(pred: Forecast) {
  let q = Math.random()
  for (let i = 0; i < pred.scores.length; i++) {
    for (let j = 0; j < pred.scores[i].length; j++) {
      q -= pred.scores[i][j]
      if (q <= 0)
        return Array.from({ length: i + j }, (_, k) => ({
          minute: 1 + Math.floor(90 * Math.random()),
          side: k < i ? 0 : 1,
        })).sort((a, b) => a.minute - b.minute)
    }
  }
  return []
}

export function Simulation({ home, away, pred, close }: Report & { close: () => void }) {
  const [events, setEvents] = useState(() => sample(pred))
  const [minute, setMinute] = useState(0)
  const [paused, setPaused] = useState(false)
  const finished = minute >= 90
  useEffect(() => {
    if (finished || paused) return
    const timer = setInterval(() => setMinute((m) => Math.min(m + 1, 90)), 130)
    return () => clearInterval(timer)
  }, [finished, paused])
  const played = events.filter((g) => g.minute <= minute)
  const [a, b] = [0, 1].map((side) => played.filter((g) => g.side === side).length)
  return (
    <Modal title="Match simulation" close={close} wide>
      <div className="sim">
        <div className="sim-field">
          <span>{finished ? 'FULL TIME' : paused ? 'PAUSED' : minute + '′'}</span>
          <div className="scoreline">
            <div>
              <Crest size={66} team={home} />
              <b>{home.id}</b>
            </div>
            <strong>
              {a} – {b}
            </strong>
            <div>
              <Crest size={66} team={away} />
              <b>{away.id}</b>
            </div>
          </div>
        </div>
        <div className="progress">
          <div style={{ width: (minute / 90) * 100 + '%' }} />
        </div>
        <div className="events" aria-live="polite">
          {!played.length ? (
            <p>{finished ? 'Goalless draw' : 'Kickoff · Waiting for the first goal'}</p>
          ) : (
            played.map((event, i) => (
              <span key={i}>
                <Goal size={17} />
                {event.minute}′ &nbsp;{event.side === 0 ? home.name : away.name}
              </span>
            ))
          )}
        </div>
        <div className="sim-controls">
          {finished ? (
            <button
              className="primary"
              onClick={() => {
                setEvents(sample(pred))
                setMinute(0)
                setPaused(false)
              }}
            >
              <RotateCcw size={16} />
              Simulate again
            </button>
          ) : (
            <>
              <button className="primary" onClick={() => setPaused(!paused)}>
                {paused ? (
                  <>
                    <Play size={16} />
                    Resume
                  </>
                ) : (
                  <>
                    <Pause size={16} />
                    Pause
                  </>
                )}
              </button>
              <button className="secondary" onClick={() => setMinute(90)}>
                <SkipForward size={17} />
                Full time
              </button>
            </>
          )}
        </div>
        <p>
          {finished
            ? 'The model gives this exact score a ' + pct(pred.scores[a][b], 2) + ' chance. '
            : ''}
          Each simulation draws a random result from the forecast. Goal times are illustrative.
        </p>
      </div>
    </Modal>
  )
}
