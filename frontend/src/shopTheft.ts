// Theft from a shop of goods worth £200 or less, which is triable only summarily: section 22A of the Magistrates'
// Courts Act 1980. It is taken together with any other such theft before the court at plea (section 22A(4), and
// R v Harvey [2020] EWCA Crim 354), and a theft of more than that by itself is left out of the total.

import type { Category } from './category'
import type { ChargeEntry } from './committal'
import type { Classification, Offence } from './types'

const SUMMARY: Classification = {
  kind: 'summary_imprisonable',
  label: 'Summary — imprisonable',
  detail: 'Summary Imprisonable Offence',
}

/** How a theft from a shop is said to be tried, on every card and whatever is known of its value: each of them alike, though
 * one was worth less than another. */
export const triedAs = ({ limits, classification }: Offence): Classification | null =>
  limits?.shopTheft && (classification?.kind === 'either_way' || classification === SUMMARY)
    ? { kind: 'either_way', label: 'Either way or summary', detail: 'Either Way Offence' }
    : classification

/** Whether the goods were worth more than £200, where the category of harm says. The lowest is for goods worth no
 * more than that and the highest for goods worth more, but the one between can be either. */
function byHarm(categories: Category[]): boolean | null {
  const harm = categories.find((c) => /harm/i.test(c.title))?.label ?? ''
  if (/\b1\b/.test(harm)) return true
  if (/\b3\b/.test(harm)) return false
  return null
}

/** The offence as it is to be sentenced again where a prior order was made for it and its harm says that the goods were
 * worth no more than £200. Of several, nothing is said of what they came to together, so they are left as they are. */
export function ofPrior(offence: Offence, categories: Category[] | undefined, several: boolean): Offence {
  const low = offence.limits?.shopTheft && !several && byHarm(categories ?? []) === false
  return low && offence.classification?.kind === 'either_way' ? { ...offence, classification: SUMMARY } : offence
}

/** What can be asked of these thefts: of one of them by its key, or of those not worth more than £200 together. */
export interface Worth {
  /** Those whose harm does not say, answered or not. */
  each: string[]
  /** All of those worth £200 or less, where there are several. */
  together: string[]
}

export const NO_WORTH: Worth = { each: [], together: [] }

/** Whether the goods in several of them, by their keys, came to more than £200. */
export interface Together {
  of: string[]
  more: boolean
}

/** The answer given, so far as it was given of these. */
export const saidOf = (together: Together | null, keys: string[]): boolean | null =>
  together !== null && together.of.join() === keys.join() ? together.more : null

/** The charges as they are to be dealt with: one of these a summary offence where it is known to be one, and either way
 * until then. */
export function byWorth<T extends ChargeEntry>(
  entries: T[],
  categoriesOf: (entry: T) => Category[],
  together: Together | null,
): { entries: T[]; worth: Worth } {
  const theirs = entries.filter((e) => e.offence.limits?.shopTheft && e.offence.classification?.kind === 'either_way')
  if (theirs.length === 0) return { entries, worth: NO_WORTH }
  const harm = new Map(theirs.map((e) => [e.id, byHarm(categoriesOf(e))]))
  const low = theirs.filter((e) => (harm.get(e.id) ?? e.worthMore ?? null) === false)
  const keys = low.map((e) => `charge-${e.id}`)
  const summary = low.length === 1 || saidOf(together, keys) === false ? low : []
  return {
    entries: entries.map((e) =>
      summary.includes(e) ? { ...e, offence: { ...e.offence, classification: SUMMARY } } : e,
    ),
    worth: {
      each: theirs.filter((e) => harm.get(e.id) === null).map((e) => `charge-${e.id}`),
      together: low.length > 1 ? keys : [],
    },
  }
}
