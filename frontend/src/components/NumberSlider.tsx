import { useState } from 'react'
import MarkedSlider, { type SliderBand, type SliderMark } from './MarkedSlider'

/** Whether the words only repeat the figure in the box and what it counts, as "6 months" does beside a 6 and "None"
 * beside a 0. */
const said = (words: string, value: number) =>
  new RegExp(`^${value}(%| \\w+)?$`).test(words) || (value === 0 && words === 'None')

/** A plain quantity dialled in on a marked slider with a box beside it: hours of
 * unpaid work, months of an order, a share of income. The same instrument as the
 * custodial term's, for anything counted in one unit. */
export default function NumberSlider({
  id,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  format,
  band,
  bands,
  bandsNote,
  marks,
  plain = false,
  unsetNote = 'Not set — drag the slider or type the figure.',
}: {
  id: string
  value: number | null
  onChange: (value: number) => void
  min: number
  max: number
  step?: number
  /** What the box counts, said beside it: "hours", "months", "% of weekly income". */
  unit: string
  /** The figure in words, as it is said under the slider and at the scale's ends. */
  format: (value: number) => string
  band?: SliderBand | null
  /** Stretches of the scale, each named over its own. */
  bands?: SliderBand[]
  /** What holds of all of them, said once under the track. */
  bandsNote?: string
  marks?: SliderMark[]
  /** The box says all there is to say of the figure, so it is not said again underneath. */
  plain?: boolean
  unsetNote?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const clamp = (n: number) => {
    const stepped = Math.round((n - min) / step) * step + min
    return Math.min(max, Math.max(min, stepped))
  }

  function type(raw: string) {
    setDraft(raw)
    if (raw.trim() !== '' && Number.isFinite(Number(raw))) onChange(clamp(Number(raw)))
  }

  return (
    <div className="mh-term mh-term--wide">
      <div className="mh-term__row">
        <input
          id={`${id}-box`}
          className="mh-input mh-term__box"
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={step}
          value={draft ?? (value !== null ? String(value) : '')}
          onChange={(e) => type(e.target.value)}
          onBlur={() => setDraft(null)}
          aria-labelledby={id}
        />
        <span className="mh-term__lone">{unit}</span>
      </div>

      <MarkedSlider
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(n) => onChange(clamp(n))}
        band={band}
        bands={bands}
        bandsNote={bandsNote}
        marks={marks}
        ends={[format(min), format(max)]}
        unset={value === null}
        labelledBy={id}
        valueText={value !== null ? format(value) : 'Not set'}
      />

      {(value === null || (!plain && !said(format(value), value))) && (
        <p className="mh-term__note">
          {value !== null ? <strong>{format(value)}</strong> : <span className="mh-muted">{unsetNote}</span>}
        </p>
      )}
    </div>
  )
}
