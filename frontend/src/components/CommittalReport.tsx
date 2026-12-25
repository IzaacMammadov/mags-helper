import Guide from './Guide'
import { REPORT_GUIDANCE } from './reportGuidance'
import Section, { YesNo } from './Section'
import { IMPOSITION, IMPOSITION_PSR } from '../guidance'

/** Where the missing-answers list sends the bench for this question. */
export const COMMITTAL_REPORT_ID = 'committal-psr'

/** Asked on any committal to the Crown Court, between the result and bail: whether a
 * pre-sentence report is to be produced for the Crown Court. */
export default function CommittalReport({
  value,
  onChange,
}: {
  value: boolean | null
  onChange: (value: boolean) => void
}) {
  return (
    <Section
      id={COMMITTAL_REPORT_ID}
      title="Pre-sentence report"
      phase="bail"
      todo={value === null ? 1 : 0}
      guideline={{ label: 'View overarching guideline', href: IMPOSITION }}
    >
      {/* What the guideline says of a committal, at the head of the section. In the
          notices' orange, not green: green on this page is a result, and this is
          guidance to weigh. Set out as every orange notice is — the warning sign and a
          bold line, then the passage — so that one kind of box is one thing everywhere. Shown wherever this section is, which is only ever on a
          committal to the Crown Court. Checked against the guideline's own words, 21
          December 2026. */}
      <div className="mh-notice">
        <p className="mh-notice__title">
          <span aria-hidden="true">⚠</span>
          <span>
            The <Guide href={IMPOSITION_PSR}>Sentencing Council imposition guidelines</Guide> say:
          </span>
        </p>
        <p>
          “Where a case is being committed to the Crown Court for sentence, a PSR should be
          requested on committal to allow the Probation Service as much time as possible to
          prepare a quality report, minimise any delay and reduce the risk of the need to
          adjourn at the first hearing. The same approach should be taken where the defendant
          indicates an intention to plead guilty to all offences at the Crown Court, on being
          sent for trial to the Crown Court.”
        </p>
      </div>
      <YesNo
        id="committal-psr-question"
        /* Only ever asked on a committal, so it is always the Crown Court's sentencing
           the report would be for. */
        label="Should a pre-sentence report be produced in advance of Crown Court sentencing?"
        hint={REPORT_GUIDANCE.hint}
        points={REPORT_GUIDANCE.points}
        after={REPORT_GUIDANCE.after}
        value={value}
        onChange={onChange}
      />
    </Section>
  )
}
