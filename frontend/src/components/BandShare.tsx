import NumberSlider from './NumberSlider'
import { BANDS, type Band } from '../sentence'

/** Where in its band a fine falls, as a share of relevant weekly income: asked the same way wherever a fine is
 * imposed. */
export default function BandShare({
  id,
  band,
  percent,
  start = BANDS[band].start,
  onChange,
}: {
  id: string
  band: Band
  percent: number
  /** The guideline's starting point, where that is not where the band starts. It can fall between two bands. */
  start?: number
  onChange: (percent: number) => void
}) {
  return (
    <div className="mh-pick__detail">
      {/* The box says what it is of. This is for a screen reader. */}
      <span hidden id={id}>
        Share of relevant weekly income
      </span>
      <NumberSlider
        id={id}
        value={percent}
        onChange={onChange}
        min={Math.min(BANDS[band].min, start)}
        max={Math.max(BANDS[band].max, start)}
        step={BANDS[band].step}
        unit="% of relevant weekly income"
        format={(n) => `${n}%`}
        marks={[{ at: start, label: start === BANDS[band].start ? `Band ${band} starting point` : 'Starting point', tone: 'start' }]}
      />
    </div>
  )
}
