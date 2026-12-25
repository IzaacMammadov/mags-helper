import NumberSlider from './NumberSlider'
import { BANDS, type Band } from '../sentence'

/** Where in its band a fine falls, as a share of relevant weekly income: asked the same way wherever a fine is
 * imposed. */
export default function BandShare({
  id,
  band,
  percent,
  onChange,
}: {
  id: string
  band: Band
  percent: number
  onChange: (percent: number) => void
}) {
  return (
    <div className="mh-pick__detail">
      <p className="mh-label" id={id}>
        Band {band} fine — what share of relevant weekly income?
      </p>
      <NumberSlider
        id={id}
        value={percent}
        onChange={onChange}
        min={BANDS[band].min}
        max={BANDS[band].max}
        step={BANDS[band].step}
        unit="% of relevant weekly income"
        format={(n) => `${n}%`}
        marks={[{ at: BANDS[band].start, label: `Band ${band} starting point`, tone: 'start' }]}
      />
    </div>
  )
}
