import { scaleOf, type Point } from './sentence'

/** Ranking a charge's resolved outcome by how serious it is, so charges can be
 * listed most serious first, when choosing which one to sentence on and when sentencing them.
 *
 * Disposal order is custody > community order > fine > discharge; within a
 * disposal the size decides (26 weeks beats 12 weeks, Band C beats Band A). Starting
 * points come first, then the top of the range, then the bottom of it, and any
 * disqualification / penalty points break a remaining tie. */

export type OutcomeFields = [string, string][]

/** First non-empty field whose key matches. */
function field(fields: OutcomeFields, key: RegExp): string {
  const hit = fields.find(([k, v]) => key.test(k) && v.trim())
  return hit ? hit[1] : ''
}

/** What the charge's sentence starts at. Guidelines that state only a range
 * (and motoring ones that state only a band) fall back to that. */
export function startingPointText(fields: OutcomeFields): string {
  // A breached suspended sentence carries its custodial term instead, said as a bare length.
  const term = field(fields, /custodial/i)
  return field(fields, /starting/i) || field(fields, /range/i) || (term && `${term} custody`)
}

/** "Points/disqualification" — note the plural: "Starting point" must not match. */
function endorsementText(fields: OutcomeFields): string {
  return field(fields, /disqual|points/i)
}

function custodyWeeks(t: string): number {
  let weeks = 0
  const years = /(\d+(?:\.\d+)?)\s*year/i.exec(t)
  const months = /(\d+(?:\.\d+)?)\s*month/i.exec(t)
  const w = /(\d+(?:\.\d+)?)\s*week/i.exec(t)
  const days = /(\d+(?:\.\d+)?)\s*day/i.exec(t)
  if (years) weeks += parseFloat(years[1]) * 52
  if (months) weeks += parseFloat(months[1]) * 4.345
  if (w) weeks += parseFloat(w[1])
  if (days) weeks += parseFloat(days[1]) / 7
  // To the half week, so that 6 months and 26 weeks are the same length.
  return Math.round(weeks * 2) / 2
}

function communityLevel(t: string): number {
  if (/high level/i.test(t)) return 3
  if (/medium level/i.test(t)) return 2
  if (/low level/i.test(t)) return 1
  return 0
}

/** Highest fine band named: Band A = 1 … Band F = 6. */
function fineBand(t: string): number {
  let best = 0
  for (const m of t.matchAll(/band\s*([a-f])\b/gi)) {
    best = Math.max(best, m[1].toUpperCase().charCodeAt(0) - 64)
  }
  return best
}

// Most serious first; a disposal is credited if it appears anywhere in the text,
// so a "Discharge to Band C fine" range ranks as a Band C fine.
const DISPOSALS: { rank: number; test: RegExp; size: (t: string) => number }[] = [
  { rank: 4, test: /custod|imprison|detention/i, size: custodyWeeks },
  { rank: 3, test: /community order/i, size: communityLevel },
  { rank: 2, test: /fine|band\s*[a-f]\b/i, size: fineBand },
  { rank: 1, test: /discharge/i, size: (t) => (/conditional/i.test(t) ? 2 : 1) },
]

/** Low end of a disqualification, in days ("Disqualify 7 – 28 days" -> 7). */
function disqualificationDays(t: string): number {
  if (!/disqual/i.test(t)) return 0
  const m = /(\d+)\s*(?:[–—-]\s*\d+\s*)?(day|week|month|year)/i.exec(t)
  if (!m) return 1 // disqualification with no period stated still outranks points
  const unit = m[2].toLowerCase()
  return parseInt(m[1], 10) * (unit === 'day' ? 1 : unit === 'week' ? 7 : unit === 'month' ? 30 : 365)
}

/** Low end of a points endorsement ("4 – 6 points" -> 4). */
function penaltyPoints(t: string): number {
  const m = /(\d+)(?:\s*[–—-]\s*\d+)?\s*points?\b/i.exec(t)
  return m ? parseInt(m[1], 10) : 0
}

/** One end of a range, ranked and sized as a starting point is. */
export function endKey(point: Point | undefined): [number, number] {
  if (!point) return [0, 0]
  const letter = point.band ? point.band.charCodeAt(0) - 64 : 0
  switch (point.disposal) {
    case 'custody':
      return [4, Math.round(((point.days ?? 0) / 7) * 2) / 2]
    case 'community':
      return [3, point.level === 'high' ? 3 : point.level === 'medium' ? 2 : 1]
    case 'fine':
      return letter >= 4 ? [3, letter - 3] : [2, letter]
    default:
      return [1, point.kind === 'absolute' ? 1 : 2]
  }
}

/** Sort key, compared element by element; higher is more serious. */
export function seriousnessKey(fields: OutcomeFields): number[] {
  const sp = startingPointText(fields)
  const disposal = DISPOSALS.find((d) => d.test.test(sp))
  const endorsement = endorsementText(fields)
  const rank = disposal ? disposal.rank : 0
  const size = disposal ? disposal.size(sp) : 0
  // Bands D, E and F are as serious as a low, medium and high level community order.
  const level = rank === 2 && size >= 4
  const { range } = scaleOf(fields)
  return [
    level ? 3 : rank,
    level ? size - 3 : size,
    ...endKey(range?.high),
    ...endKey(range?.low),
    disqualificationDays(endorsement),
    penaltyPoints(endorsement),
  ]
}

/** Descending comparator over `seriousnessKey`. Equal keys keep their original
 * order, so charge order is the final tie-break. */
export function bySeriousness<T>(get: (item: T) => OutcomeFields) {
  return (a: T, b: T): number => {
    const ka = seriousnessKey(get(a))
    const kb = seriousnessKey(get(b))
    for (let i = 0; i < ka.length; i++) {
      if (ka[i] !== kb[i]) return kb[i] - ka[i]
    }
    return 0
  }
}
