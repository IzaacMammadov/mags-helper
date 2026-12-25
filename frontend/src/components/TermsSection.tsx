import Law from './Law'
import Section, { Options } from './Section'
import TermArrangement from './TermArrangement'
import { moveTerm, placeAll, totalOf, type CaseAssessment, type CustodyAnswers } from '../caseSentence'
import { TOTALITY } from '../guidance'
import { formatMonths } from '../sentence'
import { AGGREGATE_MONTHS, LAW } from '../sentencingLaw'
import { termDays } from '../sso'

/** The most a Magistrates' Court can impose in any case, in days. */
const fullPowers = () => termDays({ value: AGGREGATE_MONTHS.eitherWay, unit: 'months' }) + 0.5

export const TERMS_ID = 'sentence-terms'
export const TERMS_QUESTION = 'terms-served'

/** How the custodial terms run against one another: said for them all, then dragged together to
 * be served at the same time, or apart to be served one after another. Straight after the sentences themselves, since
 * terms one after another can come to more than a Magistrates' Court can impose, and so
 * settle where the case goes. */
export default function TermsSection({
  assessment,
  onChange,
  children,
}: {
  assessment: CaseAssessment
  onChange: (patch: Partial<CustodyAnswers>) => void
  /** What follows from it. */
  children?: React.ReactNode
}) {
  const { terms, runs, served } = assessment
  const months = Math.round(assessment.aggregateDays / 30.4375)
  const limit = months > 0 ? formatMonths(months) : `${Math.round(assessment.aggregateDays)} days`
  return (
    <Section
      id={TERMS_ID}
      title="Concurrent and consecutive terms"
      guideline={{ label: 'View overarching guideline', href: TOTALITY }}
    >
      {/* Two ways of saying one thing: all of them at a press, or each by where it is dragged. All of
          them is every term there is, an activated suspended sentence with the rest. What is lit is read
          off the arrangement, so with any one of them placed otherwise neither is. */}
      <Options
        id={TERMS_QUESTION}
        label="How are the sentences to be served?"
        options={[
          { value: 'concurrent', label: 'All concurrently' },
          { value: 'consecutive', label: 'All consecutively' },
        ]}
        value={served === 'mixed' ? null : served}
        onChange={(next) => {
          if (next !== served) onChange({ placed: placeAll(terms, next) })
        }}
      />
      <p className="mh-hint mh-sec__after">Or drag and drop the charges to indicate.</p>
      <TermArrangement
        runs={runs}
        unsaid={served === null}
        onMove={(key, to) => onChange({ placed: moveTerm(terms, assessment.placed, key, to) })}
        total={
          <>
            <strong>Total: {totalOf(runs)}</strong>
            {assessment.totalDays !== assessment.newDays && assessment.newDays > 0 && (
              <> ({totalOf(assessment.newRuns)} for the new offences)</>
            )}
          </>
        }
      />
      {/* Over 12 months speaks for itself where what follows says so. This is for a total which looks
          to be within the powers, and which only the rule for consecutive terms puts beyond them. */}
      {assessment.overAggregate && (assessment.newDays <= fullPowers() || !children) && (
        <div className="mh-notice mh-cd__stop" role="alert">
          <p className="mh-notice__title">
            <span aria-hidden="true">⚠</span>
            <span>
              Run consecutively, the new sentences come to {totalOf(assessment.newRuns)} — more
              than the {limit} a Magistrates’ Court can impose in all.
            </span>
          </p>
          <p>
            Under <Law href={LAW.mca133.href}>{LAW.mca133.text}</Law>, consecutive terms may not in
            aggregate exceed the longest term that could be imposed for any one of the offences — or {AGGREGATE_MONTHS.eitherWay}{' '}
            months where two or more of them are triable either way.
            {/* Where the case can go to the Crown Court, that is what follows. */}
            {!assessment.canCommit && ' Make terms concurrent, or reduce them.'}
          </p>
        </div>
      )}
      {children}
    </Section>
  )
}
