import type { Category } from '../category'
import { useState } from 'react'
import AddOffence from './AddOffence'
import BreachCard from './BreachCard'
import ConditionalDischargeDetails from './ConditionalDischargeDetails'
import PriorMatterSection from './PriorMatterSection'
import ResentenceNotice from './ResentenceNotice'
import { SavedScope } from '../saved'
import { canResentence, dischargesOf, type CdCourt, type CdEntry } from '../breaches'
import type { OutcomeFields } from '../seriousness'
import type { Offence } from '../types'

const FIRST_OFFENCE = 'Add original offence the Conditional Discharge was imposed for'

/** Records the conditional discharges the charges above were committed during, so that each can be
 * dealt with alongside them.
 *
 * There can be several, unlike the other orders. Each is set out as those are: the offences it was
 * imposed for, the search for another, then what is asked of the discharge itself. */
export default function ConditionalDischarge({
  entries,
  convicted,
  active,
  onActive,
  onAdd,
  onRemove,
  onCourt,
  onOutcome,
  collapseSignal = 0,
}: {
  /** The offences the discharges were imposed for, as entered so far. */
  entries: CdEntry[]
  /** The Defendant has been convicted here, without which nothing is asked of the order itself. */
  convicted: boolean
  /** Answer to the question: null until the user says. */
  active: boolean | null
  onActive: (value: boolean) => void
  /** Adds an offence to a discharge already there, or as the first of another. */
  onAdd: (offence: Offence, discharge?: number) => void
  onRemove: (id: number) => void
  onCourt: (discharge: number, court: CdCourt) => void
  /** Reports a re-sentenced offence's outcome, as a charge reports its own. */
  onOutcome?: (id: number, fields: OutcomeFields | null, pending: boolean, categories: Category[]) => void
  /** Bumped when the bench moves past this section. */
  collapseSignal?: number
}) {
  const discharges = dischargesOf(entries)
  const holdsOne = discharges.length > 0
  // Another is being added, and waits on its first offence.
  const [adding, setAdding] = useState(false)
  const several = discharges.length > 1 || adding

  return (
    <PriorMatterSection
      idPrefix="cd"
      title="Conviction during Conditional Discharge"
      question="Has the defendant been sentenced previously to a conditional discharge, and were any of the above offences committed during the conditional discharge period?"
      searchLabel={holdsOne ? undefined : FIRST_OFFENCE}
      active={active}
      onActive={(value) => {
        setAdding(false)
        onActive(value)
      }}
      onAdd={onAdd}
      after={
        holdsOne &&
        (adding ? (
          <div className="mh-cd__order">
            <div className="mh-cd__orderhead">
              <h4 className="mh-cd__ordertitle">Conditional Discharge {discharges.length + 1}</h4>
              <button type="button" className="mh-remove" onClick={() => setAdding(false)}>
                Remove
              </button>
            </div>
            <AddOffence
              id="cd-offence-new"
              label={FIRST_OFFENCE}
              autoFocus
              onAdd={(offence) => {
                setAdding(false)
                onAdd(offence)
              }}
            />
          </div>
        ) : (
          <div className="mh-ticks mh-ticks--compact mh-extra mh-cd__another">
            <button type="button" className="mh-tick mh-tick--bar" onClick={() => setAdding(true)}>
              <span className="mh-tick__label">+ Add another Conditional Discharge</span>
            </button>
          </div>
        ))
      }
    >
      {discharges.map((d, i) => (
        <div className="mh-cd__order" key={d.id}>
          {several && <h4 className="mh-cd__ordertitle">Conditional Discharge {i + 1}</h4>}
          {convicted && canResentence(d.entries[0]) && (
            <ResentenceNotice order="Conditional Discharge" offences={d.entries.map((e) => e.offence)} />
          )}
          <ul className="mh-cd__list">
            {d.entries.map((entry) => (
              <BreachCard
                key={entry.id}
                entry={entry}
                convicted={convicted}
                label={d.label}
                onRemove={() => onRemove(entry.id)}
                onOutcome={(fields, pending, categories) => onOutcome?.(entry.id, fields, pending, categories)}
                collapseSignal={collapseSignal}
              />
            ))}
          </ul>
          <AddOffence
            id={`cd-offence-${d.id}`}
            label="Add another offence the Conditional Discharge was imposed for"
            onAdd={(offence) => onAdd(offence, d.id)}
          />
          {convicted && (
          <SavedScope name={`cd-details-${d.id}`}>
            <ConditionalDischargeDetails
              id={d.id}
              entries={d.entries}
              onCourt={(court) => onCourt(d.id, court)}
              collapseSignal={collapseSignal}
            />
          </SavedScope>
          )}
        </div>
      ))}
    </PriorMatterSection>
  )
}
