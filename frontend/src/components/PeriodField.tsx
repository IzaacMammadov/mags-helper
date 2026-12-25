import { useState } from 'react'
import MarkedSlider from './MarkedSlider'
import { Options } from './Section'
import { periodOf, unitOf, type Limits, type Values } from '../ancillary'
import { formatMonths } from '../sentence'

/** As far as the scale runs in each unit where the Act sets no most. A longer period can still be typed. */
const END = { months: 60, years: 20 }

/** How long an order lasts: until further order, or for life, where it can be left open, and otherwise a number of
 * months or years between the least and the most the Act allows. */
export default function PeriodField({
  id,
  name,
  label,
  limits,
  value,
  onChange,
}: {
  /** The id its label carries. */
  id: string
  /** The key its answers are kept under: this for the choice, and with Count and Unit after it for the figure. */
  name: string
  label: string
  limits: Limits
  value: Values
  onChange: (patch: Values) => void
}) {
  // What is being typed, so the box can be cleared and retyped.
  const [draft, setDraft] = useState<string | null>(null)
  const unit = unitOf(value, name, limits)
  const per = unit === 'years' ? 12 : 1
  const scale = (u: 'months' | 'years') => {
    const each = u === 'years' ? 12 : 1
    const min = Math.max(1, Math.ceil((limits.least ?? 1) / each))
    return { min, max: Math.max(min, limits.most ? Math.floor(limits.most / each) : END[u]) }
  }
  const { min, max } = scale(unit)
  const most = (u: 'months' | 'years') => (limits.most ? scale(u).max : Infinity)
  const clamp = (n: number, u = unit) => Math.min(most(u), Math.max(scale(u).min, Math.round(n)))
  // One set under other limits, the sentence having since changed, is no answer under these.
  const months = periodOf(value, limits, name)
  const count = months === null || months === Infinity ? null : months / per

  const set = (n: number) => onChange({ [name]: 'fixed', [`${name}Count`]: String(clamp(n)), [`${name}Unit`]: unit })
  function pickUnit(next: 'months' | 'years') {
    setDraft(null)
    if (next === unit) return
    onChange({
      [`${name}Unit`]: next,
      ...(count === null ? {} : { [`${name}Count`]: String(clamp((count * per) / (next === 'years' ? 12 : 1), next)) }),
    })
  }
  function type(raw: string) {
    setDraft(raw)
    if (raw.trim() !== '' && Number.isFinite(Number(raw))) set(Number(raw))
  }

  const open = limits.open && [
    { value: limits.open, label: limits.open === 'life' ? 'For life' : 'Until further order' },
    { value: 'fixed', label: 'For a fixed period' },
  ]

  return (
    <div className="mh-cond__field">
      {open ? (
        <Options id={id} label={label} options={open} value={value[name] || null} onChange={(next) => onChange({ [name]: next })} />
      ) : (
        <span className="mh-cond__fieldlabel" id={id}>
          {label}
        </span>
      )}
      {(!open || value[name] === 'fixed') && (
        <div className="mh-term mh-term--wide">
          <div className="mh-term__row">
            <input
              id={`${id}-box`}
              className="mh-input mh-term__box"
              type="number"
              inputMode="numeric"
              min={min}
              max={limits.most ? max : undefined}
              step={1}
              value={draft ?? (count === null ? '' : String(count))}
              onChange={(e) => type(e.target.value)}
              onBlur={() => setDraft(null)}
              aria-labelledby={id}
            />
            {limits.months ? (
              <span className="mh-term__lone">months</span>
            ) : (
              <div className="mh-term__units" role="radiogroup" aria-label="Period stated in">
                {(['months', 'years'] as const).map((u) => (
                  <button
                    type="button"
                    key={u}
                    role="radio"
                    aria-checked={unit === u}
                    className={'mh-term__unit' + (unit === u ? ' mh-term__unit--on' : '')}
                    onClick={() => pickUnit(u)}
                  >
                    {u === 'months' ? 'Months' : 'Years'}
                  </button>
                ))}
              </div>
            )}
          </div>
          <MarkedSlider
            min={min}
            max={max}
            value={count}
            onChange={set}
            ends={[formatMonths(min * per), formatMonths(max * per)]}
            unset={count === null}
            labelledBy={id}
            valueText={count === null ? 'Not set' : formatMonths(count * per)}
          />
          <p className="mh-term__note">
            {count === null ? (
              <span className="mh-muted">Not set — drag the slider or type the figure.</span>
            ) : (
              <strong>{formatMonths(count * per)}</strong>
            )}
          </p>
        </div>
      )}
    </div>
  )
}
