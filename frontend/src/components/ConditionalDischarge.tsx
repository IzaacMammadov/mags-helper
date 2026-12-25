import type { Category } from '../category'
import { Adds } from './Icons'
import { useState } from 'react'
import AddOffence from './AddOffence'
import BreachCard from './BreachCard'
import ConditionalDischargeDetails from './ConditionalDischargeDetails'
import PriorMatterSection from './PriorMatterSection'
import ResentenceNotice from './ResentenceNotice'
import { SavedScope } from '../saved'
import { canResentence, dischargesOf, type CdCourt, type CdEntry } from '../breaches'
import { orderImpossible, type CrownFooting } from '../orders'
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
  onOffence,
  onCourt,
  onOutcome,
  footing,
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
  /** Which guideline applies to one of them has been said, or has changed. */
  onOffence?: (id: number, offence: Offence) => void
  onCourt: (discharge: number, court: CdCourt) => void
  /** Reports a re-sentenced offence's outcome, as a charge reports its own. */
  onOutcome?: (id: number, fields: OutcomeFields | null, pending: boolean, categories: Category[]) => void
  /** What the case says of a committal, where the Crown Court made a discharge. */
  footing: CrownFooting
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
      question="Has the Defendant been sentenced previously to a Conditional Discharge, and were any of the above offences committed during the period of that Conditional Discharge?"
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
              <Adds>Add another Conditional Discharge</Adds>
            </button>
          </div>
        ))
      }
    >
      {discharges.map((d, i) => {
        // Nothing is asked of a discharge while an offence is there that it cannot have been made for.
        const asked = convicted && !d.entries.some((e) => orderImpossible('cd', e.offence))
        return (
        <div className="mh-cd__order" key={d.id}>
          {several && <h4 className="mh-cd__ordertitle">Conditional Discharge {i + 1}</h4>}
          {asked && canResentence(d.entries[0]) && (
            <ResentenceNotice order="Conditional Discharge" offences={d.entries.map((e) => e.offence)} />
          )}
          <ul className="mh-cd__list">
            {d.entries.map((entry) => (
              <BreachCard
                key={entry.id}
                entry={entry}
                convicted={asked}
                label={d.label}
                onRemove={() => onRemove(entry.id)}
                onOffence={(offence) => onOffence?.(entry.id, offence)}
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
          {asked && (
          <SavedScope name={`cd-details-${d.id}`}>
            <ConditionalDischargeDetails
              id={d.id}
              entries={d.entries}
              onCourt={(court) => onCourt(d.id, court)}
              footing={footing}
              collapseSignal={collapseSignal}
            />
          </SavedScope>
          )}
        </div>
        )
      })}
    </PriorMatterSection>
  )
}
