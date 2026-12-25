import Section, { YesNo } from './Section'

/** Where the missing-answers list sends the bench for the question. */
export const MEDICAL_REPORT_ID = 'sentence-medical'
export const MEDICAL_REPORT_QUESTION = 'medical-report'

/** Asked beside whether there is to be a pre-sentence report, where custody is in view for a Defendant with
 * a mental disorder and neither a hospital order nor a guardianship order is the way to deal with them. */
export default function MedicalReport({
  value,
  onChange,
  children,
}: {
  value: boolean | null
  onChange: (value: boolean) => void
  /** Whatever else an adjournment raises, under the question. */
  children?: React.ReactNode
}) {
  return (
    <Section id={MEDICAL_REPORT_ID} title="Medical report">
      <YesNo
        id={MEDICAL_REPORT_QUESTION}
        label="Should sentencing be adjourned for a medical report on the Defendant’s mental condition?"
        value={value}
        onChange={onChange}
      />
      {value === true && children}
    </Section>
  )
}
