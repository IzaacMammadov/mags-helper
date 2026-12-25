import { useRef, useState } from 'react'
import { Adds } from './Icons'
import { apart, changed, DAY, DAYS, lengthInWords, lengthOf, minutesOf, NO_HOURS, timeOf, type Hours } from '../hours'

const STEP = 15
const LABELS = ['12 midnight', '6am', '12 noon', '6pm']

/** A day laid out as a bar, on which the hours are drawn by dragging, and then altered by
 * dragging either end. The boxes above it take the same times typed in. */
function DayBar({ value, starts, onChange }: { value: Hours; starts: number; onChange: (h: Hours) => void }) {
  // While dragging, the hours are drawn here alone: the whole page is redrawn when they
  // are handed on.
  const [draft, setDraft] = useState<Hours | null>(null)
  const drag = useRef<{ end: 'from' | 'until' | 'new'; anchor: number } | null>(null)
  const { from, until } = draft ?? value

  const place = (time: string) => (minutesOf(time) - starts + DAY) % DAY
  const a = from ? place(from) : null
  // Hours that end where the bar begins run to its far end.
  const b = until ? place(until) || DAY : null
  const time = (at: number) => timeOf(at + starts)

  function at(e: React.PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    const m = Math.round((((e.clientX - box.left) / box.width) * DAY) / STEP) * STEP
    return Math.max(0, Math.min(DAY, m))
  }

  function move(m: number) {
    const d = drag.current
    if (!d) return
    const next = { ...value, from, until }
    if (d.end === 'new') {
      if (m === d.anchor) return
      next.from = time(Math.min(m, d.anchor))
      next.until = time(Math.max(m, d.anchor))
      // The bar's two ends are one time of day, which would be no hours at all.
      if (next.from === next.until) return
    } else if (d.end === 'from') {
      const most = b === null ? DAY - STEP : a !== null && a > b ? DAY - STEP : b - STEP
      const least = b !== null && a !== null && a > b ? b + STEP : 0
      next.from = time(Math.max(least, Math.min(most, m)))
    } else {
      const wraps = a !== null && b !== null && a > b
      const least = wraps ? STEP : (a ?? 0) + STEP
      const most = wraps ? a - STEP : a === 0 ? DAY - STEP : DAY
      next.until = time(Math.max(least, Math.min(most, m)))
    }
    setDraft(next)
  }

  // The same time twice is a time alone.
  const spans = a === null || b === null || from === until ? [] : a < b ? [[a, b]] : [[0, b], [a, DAY]]
  const pct = (m: number) => `${(m / DAY) * 100}%`

  return (
    <div className="mh-daybar" aria-hidden="true">
      <div
        className="mh-daybar__track"
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const m = at(e)
          const near = (30 / e.currentTarget.clientWidth) * DAY
          if (a === null) {
            drag.current = { end: 'new', anchor: m }
            setDraft({ ...value, from: time(Math.min(m, DAY - STEP)), until })
          } else if (b === null) {
            drag.current = Math.abs(m - a) < near / 2 ? { end: 'from', anchor: m } : { end: m > a ? 'until' : 'from', anchor: m }
            move(m)
          } else {
            const [toFrom, toUntil] = [Math.abs(m - a), Math.abs(m - b)]
            drag.current = { end: toFrom < toUntil ? 'from' : 'until', anchor: m }
            move(m)
          }
        }}
        onPointerMove={(e) => move(at(e))}
        onPointerUp={() => {
          drag.current = null
          if (draft) onChange(draft)
          setDraft(null)
        }}
        onPointerCancel={() => {
          drag.current = null
          setDraft(null)
        }}
      >
        {[6, 12, 18].map((h) => (
          <span key={h} className="mh-daybar__tick" style={{ left: pct(h * 60) }} />
        ))}
        {spans.map(([s, e]) => (
          <span key={s} className="mh-daybar__span" style={{ left: pct(s), width: pct(e - s) }} />
        ))}
        {a !== null && <span className="mh-daybar__end" style={{ left: pct(a) }} />}
        {b !== null && <span className="mh-daybar__end" style={{ left: pct(b) }} />}
      </div>
      <div className="mh-daybar__scale">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i}>{LABELS[(i + starts / 360) % 4]}</span>
        ))}
      </div>
    </div>
  )
}

/** Days of the week and the hours on them, with further hours where some days differ. */
export default function HoursField({
  labelId,
  value,
  onChange,
  overnight = false,
  single = false,
}: {
  labelId: string
  value: Hours[] | undefined
  onChange: (value: Hours[]) => void
  /** The bar runs from noon to noon, so that a night is unbroken on it. */
  overnight?: boolean
  /** One time will do, without hours. */
  single?: boolean
}) {
  const rows = value?.length ? apart(value) : [NO_HOURS]
  const set = (i: number, next: Hours) => onChange(changed(rows, i, next))

  return (
    <div className="mh-hours" role="group" aria-labelledby={labelId}>
      {rows.map((row, i) => (
        <div className="mh-hours__row" key={i}>
          <div className="mh-hours__days">
            <div className="mh-chips" role="group" aria-label="Days" id={`${labelId}-days-${i}`}>
              {/* Several sets of hours share the days between them, so none has every day. */}
              {rows.length === 1 && (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={row.days.length === 7}
                  className={'mh-chip' + (row.days.length === 7 ? ' mh-chip--on' : '')}
                  onClick={() => set(i, { ...row, days: row.days.length === 7 ? [] : DAYS.map((_, d) => d) })}
                >
                  Every day
                </button>
              )}
              {DAYS.map((day, d) => {
                const on = row.days.includes(d)
                return (
                  <button
                    type="button"
                    key={day}
                    role="checkbox"
                    aria-checked={on}
                    aria-label={day}
                    className={'mh-chip' + (on ? ' mh-chip--on' : '')}
                    onClick={() => set(i, { ...row, days: on ? row.days.filter((x) => x !== d) : [...row.days, d] })}
                  >
                    {day.slice(0, 3)}
                  </button>
                )
              })}
            </div>
            {rows.length > 1 && (
              <button type="button" className="mh-remove" onClick={() => onChange(rows.filter((_, n) => n !== i))}>
                Remove
              </button>
            )}
          </div>
          <div className="mh-when">
            {(['from', 'until'] as const).map((end) => (
              <label className="mh-when__part" key={end}>
                <span className="mh-cond__fieldlabel">
                  {end === 'from' ? 'From' : single ? 'Until (optional)' : 'Until'}
                </span>
                <input
                  className="mh-input mh-input--compact mh-when__input"
                  id={`${labelId}-${end}-${i}`}
                  type="time"
                  value={row[end]}
                  onChange={(e) => set(i, { ...row, [end]: e.target.value })}
                />
              </label>
            ))}
            {lengthOf(row) > 0 && <span className="mh-hours__length">{lengthInWords(lengthOf(row))}</span>}
          </div>
          <DayBar value={row} starts={overnight ? 720 : 0} onChange={(next) => set(i, next)} />
        </div>
      ))}
      {rows.length < DAYS.length && (
        <button
          type="button"
          className="mh-clear mh-hours__add"
          onClick={() =>
            onChange([
              ...rows,
              { ...NO_HOURS, days: DAYS.map((_, d) => d).filter((d) => !rows.some((r) => r.days.includes(d))) },
            ])
          }
        >
          <Adds>Add different hours for other days</Adds>
        </button>
      )}
    </div>
  )
}
