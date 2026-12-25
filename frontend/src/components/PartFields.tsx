import { Fragment } from 'react'
import { Money } from './Section'
import StationField from './StationField'
import Typed from './Typed'
import Upcoming from './Upcoming'
import { askedOf, type PartDef, type Parts } from '../bailParts'

/** Those short enough to stand side by side. */
const SHORT = ['number', 'money', 'date', 'time']

/** The particulars of a condition, a field to each: buttons where there is a choice, and a
 * number, a sum, a date or a time where it is one. */
export default function PartFields({
  id,
  defs,
  value,
  onChange,
}: {
  /** Goes before each field's own key, to make the id its name carries. */
  id: string
  defs: PartDef[]
  value: Parts
  onChange: (value: Parts) => void
}) {
  const set = (key: string, next: string) => onChange({ ...value, [key]: next })

  function field(def: PartDef) {
    const labelId = `${id}-${def.key}`
    const label = (
      <span className="mh-cond__fieldlabel" id={labelId}>
        {def.label}
      </span>
    )
    const text = value[def.key] ?? ''
    switch (def.kind) {
      case 'choice':
        return (
          <div className="mh-cond__field">
            {label}
            <div className="mh-chips" role="radiogroup" aria-labelledby={labelId}>
              {def.options?.map((o) => (
                <button
                  type="button"
                  key={o.value}
                  role="radio"
                  aria-checked={text === o.value}
                  className={'mh-chip' + (text === o.value ? ' mh-chip--on' : '')}
                  // What need not be answered can be taken back.
                  onClick={() => set(def.key, def.optional && text === o.value ? '' : o.value)}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        )
      case 'station':
        return (
          <div className="mh-cond__field">
            {def.heading && <span className="mh-parts__heading">{def.heading}</span>}
            <StationField
              id={`${labelId}-box`}
              labelId={labelId}
              label={def.label}
              placeholder={def.placeholder ?? ''}
              value={text}
              onChange={(next) => set(def.key, next)}
            />
          </div>
        )
      case 'money':
        return (
          <div className="mh-when__part">
            {label}
            <Money
              id={`${labelId}-box`}
              value={text === '' ? null : Number(text)}
              onChange={(next) => set(def.key, next === null ? '' : String(next))}
              labelledBy={labelId}
            />
          </div>
        )
      case 'text':
        return (
          <label className="mh-cond__field">
            {label}
            <Typed
              className="mh-input mh-input--compact"
              value={text}
              placeholder={def.placeholder}
              onChange={(next) => set(def.key, next)}
            />
          </label>
        )
      case 'date':
      case 'time':
        return (
          <label className="mh-when__part">
            {label}
            <Upcoming
              type={def.kind}
              className="mh-input mh-input--compact mh-when__input"
              on={value.date}
              value={text}
              onChange={(next) => set(def.key, next)}
            />
          </label>
        )
      case 'number':
        return (
          <label className="mh-when__part">
            {label}
            <input
              type="number"
              className="mh-input mh-input--compact mh-when__input"
              min={1}
              step={1}
              inputMode="numeric"
              value={text}
              onChange={(e) => set(def.key, e.target.value.replace(/\D/g, ''))}
            />
          </label>
        )
    }
  }

  // Short ones that follow one another go in a row.
  const rows: PartDef[][] = []
  for (const def of askedOf(defs, value)) {
    const last = rows[rows.length - 1]
    if (last && SHORT.includes(def.kind) && SHORT.includes(last[0].kind)) last.push(def)
    else rows.push([def])
  }
  return rows.map((row) =>
    SHORT.includes(row[0].kind) ? (
      <div className="mh-when mh-parts" key={row[0].key}>
        {row.map((def) => (
          <Fragment key={def.key}>{field(def)}</Fragment>
        ))}
      </div>
    ) : (
      <Fragment key={row[0].key}>{field(row[0])}</Fragment>
    ),
  )
}
