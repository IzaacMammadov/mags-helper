import { useState } from 'react'

/** A place marked on a slider's scale: where the guideline starts, where this
 * court's powers end. */
export interface SliderMark {
  at: number
  label: string
  /** What kind of place it is, which is what colours it. */
  tone: 'start' | 'limit'
  /** Its name goes above the others' where the page is too narrow for them side by side. */
  raised?: boolean
}

/** A stretch of the scale shaded behind the track: the guideline's range. */
export interface SliderBand {
  from: number
  to: number
  label: string
  /** Its name stands above the others', where its stretch is too short to hold it. */
  raised?: boolean
}

/** How far along the scale a value sits, as a share of it. */
function share(value: number, min: number, max: number): number {
  if (max <= min) return 0
  return Math.min(1, Math.max(0, (value - min) / (max - min)))
}

/** A CSS position for that share which lands under the centre of the thumb. The
 * thumb does not travel the full width of the track — it stops with its edge at the
 * end, half its width short — so a mark placed by plain percentage would drift from
 * it towards the ends. */
function place(s: number): string {
  return `calc(10px + (100% - 20px) * ${s})`
}

/** Where a mark's name goes: centred on the mark, but kept from running past either end of the
 * scale. Half its width is taken from its length, a letter being about half as wide
 * as the type is tall. */
export function within(at: string, name: string): string {
  const half = `${(name.length * 0.26).toFixed(2)}em`
  return `max(${half}, min(100% - ${half}, ${at}))`
}

/** Where the name of the band goes, on the line under the track: beneath its own middle, but clear of what the scale
 * says at either end. */
function beneath(at: string, name: string, [first, last]: [string, string]): string {
  const clear = (end: string) => `${((name.length / 2 + end.length) * 0.56 + 0.6).toFixed(2)}em`
  return `max(${clear(first)}, min(100% - ${clear(last)}, ${at}))`
}

/** A slider with the guideline drawn on it: the range shaded along the track, the
 * starting point and any limit marked, each named. The bench drags to the sentence
 * and sees at once where it sits against all three.
 *
 * The slider only places the value; the figure itself, and any box to type it in,
 * belong to whatever uses this. */
export default function MarkedSlider({
  min,
  max,
  step = 1,
  value,
  onChange,
  marks = [],
  band,
  bands = [],
  bandsNote,
  ends,
  unset = false,
  labelledBy,
  valueText,
}: {
  min: number
  max: number
  step?: number
  /** Where the thumb sits. Unset, it rests at the start of the scale, greyed. */
  value: number | null
  onChange: (value: number) => void
  marks?: SliderMark[]
  band?: SliderBand | null
  /** Several, one after another, each named over its own stretch and not under the track. */
  bands?: SliderBand[]
  bandsNote?: string
  /** What the two ends of the scale read, under the track. */
  ends: [string, string]
  /** Nothing has been chosen yet, so the thumb's resting place is not an answer. */
  unset?: boolean
  labelledBy: string
  /** The value as a screen reader should say it. */
  valueText: string
}) {
  // Where the thumb is while it is being dragged. It goes wherever it is taken, the value being
  // the nearest step to it, and settles on that step when it is let go.
  const [held, setHeld] = useState<number | null>(null)
  const set = (at: number) => {
    const next = Math.min(max, Math.max(min, min + Math.round((at - min) / step) * step))
    if (unset || next !== value) onChange(next)
  }
  // Only what falls on the scale is drawn; a starting point beyond this court's
  // powers is said in words by whatever uses the slider.
  const shown = marks.filter((m) => m.at >= min && m.at <= max)
  const stretches = bands.filter((b) => b.from < max)
  const from = band ? share(Math.max(band.from, min), min, max) : 0
  const to = band ? share(Math.min(band.to, max), min, max) : 0
  const bandShown = band && band.to >= min && band.from <= max
  const stretch = (b: SliderBand) => {
    const start = share(b.from, min, max)
    return { left: place(start), width: `calc((100% - 20px) * ${share(b.to, min, max) - start})` }
  }

  return (
    <div className={'mh-ms' + (unset ? ' mh-term--unset' : '')}>
      {/* The names of the marks, above the track, so the track itself stays clear. */}
      <div className={'mh-ms__names' + (shown.length + bands.length === 0 ? ' mh-ms__names--none' : bands.some((b) => b.raised) ? ' mh-ms__names--tall' : '')} aria-hidden="true">
        {shown.map((m) => (
          <span
            key={m.label}
            className={`mh-ms__name mh-ms__name--${m.tone}` + (m.raised ? ' mh-ms__name--raised' : '')}
            style={{ left: within(place(share(m.at, min, max)), m.label) }}
          >
            {m.label}
          </span>
        ))}
        {stretches.map((b) => (
          <span key={b.label} className={'mh-ms__name mh-ms__name--start mh-ms__name--band' + (b.raised ? ' mh-ms__name--over' : '')} style={b.raised ? { left: stretch(b).left } : stretch(b)}>
            {b.label}
          </span>
        ))}
      </div>

      <div className="mh-ms__track">
        {stretches.map((b) => (
          <span key={b.label} className="mh-ms__band" style={stretch(b)} aria-hidden="true" />
        ))}
        {bandShown && (
          <span
            className="mh-ms__band"
            style={{ left: place(from), width: `calc((100% - 20px) * ${Math.max(0, to - from)})` }}
            aria-hidden="true"
          />
        )}
        {shown.map((m) => (
          <span
            key={m.label}
            className={`mh-ms__tick mh-ms__tick--${m.tone}`}
            style={{ left: place(share(m.at, min, max)) }}
            aria-hidden="true"
          />
        ))}
        <input
          className="mh-term__slider mh-ms__input"
          type="range"
          min={min}
          max={max}
          step={held === null ? step : 'any'}
          value={held ?? value ?? min}
          onPointerDown={() => {
            setHeld(value ?? min)
            const letGo = () => {
              window.removeEventListener('pointerup', letGo)
              window.removeEventListener('pointercancel', letGo)
              setHeld(null)
            }
            window.addEventListener('pointerup', letGo)
            window.addEventListener('pointercancel', letGo)
          }}
          onChange={(e) => {
            const at = Number(e.target.value)
            if (held !== null) setHeld(at)
            set(at)
          }}
          // Pressed where it rests unset, or at the end of a scale made shorter than what was set, which moves nothing
          // but is an answer.
          onClick={(e) => {
            if (unset || (value !== null && value > max)) set(Number(e.currentTarget.value))
          }}
          aria-labelledby={labelledBy}
          aria-valuetext={valueText}
        />
      </div>

      <p className="mh-term__scale" aria-hidden="true">
        <span>{ends[0]}</span>
        {bandShown && band && (
          <span className="mh-ms__bandname mh-ms__bandname--own" style={{ left: beneath(place((from + to) / 2), band.label, ends) }}>
            {band.label}
          </span>
        )}
        {bandsNote && <span className="mh-ms__bandname">{bandsNote}</span>}
        <span>{ends[1]}</span>
      </p>
    </div>
  )
}
