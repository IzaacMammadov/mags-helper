import { CO_LEVELS, rangeEnds, scaleOf } from './sentence'
import { AGGREGATE_MONTHS, monthsToDays } from './sentencingLaw'
import type { OutcomeFields } from './seriousness'

/** What makes a community order, or more, very likely before any sentence is worked out. */
export interface ReportShortcut {
  /** Of all the sentencing ranges, the one that starts highest, where it starts at a community order or
   * at custody. */
  shownBy: { label: string; range: string; least: 'community' | 'custody' } | null
  /** The orders to be dealt with, each in full and with its article. */
  orders: string[]
}

/** The most a Magistrates' Court can pass in all, with half a day for the rounding of months into days. */
const YEAR = monthsToDays(AGGREGATE_MONTHS.eitherWay) + 0.5

/** How high a range starts, or null where it starts below a community order or cannot be read. One that
 * offers a fine in place of the community order does not require it. */
function startOf({ label, outcome }: { label: string; outcome: OutcomeFields }) {
  const { range, rangeText } = scaleOf(outcome)
  const low = range?.low
  if (low?.disposal === 'custody')
    return { label, range: rangeText, least: 'custody' as const, height: CO_LEVELS.length + (low.days ?? 0), days: low.days ?? 0 }
  if (low?.disposal === 'community' && !/\bor\b/i.test(rangeEnds(rangeText)[0]))
    return { label, range: rangeText, least: 'community' as const, height: low.level ? CO_LEVELS.indexOf(low.level) : 0, days: 0 }
  return null
}

/** Whether a pre-sentence report can be decided on before the sentences are worked out: where the range that
 * starts highest starts at a community order or more, or there is an order to deal with.
 *
 * Not where a range starts above what a Magistrates' Court can pass. The case may then have to go to the
 * Crown Court, and whether that court is to have a report is asked with the committal. */
export function reportShortcut(
  matters: { label: string; outcome: OutcomeFields }[],
  orders: string[],
): ReportShortcut | null {
  const starts = matters.map(startOf).filter((s) => s !== null)
  if (starts.some((s) => s.days > YEAR)) return null
  if (starts.length === 0) return orders.length > 0 ? { shownBy: null, orders } : null
  const { label, range, least } = starts.reduce((best, s) => (s.height > best.height ? s : best))
  return { shownBy: { label, range, least }, orders }
}
