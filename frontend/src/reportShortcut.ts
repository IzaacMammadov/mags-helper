import { CO_LEVELS, rangeEnds, scaleOf } from './sentence'
import { AGGREGATE_MONTHS, monthsToDays } from './sentencingLaw'
import { LEAST_DAYS, type Minimum } from './minimum'
import type { OutcomeFields } from './seriousness'

/** What makes a community order, or more, very likely before any sentence is worked out. */
export interface ReportShortcut {
  /** Of all the sentencing ranges, the one that starts highest, where it starts at a community order or
   * at custody. */
  shownBy: { label: string; range: string; least: 'community' | 'custody'; minimum: boolean } | null
  /** The orders to be dealt with, each in full and with its article. */
  orders: string[]
}

/** The most a Magistrates' Court can pass in all, with half a day for the rounding of months into days. */
const most = () => monthsToDays(AGGREGATE_MONTHS.eitherWay) + 0.5

/** An offence to be sentenced, with what its categorisation came to and any minimum sentence for it. */
interface Ranged {
  label: string
  outcome: OutcomeFields
  minimum?: Minimum
}

/** How high a range starts, or null where it starts below a community order or cannot be read. One that
 * offers a fine in place of the community order does not require it. */
function startOf({ label, outcome, minimum }: Ranged) {
  const { range, rangeText } = scaleOf(outcome)
  const low = range?.low
  // Whatever its range, where it has a minimum sentence.
  if (minimum && !(low?.disposal === 'custody' && (low.days ?? 0) >= LEAST_DAYS))
    return { label, range: rangeText, least: 'custody' as const, height: CO_LEVELS.length + LEAST_DAYS, days: LEAST_DAYS, minimum: true }
  if (low?.disposal === 'custody')
    return { label, range: rangeText, least: 'custody' as const, height: CO_LEVELS.length + (low.days ?? 0), days: low.days ?? 0, minimum: false }
  if (low?.disposal === 'community' && !/\bor\b/i.test(rangeEnds(rangeText)[0]))
    return { label, range: rangeText, least: 'community' as const, height: low.level ? CO_LEVELS.indexOf(low.level) : 0, days: 0, minimum: false }
  return null
}

/** Whether a pre-sentence report can be decided on before the sentences are worked out: where the range that
 * starts highest starts at a community order or more, or there is an order to deal with.
 *
 * Not where a range starts above what a Magistrates' Court can pass. The case may then have to go to the
 * Crown Court, and whether that court is to have a report is asked with the committal. */
export function reportShortcut(
  matters: Ranged[],
  orders: string[],
): ReportShortcut | null {
  const starts = matters.map(startOf).filter((s) => s !== null)
  if (starts.some((s) => s.days > most())) return null
  if (starts.length === 0) return orders.length > 0 ? { shownBy: null, orders } : null
  const { label, range, least, minimum } = starts.reduce((best, s) => (s.height > best.height ? s : best))
  return { shownBy: { label, range, least, minimum }, orders }
}
