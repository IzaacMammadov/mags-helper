import { dayInWords, lastCourtDay } from '../courtDays'
import { lastHeading, headed, type CommittalHeading } from '../committal'
import ResultBox, { type ResultAction } from './ResultBox'
import { Cited } from './BailQuestions'
import { LAW, type Cite, type Outcome } from '../bailLaw'
import type { ConditionLine } from '../bailConditions'

/** A condition of bail, as a bullet. */
function condition(line: ConditionLine): ResultAction {
  return {
    key: `condition-${line.key}`,
    action: (
      <>
        <strong>Bail Condition</strong> — {line.text}
        {line.cite && (
          <>
            , under <Cited cite={line.cite} />
          </>
        )}
        .
      </>
    ),
  }
}

/** The provision which keeps bail from being granted, where the law decides it and not the court. */
function barredBy(outcome: Outcome): Cite | null {
  switch (outcome.kind) {
    case 'murder':
      return LAW.caja115
    case 'treason':
      return LAW.mca41
    case 'excluded':
      return LAW.cjpoa25
    case 'mustRefuse':
      return outcome.ground.cite
    default:
      return null
  }
}

/** The bail decision, stated as what the court has decided and nothing else. Why it was open to
 * the court, the grounds found and what the Act has it do about them are not for the result: the
 * first two are said where they are decided, and the last in the pronouncement. */
export default function BailResult({
  outcome,
  exceptional,
  conditions,
  only,
  lead,
}: {
  outcome: Outcome
  /** Granted for exceptional circumstances under section 25. */
  exceptional: boolean
  /** The conditions as they stand; empty for unconditional bail. */
  conditions: ConditionLine[]
  /** The charges it is for, where the Defendant is held from today for the others. */
  only: string | null
  /** What the court has already decided, which bail completes — a committal, an
   * adjournment. This is the last box on the page, so it states the whole of what
   * the court does: that decision first, then bail. */
  lead?: CommittalHeading & { actions: ResultAction[] }
}) {
  const granted = outcome.kind === 'bail'
  const conditional = granted && conditions.length > 0
  const barred = barredBy(outcome)
  const actions: ResultAction[] = [
    {
      key: 'decision',
      action: granted ? (
        <>
          Defendant granted <strong>{conditional ? 'Conditional Bail' : 'Unconditional Bail'}</strong>
          {only && ` for ${only}`}
          {exceptional && (
            <>
              {' '}
              due to exceptional circumstances under <Cited cite={LAW.cjpoa25} />
            </>
          )}
          .
        </>
      ) : (
        <>
          Defendant <strong>Remanded into Custody</strong>
          {only && ` for ${only}`}
          {barred && (
            <>
              {' '}
              as per <Cited cite={barred} />
            </>
          )}
          {outcome.kind === 'murder' &&
            `, to be brought before a judge of the Crown Court by the end of ${dayInWords(lastCourtDay(2))}`}
          .
        </>
      ),
    },
    ...(granted ? conditions.map(condition) : []),
  ]
  // With something before it, the heading says both: what was decided, and how the
  // Defendant leaves court.
  const how = !granted
    ? 'remanded into custody'
    : conditional
      ? 'granted conditional bail'
      : 'granted unconditional bail'
  return (
    <ResultBox
      id="bail-result"
      title={lead ? headed(lastHeading(lead), `with the Defendant ${how}`) : `Defendant ${how}`}
      actions={[...(lead?.actions ?? []), ...actions]}
    />
  )
}
