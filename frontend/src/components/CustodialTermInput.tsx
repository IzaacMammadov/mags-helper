import { useState } from 'react'
import {
  clampTerm,
  convertTerm,
  formatTerm,
  TERM_BOUNDS,
  TERM_UNITS,
  type SsoTerm,
  type TermUnit,
} from '../sso'

/** The custodial term of a suspended sentence order, dialled in on a slider bounded
 * by the statutory range with a number box beside it — the slider to find the
 * term, the box to land on it exactly.
 *
 * The term is a figure the bench reads off an existing order rather than one it
 * chooses, so the scale spans every term an order could lawfully state (see
 * TERM_BOUNDS) and starts unset: an untouched slider must not read as an answer. */
export default function CustodialTermInput({
  id,
  question,
  value,
  onChange,
}: {
  id: string
  question: string
  /** The term set so far: null until the bench sets one. */
  value: SsoTerm | null
  onChange: (term: SsoTerm) => void
}) {
  // Which unit the scale is read in. Once a term is set the unit is part of it;
  // until then this is only how the empty scale is labelled.
  const [unit, setUnit] = useState<TermUnit>('weeks')
  // What is being typed into the box, so it can be cleared and retyped without
  // the committed term fighting the keystrokes.
  const [draft, setDraft] = useState<string | null>(null)

  const active = value?.unit ?? unit
  const { min, max } = TERM_BOUNDS[active]
  const noteId = `${id}-note`

  function set(next: number) {
    onChange({ value: clampTerm(next, active), unit: active })
  }

  function pickUnit(next: TermUnit) {
    setUnit(next)
    setDraft(null)
    // Keep the length already dialled in, rather than reading the same number in
    // the new unit.
    if (value) onChange(convertTerm(value, next))
  }

  function type(raw: string) {
    setDraft(raw)
    if (raw.trim() !== '' && Number.isFinite(Number(raw))) set(Number(raw))
  }

  return (
    <>
      <p className="mh-label" id={id}>
        {question}
      </p>

      <div className={'mh-term' + (value ? '' : ' mh-term--unset')}>
        <div className="mh-term__row">
          <input
            id={`${id}-box`}
            className="mh-input mh-term__box"
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            step={1}
            value={draft ?? (value ? String(value.value) : '')}
            onChange={(e) => type(e.target.value)}
            onBlur={() => setDraft(null)}
            aria-labelledby={id}
            aria-describedby={noteId}
          />
          <div className="mh-term__units" role="radiogroup" aria-label="Term stated in">
            {TERM_UNITS.map((u) => (
              <button
                type="button"
                key={u.value}
                role="radio"
                aria-checked={active === u.value}
                className={
                  'mh-term__unit' + (active === u.value ? ' mh-term__unit--on' : '')
                }
                onClick={() => pickUnit(u.value)}
              >
                {u.label}
              </button>
            ))}
          </div>
        </div>

        <input
          className="mh-term__slider"
          type="range"
          min={min}
          max={max}
          step={1}
          /* Unset, the thumb rests at the floor of the range; the muted styling and
             the note below are what say it is not yet an answer. */
          value={value ? value.value : min}
          onChange={(e) => set(Number(e.target.value))}
          aria-labelledby={id}
          aria-describedby={noteId}
          aria-valuetext={
            value ? formatTerm(value) : `Not set. Statutory minimum ${min} ${active}.`
          }
        />

        <p className="mh-term__scale" aria-hidden="true">
          <span>{formatTerm({ value: min, unit: active })}</span>
          <span>{formatTerm({ value: max, unit: active })}</span>
        </p>

        <p className="mh-term__note" id={noteId}>
          {value ? (
            <strong>{formatTerm(value)}</strong>
          ) : (
            <span className="mh-muted">
              Not set — drag the slider or type the term the order states.
            </span>
          )}
        </p>
      </div>
    </>
  )
}
