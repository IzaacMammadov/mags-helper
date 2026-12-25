import { BAND_LETTERS, CO_LEVELS, isPastLine, type MatterSentence, parseRange, type Pick, type Point } from './sentence'
import { endKey, type OutcomeFields } from './seriousness'
import { termDays } from './sso'
import type { GuidelineFactors } from './types'

/** Every range a guideline states, wherever in it that is: for each category of the offence, in as many tables as it
 * has. */
function statedRanges(value: unknown, key = ''): string[] {
  if (typeof value === 'string') return /range/i.test(key) && value.trim() !== '' ? [value] : []
  if (Array.isArray(value)) return value.flatMap((item) => statedRanges(item, key))
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([k, item]) => statedRanges(item, k))
  return []
}

type Place = [number, number]
const compare = (a: Place, b: Place): number => a[0] - b[0] || a[1] - b[1]

/** Where an end of a range falls, one that names a kind of sentence and not how much of it running to the end of
 * that kind. */
function endAt(point: Point, end: 'low' | 'high'): Place {
  const at = end === 'low' ? 0 : -1
  if (point.disposal === 'fine') return endKey({ ...point, band: point.band ?? BAND_LETTERS.at(at) })
  if (point.disposal === 'community') return endKey({ ...point, level: point.level ?? CO_LEVELS.at(at) })
  if (point.disposal === 'discharge') return endKey({ ...point, kind: point.kind ?? (end === 'low' ? 'absolute' : 'conditional') })
  return endKey(point)
}

function placeOf(pick: Pick): Place {
  return pick.disposal === 'custody' ? endKey({ disposal: 'custody', days: termDays(pick.term) }) : endKey(pick)
}

/** A length in weeks and the same in months are not the same number of days: "26 weeks" and "6 months". */
const SAME_LENGTH = 0.5

/** Whether the sentence set falls outside the whole of the range the guideline gives the offence, whichever category it
 * is in. An offence sentenced by uplift is judged before the uplift, which the guideline does not hold to a range, and one
 * whose guilty plea has changed the type of sentence can be below it for that. False where there is no
 * guideline to go by, or it states no range, or one that cannot be read. */
export function outsideRange(sentence: MatterSentence, guideline: GuidelineFactors | null, outcome: OutcomeFields): boolean {
  const pick = sentence.basic
  const stated = [...statedRanges(guideline), ...statedRanges(Object.fromEntries(outcome))]
  if (!pick || !guideline || stated.length === 0) return false
  const ranges = stated.map(parseRange)
  if (ranges.some((r) => r === null)) return false
  const ends = ranges.flatMap((r) => (r ? [{ low: endAt(r.low, 'low'), high: endAt(r.high, 'high') }] : []))
  const [rank, size] = placeOf(pick)
  const slack = pick.disposal === 'custody' ? SAME_LENGTH : 0
  if (isPastLine(pick) || ends.every(({ high }) => compare([rank, size - slack], high) > 0)) return true
  return !sentence.plea?.byType && ends.every(({ low }) => compare([rank, size + slack], low) < 0)
}
