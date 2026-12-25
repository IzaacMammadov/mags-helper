import { drivingRule } from './drivingRules'
import type { Offence } from './types'

/** Which court made a prior order — the question every such order raises, because
 * it decides whether this court can deal with it. */
export type OrderCourt = 'magistrates' | 'crown'

export const ORDER_COURTS: { value: OrderCourt; label: string }[] = [
  { value: 'magistrates', label: 'Magistrates’ Court' },
  { value: 'crown', label: 'Crown Court' },
]

/** The court that made an order, by its entries, one for each offence it was imposed for. An offence
 * triable only on indictment settles that it was the Crown Court, whatever was said before that offence
 * was entered. */
export const madeByCrown = (offences: Offence[]): boolean =>
  offences.some((o) => o.classification?.kind === 'indictable')

/** What the rest of the case says of a committal with an order the Crown Court made, for the box on that
 * order. */
export interface CrownFooting {
  /** The new offences the Defendant is convicted of, each by the name its card carries. */
  charges: { label: string; offence: Offence }[]
  /** Why all of them can go up under s.20(2), in words: an order the Crown Court made for an either-way or
   * indictable-only offence, whichever of the orders that is. Null where none was. */
  carried: string | null
}

/** The three kinds of prior order, by name. */
const ORDER_NAMES = {
  sso: 'Suspended Sentence Order',
  co: 'Community Order',
  cd: 'Conditional Discharge',
}
export type OrderKind = keyof typeof ORDER_NAMES

/** Why no order of the kind can have been made for an offence, or null where one can. What is only the
 * breach of an order is no offence, and neither a suspended sentence nor a community order is open for an
 * offence not punishable with imprisonment. One whose classification is not known is left alone. */
export function orderImpossible(kind: OrderKind, offence: Offence): string | null {
  const order = ORDER_NAMES[kind]
  switch (offence.classification?.kind) {
    case 'breach':
      return `This is not an offence, and no ${order} can have been imposed for it!`
    case 'summary_non_imprisonable':
      return kind === 'cd' ? null : `A ${order} cannot have been imposed for a non-imprisonable offence!`
    default:
      return kind !== 'cd' && onlyFined(offence) ? `A ${order} cannot have been imposed for a non-imprisonable offence!` : null
  }
}

/** Whether an offence triable either way carries no more than a fine in either court. Where its longest term in the
 * Crown Court is not known the Offence Index says whether it carries one. */
export const onlyFined = ({ classification, limits, custodial }: Offence): boolean =>
  classification?.kind === 'either_way' &&
  limits?.months === 0 &&
  (limits.indictment === 0 || (limits.unknown?.includes('indictment') === true && limits.indictment === undefined && custodial.trim().toUpperCase() === 'N'))

/** The DOM id of the box that says so, so the list of what is still missing can point at it. */
export const impossibleTarget = (kind: OrderKind | 'charge', id: number): string => `${kind}-impossible-${id}`

/** Which committal route the order can take to the Crown Court, decided by the
 * mode of trial of the offence it was imposed for. Null where the offence's
 * classification does not settle it, so no route is asserted. */
export function committalRoute(offence: Offence): 'indictment' | 'summary' | null {
  switch (offence.classification?.kind) {
    case 'indictable':
    case 'either_way':
      return 'indictment'
    case 'summary_imprisonable':
    case 'summary_non_imprisonable':
      return 'summary'
    default:
      return null
  }
}

/** The same for an order made for several offences: on indictment where any of them is either-way
 * or indictable, summary where every one of them is, and null where their classification leaves it
 * open. The order is one thing, so every offence speaks from this and not each from its own. */
export function routeOf(offences: Offence[]): 'indictment' | 'summary' | null {
  const routes = offences.map(committalRoute)
  if (routes.includes('indictment')) return 'indictment'
  return routes.length > 0 && routes.every((r) => r === 'summary') ? 'summary' : null
}

/** Why a new offence can go to the Crown Court alongside a Crown Court order
 * that was itself made for a summary offence.
 *
 * Section 20(4)(a) lets only two kinds of offence travel in that case: one
 * punishable with imprisonment, and one punishable with driving disqualification —
 * which s.20(5) defines as the court having a power or duty to disqualify under
 * s.34, 35 or 36 of the Road Traffic Offenders Act 1988. */
export type SummaryReach = 'imprisonment' | 'disqualification'

/** Which limb of s.20(4)(a) a new summary offence falls under, or null where it
 * falls under neither.
 *
 * Disqualification is read from the list of the offences for which there is a power or a
 * duty to order it, so an offence which is not in the list gets null.
 *
 * Summary offences only. An either-way offence can raise the s.14 question, which is not
 * this function's to answer. */
export function summaryReach(offence: Offence): SummaryReach | null {
  switch (offence.classification?.kind) {
    case 'summary_imprisonable':
      return 'imprisonment'
    case 'summary_non_imprisonable':
      return drivingRule(offence) ? 'disqualification' : null
    default:
      return null
  }
}

// Committal routes on legislation.gov.uk, cited by both kinds of order.
export const SA_2020 = 'https://www.legislation.gov.uk/ukpga/2020/17'
export const S_14 = `${SA_2020}/section/14`
const S_20 = `${SA_2020}/section/20`
/** Subsection (2) of it: anything can go up alongside an either-way offence, or an order made for
 * one. */
export const S_20_2 = `${S_20}#section-20-2`
/** Subsection (4) of it: the narrower power that applies where the order going up
 * was made for a summary offence, cited wherever that is the footing. */
export const S_20_4 = `${S_20}#section-20-4`
/** What the Crown Court may do with an offence committed under s.20 — its powers
 * over one are a Magistrates' Court's, which is why every card that offers the s.20
 * route cites this alongside it. */
export const S_23 = `${SA_2020}/section/23`

// Where the power to commit each kind of Crown Court prior matter comes from.
// Shared, so the card that raises one and the committal result that collects them
// all cite the same provision rather than two copies of the same URL.
export const SCH_2_PARA_5_4 = `${SA_2020}/schedule/2/paragraph/5#schedule-2-paragraph-5-4`
export const SCH_10_PARA_24_2 = `${SA_2020}/schedule/10/paragraph/24#schedule-10-paragraph-24-2`
export const SCH_16_PARA_11_2 = `${SA_2020}/schedule/16/paragraph/11#schedule-16-paragraph-11-2`

/** The disqualification an endorsable offence carries, which is what makes it
 * "punishable with driving disqualification" for s.20(5). */
export const RTOA_S_34 = 'https://www.legislation.gov.uk/ukpga/1988/53/section/34'
