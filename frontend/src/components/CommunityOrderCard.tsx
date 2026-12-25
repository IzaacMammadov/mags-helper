import type { Category } from '../category'
import PriorMatterCard from './PriorMatterCard'
import { canRevoke, CO_BREACH_GUIDELINE, CO_LABEL, type CoEntry } from '../community'
import { coTarget } from '../missing'
import { SavedScope } from '../saved'
import type { OutcomeFields } from '../seriousness'

/** One offence the community order was imposed for, assessed as a charge is where this court can
 * revoke and re-sentence the order.
 *
 * It asks nothing of the order itself: which court imposed it is asked once, below all of its
 * offences. */
export default function CommunityOrderCard({
  entry,
  convicted,
  onRemove,
  onOutcome,
  collapseSignal = 0,
}: {
  entry: CoEntry
  /** The Defendant has been convicted here, without which it is not this court's to re-sentence. */
  convicted: boolean
  onRemove: () => void
  onOutcome?: (fields: OutcomeFields | null, pending: boolean, categories: Category[]) => void
  collapseSignal?: number
}) {
  return (
    /* Its own corner of the saved case, so its answers are kept apart from every
       other card's. */
    <SavedScope name={`co-${entry.id}`}>
      <PriorMatterCard
        id={coTarget(entry.id)}
        offence={entry.offence}
        badge={CO_LABEL}
        removeLabel={`Remove ${CO_LABEL}`}
        onRemove={onRemove}
        breachGuideline={{
          label: 'View sentencing guideline for breach of CO',
          href: CO_BREACH_GUIDELINE,
        }}
        assess={convicted && canRevoke(entry)}
        onOutcome={onOutcome}
        collapseSignal={collapseSignal}
      />
    </SavedScope>
  )
}
