import { isEitherWay, isImprisonable, isUplifted } from './caseSentence'
import type { RouteCharge } from './hospitalRoute'
import { AGGREGATE_MONTHS, monthsToDays } from './sentencingLaw'
import { scaleOf } from './sentence'

export type Powers = 'sufficient' | 'insufficient'

/** What the sentencing ranges say of this court's powers, before any sentence is worked out. */
export interface Shortcut {
  powers: Powers
  /** The charges whose ranges show it, with each range as it is stated. */
  shownBy: { label: string; range: string }[]
}

// Each with half a day for the rounding of months into days.
/** The most this court can pass in all: one year. */
const YEAR = monthsToDays(AGGREGATE_MONTHS.eitherWay) + 0.5
/** The longest term that a third off for an early guilty plea brings down to that. */
const BEFORE_PLEA = monthsToDays(AGGREGATE_MONTHS.eitherWay * 1.5) + 0.5

/** Whether the ranges alone settle the powers question.
 *
 * Where one offence's range starts above 18 months, this court cannot pass even the least of
 * it, whatever the reduction for a guilty plea.
 * Where the tops of all the ranges come to a year or less, it can pass the most of every one.
 * Anything between is for the bench, and so is a case with a range that is not known. An
 * offence sentenced by uplift is too, since the uplift goes on top of the range. */
export function powersShortcut(charges: RouteCharge[]): Shortcut | null {
  if (!charges.some((c) => isEitherWay(c.offence))) return null
  const ranged = charges
    .filter((c) => isImprisonable(c.offence))
    .map((c) => {
      const { range, rangeText } = scaleOf(c.outcome)
      const days = (end: 'low' | 'high') => (range?.[end].disposal === 'custody' ? (range[end].days ?? 0) : 0)
      return { charge: c, known: range !== null, range: rangeText, low: days('low'), high: days('high') }
    })
  const shown = (list: typeof ranged) => list.map((r) => ({ label: r.charge.label, range: r.range }))

  const highest = ranged.reduce((best, r) => (r.low > best.low ? r : best))
  if (highest.low > BEFORE_PLEA) return { powers: 'insufficient', shownBy: shown([highest]) }

  if (ranged.some((r) => !r.known || isUplifted(r.charge.offence))) return null
  const total = ranged.reduce((sum, r) => sum + r.high, 0)
  return total <= YEAR ? { powers: 'sufficient', shownBy: shown(ranged) } : null
}
