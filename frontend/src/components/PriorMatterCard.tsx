import type { Category } from '../category'
import OffenceHead from './OffenceHead'
import OffenceInformation from './OffenceInformation'
import Categorisation from './Categorisation'
import type { OutcomeFields } from '../seriousness'
import type { Offence } from '../types'

/** The offence a prior order was imposed for, presented as the charges are: the
 * same card head and badges and, where this court can sentence it afresh, the guideline
 * assessment, exactly as a charge gets one. What is asked of the order itself comes once, under all
 * of its offences.
 *
 * Shared by every kind of order so they cannot drift apart. */
export default function PriorMatterCard({
  id,
  offence,
  badge,
  removeLabel,
  onRemove,
  onOffence,
  breachGuideline,
  notices,
  assess,
  onOutcome,
  collapseSignal = 0,
}: {
  /** A DOM id for the card, where something elsewhere on the page points at it. Its
   * assessment takes its own from it. */
  id?: string
  offence: Offence
  badge: string
  removeLabel: string
  onRemove: () => void
  /** Given the offence again where which guideline applies to it is said, or has changed. */
  onOffence?: (offence: Offence) => void
  /** The guideline for breaching this kind of order, where there is one — shown
   * beside the original offence's own guideline. */
  breachGuideline?: { label: string; href: string }
  /** Anything to be said of the offence on its card. */
  notices?: React.ReactNode
  /** This court can sentence the offence, so the assessment is offered. */
  assess: boolean
  onOutcome?: (fields: OutcomeFields | null, pending: boolean, categories: Category[]) => void
  collapseSignal?: number
}) {
  return (
    <li className="mh-card mh-cd__entry" id={id}>
      <OffenceHead
        offence={offence}
        badge={badge}
        /* Not one of the offences being sentenced — the one the prior order was made
           for. Said on every prior matter, so none of the three can read as a charge. */
        titleNote="Original Offence"
        heading="h3"
        guideline
        /* Named for what it is, since a breach guideline can sit beside it. */
        guidelineLabel="View sentencing guideline for original offence"
        extraGuideline={breachGuideline}
        onRemove={onRemove}
        removeLabel={removeLabel}
      />

      <OffenceInformation
        offence={offence}
        collapseSignal={collapseSignal}
      />

      {notices}

      {assess && id && (
        <Categorisation
          card={id}
          offence={offence}
          onOffence={onOffence}
          onOutcome={onOutcome}
          collapseSignal={collapseSignal}
        />
      )}
    </li>
  )
}
