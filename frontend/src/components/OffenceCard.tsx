import type { Category } from '../category'
import type { Offence } from '../types'
import OffenceHead from './OffenceHead'
import OffenceInformation from './OffenceInformation'
import Categorisation from './Categorisation'
import { ImpossibleBox } from './ImpossibleOffence'
import { ONLY_THERE, RECORD_QUESTIONS, type RecordQuestion } from '../minimum'
import { notAnOffence } from '../missing'
import { LAW } from '../sentencingLaw'
import Law from './Law'
import { YesNo } from './Section'

export default function OffenceCard({
  id,
  offence,
  chargeNumber,
  badge,
  heading,
  onRemove,
  onOffence,
  onOutcome,
  noSeparatePenalty = false,
  record,
  related,
  forSentence = true,
  impossibleId,
  collapseSignal = 0,
}: {
  /** A DOM id for the card, where something elsewhere on the page points at it. */
  id?: string
  offence: Offence
  chargeNumber?: number
  /** Overrides the badge, for a card that is not one of the charges. */
  badge?: string
  /** Title level, so the card fits the surrounding document outline. */
  heading?: 'h2' | 'h3'
  onRemove?: () => void
  /** Given the offence again where which guideline applies to it is said, or has changed. */
  onOffence?: (offence: Offence) => void
  /** Reports this charge's resolved starting point / range (or null), and whether
   * it still has a question waiting to be answered. */
  onOutcome?: (fields: [string, string][] | null, pending: boolean, categories: Category[]) => void
  /** The bench is sentencing on another charge instead of this one. */
  noSeparatePenalty?: boolean
  /** What is asked of the Defendant's record, where a minimum sentence turns on it: those reached. */
  record?: {
    question: RecordQuestion
    id: string
    value: boolean | null
    onChange: (value: boolean) => void
  }[]
  /** Whether it is related to a charge sent for trial, and so goes with it, asked where it could be:
   * which, the answer, and where it is given. Then whether there is already a conviction for it. */
  related?: {
    id: string
    to: string
    value: boolean | null
    onChange: (value: boolean) => void
    pleaded: { id: string; value: boolean | null; onChange: (value: boolean) => void }
  }
  /** It is to be sentenced, and so categorised: not where it is sent for trial, nor until that is
   * settled. */
  forSentence?: boolean
  /** The DOM id of the box which says it cannot be a charge, where it cannot. */
  impossibleId: string
  /** Bumped when the bench moves past the charges; folds this card's panels away. */
  collapseSignal?: number
}) {
  const isBlocked = offence.blocked.toUpperCase() === 'Y'
  // A charge this court cannot sentence at all, whatever else is before it. Every
  // card here is a charge — the offences prior orders were made for have their own —
  // so there is no need to ask which this is.
  const indictableOnly = offence.classification?.kind === 'indictable'
  // Triable either way but for the record, which is then why.
  const least = offence.limits?.least
  const onlyThere = indictableOnly && least && least in ONLY_THERE ? ONLY_THERE[least as keyof typeof ONLY_THERE] : null

  // Asked of the record before the offence is categorised, but of the weapon after, since it turns on what that was.
  const asked = record && record.length > 0 && (
    <div className="mh-ga mh-card__related">
      {record.map(({ question, ...rest }) => (
        <YesNo key={question} label={RECORD_QUESTIONS[question].ask} {...rest} />
      ))}
    </div>
  )

  return (
    <div className="mh-card" id={id}>
      <OffenceHead
        offence={offence}
        badge={badge ?? (chargeNumber != null ? `Charge ${chargeNumber}` : undefined)}
        heading={heading}
        tag={noSeparatePenalty ? 'No separate penalty' : undefined}
        guideline
        onRemove={onRemove}
        removeLabel={`Remove ${offence.code} ${offence.title}`}
      />

      {isBlocked && (
        <div className="mh-card__warning" role="alert">
          <span aria-hidden="true">⚠</span>
          <span>This code is marked as blocked for use.</span>
        </div>
      )}

      {notAnOffence(offence) && (
        <ImpossibleBox id={impossibleId}>This is not an offence, and cannot be sentenced as a charge!</ImpossibleBox>
      )}

      {/* In the prior matters' idiom — a bold statement, then the guidance — since
          it is the same kind of thing: something this court has no power to do. */}
      {indictableOnly && (
        <div className="mh-notice mh-cd__stop mh-card__notice" role="alert">
          <p className="mh-notice__title">
            <span aria-hidden="true">⚠</span>
            <span>
              {onlyThere ? (
                <>
                  Under <Law href={onlyThere.law.href}>{onlyThere.law.text}</Law>, this offence can only be tried
                  in the Crown Court, because {onlyThere.why}.
                </>
              ) : (
                'Magistrates’ Courts cannot try or sentence indictable-only offences!'
              )}
            </span>
          </p>
          <p>
            {!onlyThere && 'This offence can only be tried and sentenced in the Crown Court. '}You must send
            the Defendant there for trial under{' '}
            <Law href={LAW.cda51.href}>{LAW.cda51.text}</Law>
            .
          </p>
          <p>
            You must also send any related offence with it, unless it is a summary offence which is neither
            imprisonable nor one for which the Defendant can be disqualified from driving. If the Defendant
            pleaded guilty to a related either-way offence at an earlier hearing, you should instead commit
            it for sentence under <Law href={LAW.s18.href}>{LAW.s18.text}</Law>.
          </p>
          <p>
            You cannot commit an unrelated offence because of this one. You should sentence it yourself or,
            if your powers are insufficient for an either-way offence, commit it under{' '}
            <Law href={LAW.s14.href}>{LAW.s14.text}</Law>, with everything else alongside it under{' '}
            <Law href={LAW.s20of2.href}>{LAW.s20of2.text}</Law>.
          </p>
        </div>
      )}

      <OffenceInformation
        offence={offence}
        collapseSignal={collapseSignal}
      />

      {least !== 'firearm' && asked}

      {related && (
        <div className="mh-ga mh-card__related">
          <YesNo
            id={related.id}
            label={`Is this offence related to ${related.to}?`}
            hint={
              <>
                Under <Law href={LAW.cda51E.href}>{LAW.cda51E.text}</Law>, it is related if{' '}
                {offence.classification?.kind === 'either_way'
                  ? 'the two could be tried together'
                  : 'both arise out of the same or connected circumstances'}
                .
              </>
            }
            value={related.value}
            onChange={related.onChange}
          />
          {related.value === true && (
            <YesNo
              id={related.pleaded.id}
              label="Did the Defendant plead guilty to this offence at an earlier hearing?"
              value={related.pleaded.value}
              onChange={related.pleaded.onChange}
            />
          )}
        </div>
      )}

      {forSentence && id && !notAnOffence(offence) && (
        <Categorisation
          card={id}
          offence={offence}
          onOffence={onOffence}
          onOutcome={onOutcome}
          collapseSignal={collapseSignal}
        />
      )}

      {least === 'firearm' && asked}
    </div>
  )
}
