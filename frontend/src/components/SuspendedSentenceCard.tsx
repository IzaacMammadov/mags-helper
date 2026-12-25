import PriorMatterCard from './PriorMatterCard'
import { SavedScope } from '../saved'
import {
  ssoImpossible,
  ssoImpossibleTarget,
  SSO_BREACH_GUIDELINE,
  SSO_LABEL,
  type SsoEntry,
} from '../sso'

/** One offence the suspended sentence order was imposed for.
 *
 * It asks nothing itself: the court, the terms and how they run are the order's, and
 * are asked once below all of its offences. */
export default function SuspendedSentenceCard({
  entry,
  onRemove,
  collapseSignal = 0,
}: {
  entry: SsoEntry
  onRemove: () => void
  collapseSignal?: number
}) {
  return (
    /* Its own corner of the saved case, so its answers are kept apart from every
       other card's. */
    <SavedScope name={`sso-${entry.id}`}>
      <PriorMatterCard
        offence={entry.offence}
        badge={SSO_LABEL}
        /* Named from the same constant as the badge, so the two cannot drift — and
           with the add form withdrawn once this order is recorded, Remove is the way
           back to an empty section. */
        removeLabel={`Remove ${SSO_LABEL}`}
        onRemove={onRemove}
        breachGuideline={{
          label: 'View sentencing guideline for breach of SSO',
          href: SSO_BREACH_GUIDELINE,
        }}
        // The suspended term is the sentence at stake, so there is no guideline
        // assessment to make.
        assess={false}
        collapseSignal={collapseSignal}
        notices={
          ssoImpossible(entry) && (
            <div className="mh-card__warning" id={ssoImpossibleTarget(entry.id)} role="alert">
              <span aria-hidden="true">⚠</span>
              <span>A Suspended Sentence Order cannot have been imposed for a non-imprisonable offence!</span>
            </div>
          )
        }
      />
    </SavedScope>
  )
}
