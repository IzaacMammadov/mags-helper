import Law from './Law'
import ResultBox, { type ResultAction } from './ResultBox'
import type { HospitalRoute, RouteCharge } from '../hospitalRoute'
import { LAW } from '../sentencingLaw'

/** "Charge 1, Charge 2 and Charge 3". */
export function chargeLabels(charges: RouteCharge[]): string {
  const labels = charges.map((c) => c.label)
  return labels.length < 2
    ? (labels[0] ?? '')
    : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`
}

/** Where the Defendant is held until a hospital admits them, as a heading ends: nothing
 * where that is today. */
export const untilAdmitted = (route: HospitalRoute | null) =>
  route?.admission?.safety
    ? `, with the Defendant held at ${route.admission.safety} until they are admitted`
    : ''

/** How the Defendant is held, as a heading ends. */
export const heldWords = (route: HospitalRoute) =>
  route.place === 'hospital'
    ? `with the Defendant admitted and detained at ${route.admission?.hospital}${route.admission?.safety ? `, and held at ${route.admission.safety} until they are admitted` : ''}`
    : 'with the Defendant remanded in custody'

/** An offence committed for the restriction order, and how the Defendant is held. */
export function detainedAction(charge: RouteCharge, { place, admission }: HospitalRoute): ResultAction {
  return {
    key: `detained-${charge.id}`,
    action: (
      <>
        <strong>{charge.label}</strong> ({charge.offence.title}) — commit to the Crown Court under{' '}
        <Law href={LAW.mha43.href}>{LAW.mha43.text}</Law>,{' '}
        {place === 'hospital' ? (
          <>
            with the Defendant admitted and detained at {admission?.hospital} under{' '}
            <Law href={LAW.mha44.href}>{LAW.mha44.text}</Law>
          </>
        ) : (
          'with the Defendant remanded in custody'
        )}
        .
      </>
    ),
  }
}

/** The direction for where the Defendant is held until the hospital can admit them.
 * Section 44(3) carries the power in section 37(4) over to a committal to hospital. */
export function safetyActions(route: HospitalRoute): ResultAction[] {
  const place = route.admission?.safety
  if (!place) return []
  const law = route.remand ? LAW.mha35s4 : route.restriction ? LAW.mha44s3 : LAW.mha37s4
  return [
    {
      key: 'safety',
      action: (
        <>
          Under <Law href={law.href}>{law.text}</Law>, direct that the Defendant be held at{' '}
          {place}, as a place of safety, until they are admitted.
        </>
      ),
    },
  ]
}

/** Shown under the Mental Health questions while the committal they lead to leaves it
 * open whether section 14 or section 43 is the power, which turns on this court's own
 * powers. Once that is known, or where every offence is summary, nothing is left open and this
 * says nothing. */
export default function HospitalCommittal({ route }: { route: HospitalRoute }) {
  const { up, eitherWay, along } = route
  // One only the Crown Court can imprison for is out of reach of section 43, so with nothing else to weigh the choice
  // is not between the two.
  if (route.phase !== 'decide' || eitherWay.length === 0) return null

  const summary = up.filter((c) => !eitherWay.includes(c))

  return (
    <ResultBox
      id="hospital-committal"
      variant="partial"
      title="Commit to the Crown Court for a Restriction Order. To be decided: Under which section"
      actions={[
        ...eitherWay.map((c) => ({
          key: `either-${c.id}`,
          action: (
            <>
              <strong>{c.label}</strong> ({c.offence.title}) — commit to the Crown Court under either{' '}
              <Law href={LAW.s14.href}>{LAW.s14.text}</Law> or{' '}
              <Law href={LAW.mha43.href}>{LAW.mha43.text}</Law>.
            </>
          ),
        })),
        ...summary.map((c) => ({
          key: `with-${c.id}`,
          action: (
            <>
              <strong>{c.label}</strong> ({c.offence.title}) — commit to the Crown Court alongside.
            </>
          ),
        })),
        ...along.map((c) => ({
          key: `along-${c.id}`,
          action: (
            <>
              <strong>{c.label}</strong> ({c.offence.title}) — commit to the Crown Court alongside
              under <Law href={LAW.s20of2.href}>{LAW.s20of2.text}</Law>.
            </>
          ),
        })),
      ]}
      explanation={
        <>
          <p>
            {chargeLabels(eitherWay)} {eitherWay.length === 1 ? 'is' : 'are'} triable either way, so
            sentencing must continue to determine whether Magistrates’ Court
            powers are sufficient. If they are insufficient, commit under{' '}
            <Law href={LAW.s14.href}>{LAW.s14.text}</Law>. If they are sufficient, commit under{' '}
            <Law href={LAW.mha43.href}>{LAW.mha43.text}</Law>.
          </p>
          {along.length > 0 && (
            <p>
              Under <Law href={LAW.s20of2.href}>{LAW.s20of2.text}</Law>, where an offence triable either way
              is committed under either section, any other offence can be committed alongside it.{' '}
              {chargeLabels(along)} can therefore be committed, although not punishable with
              imprisonment.
            </p>
          )}
          {route.place === 'hospital' && (
            <p>
              Under <Law href={LAW.mha44.href}>{LAW.mha44.text}</Law>, the Defendant can be admitted
              to and detained in hospital until the Crown Court disposes of the case only on a committal under{' '}
              <Law href={LAW.mha43.href}>{LAW.mha43.text}</Law>.
            </p>
          )}
        </>
      }
    />
  )
}
