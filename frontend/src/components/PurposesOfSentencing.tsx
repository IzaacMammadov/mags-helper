import Disclosure from './Disclosure'
import Law from './Law'

/** The statutory purposes the court must have regard to. Its own panel rather than
 * a part of the preamble: the preamble is the Sentencing Council's, this is the
 * Act's. The section's own lettering is dropped — the list itself enumerates them,
 * so each purpose is left to stand as the duty it is. */
export default function PurposesOfSentencing() {
  return (
    <Disclosure title="Purposes of Sentencing">
      <p>
        Under{' '}
        <Law href="https://www.legislation.gov.uk/ukpga/2020/17/section/57">Section 57 of the Sentencing Act 2020</Law>
        , you must have regard to the following purposes of sentencing—
      </p>
      <ul className="mh-purposes">
        <li>the punishment of offenders</li>
        <li>the reduction of crime (including its reduction by deterrence)</li>
        <li>the reform and rehabilitation of offenders</li>
        <li>the protection of the public (including victims of crime)</li>
        <li>
          the making of reparation by offenders to persons affected by their
          offences
        </li>
      </ul>
    </Disclosure>
  )
}
