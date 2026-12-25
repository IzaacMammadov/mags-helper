import Notice from './Notice'
import { REPORT_GUIDANCE } from './reportGuidance'
import Section, { YesNo } from './Section'
import { listed } from '../committal'
import { IMPOSITION } from '../guidance'
import type { ReportShortcut } from '../reportShortcut'

/** Where the missing-answers list sends the bench for these questions, by which step they are in. */
export const ADJOURN_REPORT_ID = 'sentence-psr'
export const REPORT_SHORTCUT_ID = 'sentence-psr-shortcut'
export const ADJOURN_REPORT_QUESTION = 'psr-adjourn'
export const ADJOURN_REPORT_TODAY = 'psr-today'

/** What brings the question forward: the range that shows it, and the orders to be dealt with. */
function whyNow({ shownBy, orders }: ReportShortcut): string {
  const least = shownBy?.least === 'custody' ? 'custody' : 'a Community Order'
  return [
    shownBy?.minimum
      ? `The sentence for ${shownBy.label} must be at least 6 months’ custody unless there are exceptional circumstances.`
      : shownBy && `The sentence for ${shownBy.label} (${shownBy.range}), at the very minimum of its sentencing range, is ${least}.`,
    orders.length > 0 && `You will ${shownBy ? 'also ' : ''}be resentencing ${listed(orders)}.`,
  ]
    .filter(Boolean)
    .join(' ')
}

/** Asked where the court is sentencing here and a community order or custody is in
 * view: whether sentencing is adjourned for a pre-sentence report. "Yes" is the
 * outcome of the hearing, and what is left is whether the report can be had the same
 * day; "no" goes on to the outcome.
 *
 * Asked once. Where one of those is very likely from the start it is asked first, as a shortcut, and
 * otherwise after the sentences that bring it into view. */
export default function AdjournReport({
  shortcut = null,
  value,
  onChange,
  askToday = true,
  today,
  onToday,
  children,
}: {
  /** What makes it very likely from the start, where something does. */
  shortcut?: ReportShortcut | null
  value: boolean | null
  onChange: (value: boolean) => void
  /** Not where sentencing is adjourned to another day in any case. */
  askToday?: boolean
  /** Whether the report can be prepared today, asked once it is to be had. */
  today: boolean | null
  onToday: (value: boolean) => void
  /** Whatever else an adjournment raises, under its questions. */
  children?: React.ReactNode
}) {
  return (
    <Section
      id={shortcut ? REPORT_SHORTCUT_ID : ADJOURN_REPORT_ID}
      title={shortcut ? 'Shortcut' : 'Pre-sentence report'}
      guideline={{ label: 'View overarching guideline', href: IMPOSITION }}
    >
      {shortcut && <Notice>{whyNow(shortcut)}</Notice>}
      <YesNo
        id={ADJOURN_REPORT_QUESTION}
        label={
          shortcut
            ? `Should sentencing be adjourned for a pre-sentence report, given that the Defendant is very likely to face ${shortcut.shownBy?.least === 'custody' ? 'custody' : 'at least a Community Order'}?`
            : 'Should sentencing be adjourned for a pre-sentence report to be produced?'
        }
        hint={REPORT_GUIDANCE.hint}
        points={REPORT_GUIDANCE.points}
        after={REPORT_GUIDANCE.after}
        value={value}
        onChange={onChange}
      />
      {value === true && askToday && (
        <YesNo
          id={ADJOURN_REPORT_TODAY}
          label="Can the report be prepared today?"
          value={today}
          onChange={onToday}
        />
      )}
      {value === true && children}
    </Section>
  )
}
