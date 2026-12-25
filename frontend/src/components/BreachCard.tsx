import type { Category } from '../category'
import ImpossibleOffence from './ImpossibleOffence'
import PriorMatterCard from './PriorMatterCard'
import { SavedScope } from '../saved'
import { canResentence, type CdEntry } from '../breaches'
import { cdTarget } from '../missing'
import type { OutcomeFields } from '../seriousness'
import type { Offence } from '../types'

/** One offence the conditional discharge was imposed for, assessed as a charge is where this
 * court may re-sentence it.
 *
 * It asks nothing of the discharge itself: which court imposed it is asked once, below all of its
 * offences. */
export default function BreachCard({
  entry,
  convicted,
  label,
  onRemove,
  onOffence,
  onOutcome,
  collapseSignal = 0,
}: {
  entry: CdEntry
  /** The Defendant has been convicted here, without which it is not this court's to re-sentence. */
  convicted: boolean
  /** How its discharge is named. */
  label: string
  onRemove: () => void
  onOffence?: (offence: Offence) => void
  onOutcome?: (fields: OutcomeFields | null, pending: boolean, categories: Category[]) => void
  collapseSignal?: number
}) {
  return (
    /* Its own corner of the saved case, so its answers are kept apart from every
       other card's. */
    <SavedScope name={`cd-${entry.id}`}>
      <PriorMatterCard
        id={cdTarget(entry.id)}
        offence={entry.offence}
        badge={label}
        removeLabel={`Remove ${label}`}
        onRemove={onRemove}
        onOffence={onOffence}
        notices={<ImpossibleOffence kind="cd" id={entry.id} offence={entry.offence} />}
        assess={convicted && canResentence(entry)}
        onOutcome={onOutcome}
        collapseSignal={collapseSignal}
      />
    </SavedScope>
  )
}
