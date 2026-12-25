// The more onerous requirements a suspended sentence order can be given where it is not activated (Sch 16 para
// 13(1)(d)(i) of the Sentencing Act 2020): any a court could impose, from the same list as an order made today.

import {
  REQUIREMENTS,
  requirementGaps,
  YES_NO,
  type OrderGap,
  type RequirementDef,
  type Requirements,
  type RequirementState,
  type Span,
} from './requirements'

/** What the ids of their fields begin with: a new order can be on the page beside the old one. */
export const SSO_WITHIN = 'sso-'

/** The most hours that can be added to an order which already has some: they come to no more than 300 in all,
 * and it has 40 at the least (Sch 9 para 2(1)). */
const MORE_HOURS = 260

const [UNPAID] = REQUIREMENTS.filter((def) => def.id === 'unpaidWork')

/** Hours are added to an order which already has unpaid work, and are otherwise a requirement of their own. */
function unpaidWork(state: RequirementState | undefined): RequirementDef {
  const already = {
    kind: 'choice' as const,
    key: 'already',
    label: 'Does the order already include unpaid work?',
    options: YES_NO,
  }
  switch (state?.values.already) {
    case 'no':
      return { ...UNPAID, fields: [already, ...UNPAID.fields] }
    case 'yes':
      return {
        ...UNPAID,
        limit: undefined,
        fields: [
          already,
          { kind: 'number', key: 'more', label: 'How many more hours?', min: 1, max: MORE_HOURS, unit: 'additional hours', one: 'additional hour' },
        ],
      }
    default:
      return { ...UNPAID, limit: undefined, fields: [already] }
  }
}

/** Every requirement, as it is asked about here. */
export const onerousDefs = (requirements: Requirements): RequirementDef[] =>
  REQUIREMENTS.map((def) => (def.id === 'unpaidWork' ? unpaidWork(requirements.unpaidWork) : def))

/** Those imposed, in the order they are listed. */
export const onerous = (requirements: Requirements): { def: RequirementDef; state: RequirementState }[] =>
  onerousDefs(requirements).flatMap((def) => {
    const state = requirements[def.id]
    return state?.on ? [{ def, state }] : []
  })

/** What they are held to: how much of the supervision period is left is not known here, only the most there can be. */
export const onerousSpan = (): Span => ({ kind: 'suspended', months: null, today: new Date() })

/** What each of them still needs. */
export const onerousGaps = (requirements: Requirements): OrderGap[] =>
  requirementGaps(requirements, onerousSpan(), onerous(requirements), SSO_WITHIN)
