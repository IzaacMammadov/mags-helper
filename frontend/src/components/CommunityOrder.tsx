import type { Category } from '../category'
import CommunityOrderCard from './CommunityOrderCard'
import CommunityOrderDetails from './CommunityOrderDetails'
import PriorMatterSection from './PriorMatterSection'
import ResentenceNotice from './ResentenceNotice'
import { SavedScope } from '../saved'
import { canRevoke, type CoCourt, type CoEntry } from '../community'
import type { OutcomeFields } from '../seriousness'
import type { Offence } from '../types'

/** Records the community order still in force when the charges were committed. A
 * further offence is not a breach of the order, so nothing here is a breach.
 *
 * One order, taking as many offences as it was imposed for, each on a card of its own. What is
 * asked of the order comes once, below all of them, as the suspended sentence order's does. */
export default function CommunityOrder({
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
  /** The offences the order was imposed for, as entered so far. */
  entries: CoEntry[]
  /** The Defendant has been convicted here, without which nothing is asked of the order itself. */
  convicted: boolean
  /** Answer to the question: null until the user says. */
  active: boolean | null
  onActive: (value: boolean) => void
  onAdd: (offence: Offence) => void
  onRemove: (id: number) => void
  onCourt: (court: CoCourt) => void
  /** Reports a re-sentenced offence's outcome, as a charge reports its own. */
  onOutcome?: (id: number, fields: OutcomeFields | null, pending: boolean, categories: Category[]) => void
  /** Bumped when the bench moves past this section. */
  collapseSignal?: number
}) {
  const holdsOne = entries.length > 0
  return (
    <PriorMatterSection
      idPrefix="co"
      title="Conviction during Community Order"
      question="Has the defendant been sentenced previously to a Community Order, and is that Community Order currently in force?"
      searchLabel={
        holdsOne
          ? 'Add another offence the Community Order was imposed for'
          : 'Add original offence the Community Order was imposed for'
      }
      active={active}
      onActive={onActive}
      onAdd={onAdd}
      after={
        holdsOne && convicted && (
          <SavedScope name="co-details">
            <CommunityOrderDetails entries={entries} onCourt={onCourt} collapseSignal={collapseSignal} />
          </SavedScope>
        )
      }
    >
      {holdsOne && convicted && canRevoke(entries[0]) && (
        <ResentenceNotice order="Community Order" offences={entries.map((e) => e.offence)} />
      )}
      {holdsOne && (
        <ul className="mh-cd__list">
          {entries.map((entry) => (
            <CommunityOrderCard
              key={entry.id}
              entry={entry}
              convicted={convicted}
              onRemove={() => onRemove(entry.id)}
              onOutcome={(fields, pending, categories) => onOutcome?.(entry.id, fields, pending, categories)}
              collapseSignal={collapseSignal}
            />
          ))}
        </ul>
      )}
    </PriorMatterSection>
  )
}
