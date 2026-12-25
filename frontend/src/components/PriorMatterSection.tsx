import AddOffence from './AddOffence'
import type { Offence } from '../types'

/** A prior order the charges were committed during — a suspended sentence order, a
 * community order, a conditional discharge. Each asks the same way: one question,
 * then the offences that order was imposed for, then the search to add one more, then the
 * order's own details.
 *
 * Rules off from the sections either side rather than boxing its contents in, so
 * the cards inside stay level with the charges. */
export default function PriorMatterSection({
  idPrefix,
  title,
  question,
  searchLabel,
  active,
  onActive,
  onAdd,
  children,
  after,
}: {
  /** Base for this section's DOM ids, e.g. "cd" / "co". */
  idPrefix: string
  title: string
  question: string
  /** Left out where the matters added carry the search themselves, there being several orders to
   * add an offence to. */
  searchLabel?: string
  /** Answer to the question: null until the user says. */
  active: boolean | null
  onActive: (value: boolean) => void
  onAdd: (offence: Offence) => void
  /** The matters added so far, rendered between the question and the add form. */
  children?: React.ReactNode
  /** What is asked of the order as a whole, rendered below the add form: it follows
   * every offence the order was imposed for, including one not yet added, so the
   * place to add another stays with the offences rather than beneath the details. */
  after?: React.ReactNode
}) {
  const titleId = `${idPrefix}-title`
  const questionId = `${idPrefix}-question`

  return (
    <div className="mh-prior" role="group" aria-labelledby={titleId}>
      <div className="mh-ask">
      <h3 className="mh-label" id={titleId}>
        {title}
      </h3>
      <p className="mh-hint" id={questionId}>
        {question}
      </p>

      <div className="mh-yn" role="radiogroup" aria-labelledby={questionId}>
        {[
          { label: 'Yes', value: true },
          { label: 'No', value: false },
        ].map((o) => (
          <button
            type="button"
            key={o.label}
            role="radio"
            aria-checked={active === o.value}
            className={'mh-yn__btn' + (active === o.value ? ' mh-yn__btn--on' : '')}
            onClick={() => onActive(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
      </div>

      {active === true && (
        <>
          {children}

          {/* Below what has been added, as the charge search is below the charges. */}
          {searchLabel && <AddOffence id={`${idPrefix}-offence`} label={searchLabel} onAdd={onAdd} />}

          {after}
        </>
      )}
    </div>
  )
}
