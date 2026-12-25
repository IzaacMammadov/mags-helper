import { listed } from '../committal'
import { type DangerAnswers } from '../dangerous'
import { LAW } from '../sentencingLaw'
import Law from './Law'
import Section, { YesNo } from './Section'

export const DANGER_ID = 'sentence-danger'
export const DANGER_RISK = 'danger-risk'
export const DANGER_EARLIER = 'danger-earlier'

/** Whether an extended sentence would be available, and so whether the case has to go to the Crown Court for one: the
 * risk first, which is seldom found, and the earlier conviction only after it. */
export default function Dangerousness({
  charges,
  value,
  known,
  onChange,
}: {
  /** The specified offences, by label. */
  charges: string[]
  value: DangerAnswers
  /** The case already says that there was one. */
  known: boolean
  onChange: (value: DangerAnswers) => void
}) {
  return (
    <Section id={DANGER_ID} title="Dangerousness">
      <YesNo
        id={DANGER_RISK}
        label="Is there a significant risk that the Defendant will cause death or serious injury, physical or psychological, to members of the public by committing further violent, sexual or terrorism offences?"
        value={value.risk}
        onChange={(risk) => onChange({ risk, earlier: risk ? value.earlier : null })}
      />
      {value.risk === true && !known && (
        <YesNo
          id={DANGER_EARLIER}
          label={
            <>
              Had the Defendant already been convicted of an offence listed in{' '}
              <Law href={LAW.sch14.href}>{LAW.sch14.text}</Law> when {listed(charges)}{' '}
              {charges.length === 1 ? 'was' : 'were'} committed?
            </>
          }
          value={value.earlier}
          onChange={(earlier) => onChange({ ...value, earlier })}
        />
      )}
    </Section>
  )
}
