import { listed } from '../committal'
import { ALLOCATION } from '../guidance'
import type { Shortcut } from '../powersShortcut'
import { LINE_MONTHS } from '../sentence'
import { AGGREGATE_MONTHS } from '../sentencingLaw'
import Law from './Law'
import Section, { YesNo } from './Section'

/** Asked straight after the result that leaves the powers question open, where the sentencing
 * ranges answer it. Answered yes to begin with, so that the sentence need not be worked out;
 * answered no, it is worked out and the question is put in the ordinary way. */
export default function PowersShortcut({
  shortcut,
  charges,
  laws,
  taken,
  onTake,
  children,
}: {
  shortcut: Shortcut
  /** The charges the powers question is about. */
  charges: string[]
  /** The powers they are then committed under. */
  laws: { text: string; href: string }[]
  taken: boolean
  onTake: (taken: boolean) => void
  /** What else has to be known of a charge committed so. */
  children?: React.ReactNode
}) {
  const { powers, shownBy } = shortcut
  const most = AGGREGATE_MONTHS.eitherWay === 12 ? '1 year’s' : `${AGGREGATE_MONTHS.eitherWay} months’`
  const ranges = listed(shownBy.map((s) => `${s.label} (${s.range})`))
  return (
    <Section
      id="sentence-shortcut"
      title="Shortcut"
      guideline={{ label: 'View overarching guideline', href: ALLOCATION }}
    >
      <div className="mh-notice mh-cd__proceed" role="status">
        <p className="mh-notice__title">
          <span aria-hidden="true">✓</span>
          <span>
            {powers === 'insufficient'
              ? `The sentence for ${ranges}, at the very minimum of its sentencing range, exceeds ${LINE_MONTHS} months’ custody.`
              : shownBy.length === 1
                ? `The sentence for ${ranges}, at the very maximum of its sentencing range, does not exceed ${most} custody.`
                : `The sentences for ${ranges}, at the very maximum of their sentencing ranges, do not exceed ${most} custody in total.`}
          </span>
        </p>
      </div>
      <YesNo
        id="powers-shortcut"
        label={
          <>
            Do you want to assume that Magistrates’ Court powers are {powers} for {listed(charges)}, and
            commit {charges.length === 1 ? 'it' : 'them'} to the Crown Court under{' '}
            {laws.map((law, i) => (
              <span key={law.text}>
                {i > 0 && ' and '}
                <Law href={law.href}>{law.text}</Law>
              </span>
            ))}
            ?
          </>
        }
        value={taken}
        onChange={onTake}
      />
      {children}
    </Section>
  )
}
