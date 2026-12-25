import { borrowed } from './analogous'
import { finedOnlyHere, isEitherWay, isImprisonable, isUplifted } from './caseSentence'
import type { RouteCharge } from './hospitalRoute'
import { LEAST_DAYS } from './minimum'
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
const most = () => monthsToDays(AGGREGATE_MONTHS.eitherWay) + 0.5
/** The longest term that a third off for an early guilty plea brings down to that. */
const beforePlea = () => monthsToDays(AGGREGATE_MONTHS.eitherWay * 1.5) + 0.5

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
      // The range for an analogous offence is not this one's, and says nothing of it.
      const { range, rangeText } = scaleOf(borrowed(c.offence) ? [] : c.outcome)
      const days = (end: 'low' | 'high') => (range?.[end].disposal === 'custody' ? (range[end].days ?? 0) : 0)
      return { charge: c, known: range !== null, range: rangeText, low: days('low'), high: Math.max(days('high'), c.minimum ? LEAST_DAYS : 0) }
    })
  const shown = (list: typeof ranged) => list.map((r) => ({ label: r.charge.label, range: r.range }))

  // One a Magistrates' Court can only fine for, whose range goes on to what only the Crown Court can pass, or is not
  // known.
  const further = charges.some(
    (c) =>
      finedOnlyHere(c.offence) &&
      !['discharge', 'fine'].includes(scaleOf(borrowed(c.offence) ? [] : c.outcome).range?.high.disposal ?? ''),
  )

  // Of those triable either way, none can be given custody here.
  if (ranged.length === 0) return null
  const highest = ranged.reduce((best, r) => (r.low > best.low ? r : best))
  if (highest.low > beforePlea()) return { powers: 'insufficient', shownBy: shown([highest]) }

  if (further || ranged.some((r) => !r.known || isUplifted(r.charge.offence))) return null
  const total = ranged.reduce((sum, r) => sum + r.high, 0)
  return total <= most() ? { powers: 'sufficient', shownBy: shown(ranged) } : null
}
