import { requirementDetails, type RequirementDef, type RequirementState } from '../requirements'

/** The requirements of an order as a result lists them, each with what was set for it. */
export default function RequirementList({ made }: { made: { def: RequirementDef; state: RequirementState }[] }) {
  return (
    <ul className="mh-sublist">
      {made.map(({ def, state }) => {
        const details = requirementDetails(def, state)
        return <li key={def.id}>{def.name}{details && ` — ${details}`}</li>
      })}
    </ul>
  )
}
