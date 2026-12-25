import type { Category } from './category'
import { BAND_LETTERS, CO_LEVELS, parsePoint, parseRange, type Point, rangeEnds, restatePoint, restateRange } from './sentence'
import type { OutcomeFields } from './seriousness'
import type { Longest } from './types'

// The starting point and range of a guideline for an analogous offence, set to this offence's own maximum. A term is
// taken in the proportion the two maxima bear to each other and made one a guideline would use. A community order or a
// fine has no length to take a proportion of, so it moves a level, within its own kind, only where the maximum at
// least doubles or halves.

const MONTH = 30.4375
const YEAR = 365.25

/** The shortest term in any guideline is 6 weeks. Under this, half going up to that, it is a community order. */
const SHORTEST = 35

/** A length in the whole years and months a guideline gives it in. */
function monthsText(months: number): string {
  const years = Math.floor(months / 12)
  const over = months % 12
  return `${years > 0 ? `${years} years ` : ''}${over > 0 || years === 0 ? `${over} months ` : ''}custody`
}

/** A term made one a guideline would use: to 2 weeks up to 6 months, 3 months below 3 years, 6 months below 10 years
 * and a year from there. Half goes up, but never past the most the offence carries. */
function usable(days: number, most: Longest): string {
  const step = (n: number, by: number) => Math.floor(n / by + 0.5 + 1e-9) * by
  // Guidelines go from 24 weeks to 6 months.
  if (days < 25 * 7) {
    const weeks = step(days / 7, 2)
    return typeof most === 'number' && weeks * 7 > most * MONTH + 0.5 ? monthsText(most) : `${weeks} weeks custody`
  }
  const months = days / MONTH
  const near = Math.max(6, days < 3 * YEAR ? step(months, 3) : days < 10 * YEAR ? step(months, 6) : step(months, 12))
  return monthsText(typeof most === 'number' ? Math.min(near, most) : near)
}

const shift = <T,>(list: readonly T[], at: T, by: number): T => list[Math.min(list.length - 1, Math.max(0, list.indexOf(at) + by))]

/** One sentence as it is for the offence. `as` is how the guideline has it, which it keeps where nothing changes. */
function pointFor(point: Point, as: string, from: Longest, to: Longest, imprisonable: boolean): string {
  const share = typeof from === 'number' && typeof to === 'number' && from > 0 && to > 0 ? to / from : 1
  const by = share >= 2 ? 1 : share <= 0.5 ? -1 : 0
  // A low, medium and high level community order are as serious as Bands D, E and F.
  const community = (level: (typeof CO_LEVELS)[number]) =>
    imprisonable ? `${level} level community order` : `Band ${BAND_LETTERS[3 + CO_LEVELS.indexOf(level)]} fine`
  switch (point.disposal) {
    case 'discharge':
      return as
    case 'fine': {
      if (!point.band) return as
      const low = BAND_LETTERS.indexOf(point.band) < 3
      return `Band ${shift(low ? BAND_LETTERS.slice(0, 3) : BAND_LETTERS.slice(3), point.band, by)} fine`
    }
    case 'community':
      return point.level || !imprisonable ? community(shift(CO_LEVELS, point.level ?? 'medium', by)) : as
    case 'custody': {
      if (!imprisonable) return 'Band F fine'
      const most = typeof to === 'number' ? to * MONTH : Infinity
      const days = Math.min(point.days! * share, most)
      if (days === point.days) return as
      return days < SHORTEST - 1e-6 ? community('high') : usable(days, to)
    }
  }
}

/** What an outcome of a guideline comes to for an offence with another maximum, a row that has changed being headed so.
 * `from` is the longest term of what the guideline is for and `to` of this offence, each in the highest court it can be
 * sentenced in. What cannot be read is left as the guideline has it. */
export function adjusted(outcome: OutcomeFields, from: Longest | undefined, to: Longest | undefined, imprisonable: boolean): OutcomeFields {
  // One which carries only a fine has nothing to be set in proportion.
  if (!from) return outcome
  const one = (text: string, implied = false): string | null => {
    const each = text.split(/\s+or\s+/i).map((as) => {
      const point = parsePoint(as, implied)
      return point && pointFor(point, /custody|imprison/i.test(as) || point.disposal !== 'custody' ? as : `${as} custody`, from, to ?? from, imprisonable)
    })
    return each.includes(null) ? null : [...new Set(each)].join(' or ')
  }
  const rangeFor = (range: string): string | null => {
    if (!parseRange(range)) return null
    const ends = rangeEnds(range)
    const high = ends[ends.length - 1]
    // "1 – 4 years": the first has its unit from the second.
    const unit = /\d\s*(day|week|month|year)/i.exec(high)
    const [low, top] = [one(/^\s*\d+\s*$/.test(ends[0]) && unit ? `${ends[0]} ${unit[1]}s` : ends[0], true), one(high, true)]
    return low && top && restateRange(low === top ? low : `${low} – ${top}`)
  }
  return outcome.map(([key, text]): [string, string] => {
    const range = /range/i.test(key)
    if (!range && !/starting/i.test(key)) return [key, text]
    const now = range ? rangeFor(text) : one(text)
    const said = now && (range ? now : restatePoint(now))
    return said && said !== text ? [`Adjusted ${key.charAt(0).toLowerCase()}${key.slice(1)}`, said] : [key, text]
  })
}

/** The longest term of what a guideline is for, by the table of it that applies where it has several. */
export function longestOf(longest: Longest | Record<string, Longest> | null, table: string | undefined, categories: Category[]): Longest | undefined {
  if (longest === null) return undefined
  if (typeof longest !== 'object') return longest
  return longest[[table, ...categories.map((c) => c.label)].find((label) => label !== undefined && label in longest) ?? '']
}
