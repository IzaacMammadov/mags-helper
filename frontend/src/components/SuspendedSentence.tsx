import PriorMatterSection from './PriorMatterSection'
import SuspendedSentenceCard from './SuspendedSentenceCard'
import SuspendedSentenceDetails from './SuspendedSentenceDetails'
import { SavedScope } from '../saved'
import { ssoImpossible, type SsoCourt, type SsoEntry, type SsoTerm } from '../sso'
import type { Offence } from '../types'

/** Records the suspended sentence order whose operational period the charges fall
 * in — committing a further offence during that period breaches the order.
 *
 * One order, not a list of them: a defendant is not before this court on more than
 * one suspended sentence order at a time. But an order can have been made for
 * several offences, each given a suspended sentence of its own, concurrent with or
 * consecutive to the others. So the section takes as many offences as the order was
 * made for, each on a card of its own.
 *
 * What is asked of the order — its court, the term for each offence, how the terms
 * run — comes once, below all of the offences and the search for another, since it
 * belongs to none of them more than another. */
export default function SuspendedSentence({
  entries,
  convicted,
  active,
  onActive,
  onAdd,
  onRemove,
  onCourt,
  onTerm,
  onMove,
  collapseSignal = 0,
}: {
  /** The offences the order was imposed for, as entered so far. */
  entries: SsoEntry[]
  /** The Defendant has been convicted here, without which nothing is asked of the order itself. */
  convicted: boolean
  /** Answer to the question: null until the user says. */
  active: boolean | null
  onActive: (value: boolean) => void
  onAdd: (offence: Offence) => void
  onRemove: (id: number) => void
  /** The order's court, which is every offence's. */
  onCourt: (court: SsoCourt) => void
  onTerm: (id: number, term: SsoTerm) => void
  /** Puts one offence's sentence in a run that is there, or in one of its own. */
  onMove: (id: number, to: number | 'own') => void
  /** Bumped when the bench moves past this section. */
  collapseSignal?: number
}) {
  const holdsOne = entries.length > 0
  return (
    <PriorMatterSection
      idPrefix="sso"
      title="Conviction during Suspended Sentence Order"
      question="Has the defendant been sentenced previously to a Suspended Sentence Order, and were any of the above offences committed during the operational period of that Suspended Sentence Order?"
      /* No heading over the search: its own label says what is being added, and a
         heading would only say it twice. */
      searchLabel={
        holdsOne
          ? 'Add another offence the Suspended Sentence Order was imposed for'
          : 'Add original offence the Suspended Sentence Order was imposed for'
      }
      active={active}
      onActive={onActive}
      onAdd={onAdd}
      /* Below the search for another offence, so that sits with the offences and the
         order's own details close the section. Not asked while an offence is there that
         the order cannot have been made for. */
      after={
        holdsOne && convicted && !entries.some(ssoImpossible) && (
          <SavedScope name="sso-details">
            <SuspendedSentenceDetails
              entries={entries}
              onCourt={onCourt}
              onTerm={onTerm}
              onMove={onMove}
              collapseSignal={collapseSignal}
            />
          </SavedScope>
        )
      }
    >
      {holdsOne && (
        <ul className="mh-cd__list">
          {entries.map((entry) => (
            <SuspendedSentenceCard
              key={entry.id}
              entry={entry}
              onRemove={() => onRemove(entry.id)}
              collapseSignal={collapseSignal}
            />
          ))}
        </ul>
      )}
    </PriorMatterSection>
  )
}
