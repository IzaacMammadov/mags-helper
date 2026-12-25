import { MENTAL_DISORDERS } from '../guidance'
import Guide from './Guide'

/** What the sentence is to reflect, set above the scale it is chosen on: the factors found, and
 * the Defendant's mental condition where there is one. Nothing where there is neither. */
export default function ToConsider({
  aggravating,
  mitigating,
  disorder,
  order = false,
}: {
  aggravating: string[]
  mitigating: string[]
  /** The Defendant appears to have a mental disorder, developmental disorder or neurological
   * impairment. */
  disorder: boolean
  /** The offence is one a community order was imposed for, compliance with which counts. */
  order?: boolean
}) {
  const mitigates = mitigating.length > 0 || disorder || order
  if (aggravating.length === 0 && !mitigates) return null
  return (
    <div className="mh-notice mh-cd__proceed mh-weigh" role="status">
      {aggravating.length > 0 && (
        <div>
          <p className="mh-notice__title">
            <span aria-hidden="true">✓</span>
            <span>Aggravation to consider:</span>
          </p>
          <ul>
            {aggravating.map((factor) => (
              <li key={factor}>{factor}</li>
            ))}
          </ul>
        </div>
      )}
      {mitigates && (
        <div>
          <p className="mh-notice__title">
            <span aria-hidden="true">✓</span>
            <span>Mitigation to consider:</span>
          </p>
          <ul>
            {mitigating.map((factor) => (
              <li key={factor}>{factor}</li>
            ))}
            {order && <li>How far the Defendant has complied with the Community Order.</li>}
            {disorder && (
              <li>
                The fact that the Defendant appears to have a mental disorder, developmental disorder or
                neurological impairment should be considered and can reduce culpability (see
                the <Guide href={MENTAL_DISORDERS}>overarching guideline</Guide>).
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  )
}
