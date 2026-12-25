import Step from './Step'
import type { CoLeft } from '../community'
import { TOTALITY } from '../guidance'
import { bySeriousness, type OutcomeFields } from '../seriousness'

/** A matter before the court that can attract no separate penalty: a charge, or what a community order
 * or a conditional discharge they were committed during was imposed for. A suspended sentence order
 * cannot: it has to be dealt with in one of the ways the Act gives. */
export interface NspItem {
  /** Unique across kinds, e.g. "charge-3" / "cd-1". */
  key: string
  /** e.g. "Charge 2 — Theft from a shop" / "Conviction during CO" / "Conviction
   * during CD". */
  label: string
  /** The lines shown under the label (outcome fields, or breach details). */
  fields: [string, string][]
  /** Resolved outcome used for ordering; empty for a breach, which has none. */
  outcome: OutcomeFields
  /** The prior order that was imposed for it, where one was. */
  order?: 'co' | 'cd'
}

/** The DOM id of the question what becomes of the community order. */
export const CO_LEFT_CHOICE = 'nsp-co'

const CO_LEFT: { value: CoLeft; label: string }[] = [
  { value: 'revoke', label: 'Revoke Community Order' },
  { value: 'leave', label: 'Leave Community Order running' },
]

/** What becomes of a community order which takes no separate penalty, chosen wherever one does. In the
 * orange of the page's notices for as long as it is still to be chosen. */
export function CoLeftChoice({ value, onChange }: { value: CoLeft | null; onChange: (value: CoLeft) => void }) {
  return (
    <div className={'mh-notice mh-coleft' + (value ? ' mh-coleft--made' : '')}>
      <p className="mh-notice__title" id={CO_LEFT_CHOICE}>
        {value === null && <span aria-hidden="true">⚠</span>}
        <span>Do you revoke the Community Order or leave it running?</span>
      </p>
      <div className="mh-yn mh-yn--wrap" role="radiogroup" aria-labelledby={CO_LEFT_CHOICE}>
        {CO_LEFT.map((o) => (
          <button
            type="button"
            key={o.value}
            role="radio"
            aria-checked={value === o.value}
            className={'mh-yn__btn' + (value === o.value ? ' mh-yn__btn--on' : '')}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Mark any of the matters before the court as attracting no separate penalty.
 * Listed most serious first, by resolved starting point.
 *
 * A step of the page like any other, asked before the sentence for each offence:
 * which offences are sentenced at all comes before how each of them is. */
export default function NoSeparatePenalty({
  items,
  committing,
  selected,
  onToggle,
  onClear,
  error,
  coLeft,
  onCoLeft,
}: {
  items: NspItem[]
  /** The case is going to the Crown Court. */
  committing: boolean
  /** Keys marked no separate penalty. */
  selected: string[]
  onToggle: (key: string) => void
  onClear: () => void
  /** Set when the last tick was refused (e.g. it would leave nothing to sentence). */
  error?: string | null
  /** What becomes of the community order, where all of it is marked. */
  coLeft: CoLeft | null
  onCoLeft: (value: CoLeft) => void
}) {
  const ordered = [...items].sort(bySeriousness((i) => i.outcome))
  // A community order is one order however many offences it was imposed for. With any of them sentenced
  // it has come to an end, so there is a choice only where every one of them is marked. It is made once,
  // on the last of them.
  const co = ordered.filter((i) => i.order === 'co')
  const wholeCo = co.every((i) => selected.includes(i.key))
  const choiceAt = wholeCo ? co.at(-1)?.key : undefined
  /** What a tick comes to. A discharge is an order for one offence, so each has its own. */
  const comesTo = (order: NspItem['order']) =>
    order === 'cd'
      ? 'Leave Conditional Discharge running'
      : order === 'co' && wholeCo
        ? CO_LEFT.find((o) => o.value === coLeft)?.label
        : 'No separate penalty'

  return (
    <Step
      id="nsp"
      title="No separate penalty"
      todo={choiceAt !== undefined && coLeft === null ? 1 : 0}
      guideline={{ label: 'View overarching guideline', href: TOTALITY }}
    >
      <div className="mh-nsp">
        <div className="mh-nsp__head">
          <div className="mh-nsp__ask">
            <p>
              {!committing ? (
                <>
                  Tick any charges to receive <strong>no separate penalty</strong>.
                </>
              ) : (
                <>
                  Assuming the charges were not being committed to the Crown Court, which charges would
                  receive <strong>no separate penalty</strong>?
                </>
              )}{' '}
              Charges are displayed from most serious to least serious by starting point.
            </p>
            {items.some((i) => i.order === 'cd') && (
              <p>
                Ticking a conviction during a Conditional Discharge will lead to that Conditional Discharge
                remaining in force.
              </p>
            )}
            {co.length > 0 && (
              <p>
                Ticking a Community Order will give an option to either revoke the Community Order, or to leave
                the Community Order in force.
              </p>
            )}
          </div>
          {selected.length > 0 && (
            <button type="button" className="mh-clear" onClick={onClear}>
              Clear
            </button>
          )}
        </div>
        <div aria-live="polite">
          {error && (
            <p className="mh-nsp__error" role="alert">
              <span className="mh-nsp__errorlabel">Error:</span> {error}
            </p>
          )}
        </div>

        <div className={'mh-ga__levels' + (error ? ' mh-nsp__levels--error' : '')}>
          {ordered.map((item) => {
            const on = selected.includes(item.key)
            return (
              <div key={item.key} className={'mh-level mh-nsp__option' + (on ? ' mh-level--on' : '')}>
                {/* The whole of the row, but for the choice there can be within it. */}
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  aria-labelledby={`nsp-${item.key}-label nsp-${item.key}-fields`}
                  className={'mh-nsp__box' + (on ? ' mh-nsp__box--on' : '')}
                  onClick={() => onToggle(item.key)}
                >
                  <span aria-hidden="true">✓</span>
                </button>
                <div className="mh-nsp__text">
                  <div className="mh-nsp__row">
                    <span className="mh-level__label" id={`nsp-${item.key}-label`}>
                      {item.label}
                    </span>
                    {on && item.key !== choiceAt && comesTo(item.order) && (
                      <span className="mh-tag mh-tag--grey">{comesTo(item.order)}</span>
                    )}
                  </div>
                  {/* Starting point, range and any disqualification / points —
                      or, for a breach, the conditional discharge's details. */}
                  <div className="mh-nsp__fields" id={`nsp-${item.key}-fields`}>
                    {item.fields.map(([key, value]) => (
                      <span className="mh-nsp__field" key={key}>
                        <span className="mh-nsp__fieldkey">{key}:</span> {value}
                      </span>
                    ))}
                  </div>
                  {on && item.key === choiceAt && <CoLeftChoice value={coLeft} onChange={onCoLeft} />}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </Step>
  )
}
