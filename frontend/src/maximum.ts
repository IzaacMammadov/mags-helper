import { FINE_LEVELS, pounds } from './fines'
import { LIMIT_MONTHS } from './sentencingLaw'
import type { Longest, MostFine, Offence } from './types'

// The maximum penalty for an offence, as it is said on its card. It is said from what is held of the offence, none of
// which is in words (backend/limits.py), so that it cannot say one thing and the page go by another.

/** "7 years’ custody", "18 months’ custody", "1 month’s custody". */
const term = (months: Longest): string =>
  months === 'life'
    ? 'Life imprisonment'
    : months > 12 && months % 12 === 0
      ? `${months / 12} years’ custody`
      : `${months} ${months === 1 ? 'month’s' : 'months’'} custody`

/** What the limit to a fine gives way to, where that comes to more. */
const GREATER = {
  goods: 'three times the value of the goods',
  vat: 'three times the amount of the VAT',
  duty: 'five times the annual duty',
}

/** "Level 4 fine (£2,500)", or the sum where the Act gives one. */
const fineOf = (most: MostFine | undefined): string =>
  most === undefined
    ? 'unlimited fine'
    : typeof most === 'number'
      ? `${pounds(most)} fine`
      : `Level ${most.level} fine (${pounds(FINE_LEVELS[most.level])})`

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

/** The most an offence can be given: in the Crown Court, where it can go there, and otherwise in a Magistrates' Court.
 * Null where it is not known. */
export function maximumSaid({ limits = {}, classification }: Offence): string | null {
  const kind = classification?.kind
  const unknown = (what: 'custody' | 'fine') => limits.unknown?.includes(what) === true
  const greater = limits.orIfGreater ? `, or ${GREATER[limits.orIfGreater]} if greater` : ''
  const fineAlone = unknown('fine') ? null : `${capital(fineOf(limits.fine))}${greater}`
  if (limits.unread) return null

  if ((kind === 'either_way' || kind === 'indictable') && limits.indictment !== undefined) {
    if (limits.indictment === 0) return fineAlone
    const small = limits.shopTheft ? ` (${term(LIMIT_MONTHS.summary).replace(' custody', '')} where the goods were worth £200 or less)` : ''
    return `${term(limits.indictment)}${small}${limits.months === 0 ? ` (${fineOf(limits.fine)} only in a Magistrates’ Court)` : ''}`
  }
  if (kind === 'summary_non_imprisonable' || limits.months === 0) return fineAlone

  const general = kind === 'either_way' ? LIMIT_MONTHS.eitherWay : kind === 'summary_imprisonable' ? LIMIT_MONTHS.summary : null
  const months = limits.months ?? (unknown('custody') ? null : general)
  if (months === null) return null
  const again = limits.repeat ? ` (${term(limits.repeat).replace(' custody', '')} for a second or subsequent conviction)` : ''
  return `${limits.days ? `${limits.days} days’ custody` : term(months)}${again}${unknown('fine') ? '' : ` and/or ${fineOf(limits.fine)}${greater}`}`
}
