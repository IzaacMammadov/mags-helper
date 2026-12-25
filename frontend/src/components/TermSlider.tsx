import { useState } from 'react'
import MarkedSlider, { type SliderBand } from './MarkedSlider'
import { formatTerm, inUnit, termDays, TERM_UNITS, type TermUnit } from '../sso'
import type { Term } from '../sentence'

/** Days in one of each unit, the month being the mean calendar month. */
const PER: Record<TermUnit, number> = { days: 1, weeks: 7, months: 30.4375 }

/** A place on the scale given as a length of time, whatever unit the scale is then
 * read in. */
export interface TermMark {
  days: number
  label: string
  tone: 'start' | 'limit'
}

/** A length of time dialled in on a slider that carries the guideline's range and
 * starting point, with a box beside it to land on the figure exactly and a choice of
 * the unit it is stated in.
 *
 * The scale is fixed in days by whoever uses it — the least and the most the term
 * can lawfully be — and is read in whichever unit is chosen, the marks moving with
 * it. Switching unit keeps a figure which was typed, and otherwise the length. */
export default function TermSlider({
  id,
  value,
  onChange,
  minDays,
  maxDays,
  longer = false,
  maxText,
  mostIn = {},
  band,
  marks = [],
  units = ['days', 'weeks', 'months'],
  start = units.includes('weeks') ? 'weeks' : units[0],
  unsetNote = 'Not set — drag the slider or type the term.',
  slider = true,
}: {
  id: string
  value: Term | null
  onChange: (term: Term) => void
  minDays: number
  maxDays: number
  /** The law sets no most: the scale ends at `maxDays`, and a longer term can be typed. */
  longer?: boolean
  /** The most as it is known, where that is a term of its own and not a whole number of every unit. The
   * scale then ends on it exactly, whichever unit it is read in. */
  maxText?: string
  /** The most the scale runs to in a unit, where anything longer is stated in another. A longer term brought over from
   * another unit is kept. */
  mostIn?: Partial<Record<TermUnit, number>>
  /** The guideline's range, where it runs through this kind of sentence. */
  band?: { fromDays: number; toDays: number; label: string } | null
  marks?: TermMark[]
  units?: TermUnit[]
  /** The unit it opens in. */
  start?: TermUnit
  unsetNote?: string
  /** Left out where the term is dragged somewhere else, leaving the box and the units. */
  slider?: boolean
}) {
  const [unit, setUnit] = useState<TermUnit>(start)
  // What is being typed, so the box can be cleared and retyped.
  const [draft, setDraft] = useState<string | null>(null)
  // The figure as it was typed, which a unit pressed after it is the unit of.
  const [typed, setTyped] = useState<number | null>(null)

  // Months are not a whole number of days: a term known in weeks can be said in the months it is taken for,
  // as 26 weeks are 6 months.
  const most = (u: TermUnit) => {
    const all = Math.floor(maxDays / PER[u] + (maxText && u === 'months' ? 2 / PER.months : 1e-9))
    const cap = mostIn[u] ?? all
    return value && termDays(value) / PER[u] > cap ? all : Math.min(cap, all)
  }
  // The one pressed, for as long as it is one of those there are: what is asked can change under it.
  const active = value?.unit ?? (units.includes(unit) ? unit : start)
  const per = PER[active]
  // Whole units that fall inside the scale: the least rounds up, the most down.
  const range = (u: TermUnit) => {
    const least = Math.max(1, Math.ceil(minDays / PER[u] - 1e-9))
    return { min: least, max: Math.max(least, most(u)) }
  }
  const { min, max } = range(active)
  const allowed = (u: TermUnit) => (longer ? { ...range(u), max: Infinity } : range(u))
  const clamp = (n: number) => Math.min(allowed(active).max, Math.max(min, Math.round(n)))

  function pickUnit(next: TermUnit) {
    setUnit(next)
    setDraft(null)
    if (!value || value.unit === next) return
    const { term, kept } = inUnit(value, next, typed, allowed)
    setTyped(kept)
    onChange(term)
  }

  function type(raw: string) {
    setDraft(raw)
    if (raw.trim() !== '' && Number.isFinite(Number(raw))) {
      setTyped(Number(raw))
      onChange({ value: clamp(Number(raw)), unit: active })
    }
  }

  const sliderBand: SliderBand | null = band
    ? { from: band.fromDays / per, to: band.toDays / per, label: band.label }
    : null

  return (
    <div className="mh-term mh-term--wide">
      <div className="mh-term__row">
        <input
          id={`${id}-box`}
          className="mh-input mh-term__box"
          type="number"
          inputMode="numeric"
          min={min}
          max={longer ? undefined : max}
          step={1}
          value={draft ?? (value ? String(value.value) : '')}
          onChange={(e) => type(e.target.value)}
          onBlur={() => setDraft(null)}
          aria-labelledby={id}
        />
        {units.length > 1 && (
          <div className="mh-term__units" role="radiogroup" aria-label="Term stated in">
            {TERM_UNITS.filter((u) => units.includes(u.value)).map((u) => (
              <button
                type="button"
                key={u.value}
                role="radio"
                aria-checked={active === u.value}
                className={'mh-term__unit' + (active === u.value ? ' mh-term__unit--on' : '')}
                onClick={() => pickUnit(u.value)}
              >
                {u.label}
              </button>
            ))}
          </div>
        )}
        {units.length === 1 && <span className="mh-term__lone">{units[0]}</span>}
      </div>

      {slider && (
        <>
          <MarkedSlider
            min={min}
            max={maxText ? Math.max(max, maxDays / per) : max}
            value={value ? value.value : null}
            onChange={(n) => {
              setTyped(null)
              onChange({ value: clamp(n), unit: active })
            }}
            band={sliderBand}
            marks={marks.map((m) => ({ at: m.days / per, label: m.label, tone: m.tone }))}
            ends={[formatTerm({ value: min, unit: active }), maxText ?? formatTerm({ value: max, unit: active })]}
            unset={!value}
            labelledBy={id}
            valueText={value ? formatTerm(value) : 'Not set'}
          />

          {/* The box and the unit beside it say the term once there is one. */}
          {!value && (
            <p className="mh-term__note">
              <span className="mh-muted">{unsetNote}</span>
            </p>
          )}
        </>
      )}
    </div>
  )
}
